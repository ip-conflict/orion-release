// Chiamata dei volontari e disponibilità: vedi "Chiamata, simulazione e copione" nel manuale tecnico.

import logger from './logger.js';
import { registraAudit } from './audit.js';
import { nomeUtente, ruoliDi } from './autenticazione.js';
import { quandoIlTelefonoLegge, tokenAvvisiDa, utenteDaTokenAvvisi } from './avvisi.js';
import { domainName } from './config.js';
import { fusoOrario, oggiLocale } from './date.js';
import { pool } from './db.js';
import { escapeHtmlForEmail, sendEmailUtility } from './email.js';
import { haPermesso } from './permessi.js';
import { mostraTelefonoCaposquadra } from './squadre.js';
import { activeEmergency } from './statoEmergenza.js';
import { avvisaClienti, notifiche } from './tempoReale.js';

const LIMITE = { messaggio: 500, nota: 300 };
const RISPOSTE = ['arrivo', 'ritardo', 'no'];
// L'app legge la coda almeno ogni poche ore: dopo una settimana di silenzio il telefono è spento o l'app non c'è più.
const GIORNI_TELEFONO_FERMO = 7;
const EMAIL_INSIEME = 3;
const CONTROLLO_RICHIAMI_MS = parseInt(process.env.ORION_CHIAMATE_CONTROLLO_MS, 10) || 15000;
const STATI = ['in_arrivo', 'arrivato', 'non_disponibile', 'congedato'];

// I temporanei hanno il ruolo esterno.
const SQL_INTERNI = `
    SELECT u.id, u.username, u.nome, u.cognome, NULLIF(TRIM(u.email), '') AS email, u.telefono
      FROM users u
     WHERE COALESCE(u.is_active, true) = true AND u.eliminato_il IS NULL
       AND NOT EXISTS (SELECT 1 FROM utenti_ruoli ur WHERE ur.user_id = u.id AND ur.ruolo = 'esterno')`;

const esterno = (req) => ruoliDi(req.user).includes('esterno');

function testo(valore, massimo) {
    if (valore === undefined || valore === null) return null;
    const t = String(valore).trim();
    return t ? t.slice(0, massimo) : null;
}

function giorno(valore) {
    return typeof valore === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valore) && !Number.isNaN(Date.parse(valore)) ? valore : null;
}

const nomeDi = nomeUtente;

async function contestoDa(req) {
    const grezzo = req.body?.attivita_id ?? req.query?.attivita_id;
    if (grezzo !== undefined && grezzo !== null && grezzo !== '') {
        const id = parseInt(grezzo, 10);
        if (!Number.isInteger(id)) return null;
        const a = (await pool.query('SELECT id, titolo, stato, fine, responsabile_id FROM attivita WHERE id = $1', [id])).rows[0];
        return a ? { tipo: 'attivita', id: a.id, attivita: a, aperto: a.stato === 'programmata', simulazione: false } : null;
    }
    if (!activeEmergency) return null;
    return { tipo: 'emergenza', id: activeEmergency.id, emergenza: activeEmergency, aperto: true, simulazione: activeEmergency.simulazione === true };
}

const colonna = (ctx) => ctx.tipo === 'attivita' ? 'attivita_id' : 'emergency_id';

function puoChiamare(req, ctx) {
    if (esterno(req)) return false;
    if (ctx.tipo === 'emergenza') return haPermesso(req, 'emergenze.apertura', 'gruppo.attivita');
    return haPermesso(req, 'gruppo.attivita') || ctx.attivita.responsabile_id === req.user.id;
}

function puoSeguire(req, ctx) {
    if (esterno(req)) return false;
    if (ctx.tipo === 'emergenza') return true;
    return puoChiamare(req, ctx);
}

async function candidati(req, ctx) {
    const telefono = await mostraTelefonoCaposquadra(req);
    const r = await pool.query(`
        WITH chi AS (${SQL_INTERNI}), oggi AS (SELECT (NOW() AT TIME ZONE $2)::date AS g)
        SELECT chi.id, chi.username, chi.nome, chi.cognome, (chi.email IS NOT NULL) AS email,
               CASE WHEN $3 THEN NULLIF(TRIM(chi.telefono), '') END AS telefono,
               EXISTS (SELECT 1 FROM token_avvisi t WHERE t.user_id = chi.id AND t.scade_il > NOW()
                          AND COALESCE(t.usato_il, t.creato_il) > NOW() - make_interval(days => ${GIORNI_TELEFONO_FERMO})) AS app,
               EXISTS (SELECT 1 FROM assenze a, oggi WHERE a.user_id = chi.id AND oggi.g BETWEEN a.dal AND a.al) AS assente,
               EXISTS (SELECT 1 FROM reperibilita p, oggi WHERE p.user_id = chi.id AND oggi.g BETWEEN p.dal AND p.al) AS reperibile,
               (SELECT s.nome_radio FROM squadra_membri sm JOIN squadre s ON s.id = sm.squadra_id WHERE sm.username = chi.username LIMIT 1) AS squadra,
               COALESCE((SELECT array_agg(DISTINCT c.course_id) FROM user_courses c, oggi
                          WHERE c.user_id = chi.id AND (c.expiry_date IS NULL OR c.expiry_date >= oggi.g)), '{}') AS corsi,
               d.stato
          FROM chi LEFT JOIN disponibilita d ON d.${colonna(ctx)} = $1 AND d.user_id = chi.id
         ORDER BY chi.cognome, chi.nome`, [ctx.id, fusoOrario(), telefono]);
    return r.rows.map(p => ctx.tipo === 'emergenza' ? p : { ...p, squadra: null });
}

function testiChiamata(ctx, messaggio) {
    const segno = ctx.simulazione ? '[SIMULAZIONE] ' : '';
    const dove = ctx.tipo === 'emergenza'
        ? `${ctx.emergenza.code}${ctx.emergenza.name ? ` - ${ctx.emergenza.name}` : ''}`
        : ctx.attivita.titolo;
    return {
        titolo: `${segno}Chiamata: ${dove}`.slice(0, 120),
        testo: messaggio || (ctx.tipo === 'emergenza' ? 'La sala operativa ti chiama: puoi venire?' : 'Ti chiamano per l\'attività: puoi venire?'),
        oggetto: `${segno}Chiamata ORION: ${dove}`,
        titoloRichiamo: `${segno}Rispondi alla chiamata: ${dove}`.slice(0, 120),
        titoloChiusa: `${segno}Siamo abbastanza, non partire: ${dove}`.slice(0, 120)
    };
}

const categoriaAvviso = (ctx) => ctx.tipo === 'emergenza' ? 'emergenza' : 'personale';

async function mandaEmail(persone, componi) {
    const coda = persone.filter(p => p.email);
    await Promise.all(Array.from({ length: EMAIL_INSIEME }, async () => {
        for (let p = coda.shift(); p; p = coda.shift()) {
            const { oggetto, corpo, html } = componi(p);
            await sendEmailUtility(p.email, oggetto, corpo, html)
                .catch(e => logger.warn(`[Chiamata] Email alla persona ${p.id} non inviata: ${e.message}`));
        }
    }));
}

async function avvisa(ctx, chiamata, persone, { richiamo = false } = {}) {
    const { titolo, titoloRichiamo, testo: corpo, oggetto } = testiChiamata(ctx, chiamata.messaggio);
    const indirizzo = `https://${domainName}/chiamata.html?id=${chiamata.id}`;
    // Prima tutti i telefoni: un server di posta lento non deve far aspettare chi ha l'app.
    if (chiamata.avviso_app) {
        for (const p of persone) {
            await notifiche.scadi({ tipo: 'chiamata', riferimento: { tipo: 'chiamata', id: chiamata.id }, userId: p.id });
            await notifiche.notifica(p.id, {
                tipo: 'chiamata', categoria: categoriaAvviso(ctx), titolo: richiamo ? titoloRichiamo : titolo, testo: corpo,
                riferimento: { tipo: 'chiamata', id: chiamata.id },
                chiave: `chiamata:${chiamata.id}:${p.id}:${Date.now()}`,
                oreValidita: 12
            });
        }
    }
    if (chiamata.avviso_email) {
        await mandaEmail(persone, p => ({
            oggetto, corpo: `${corpo}\n\nRispondi da ORION: ${indirizzo}`,
            html: `<p>Ciao ${escapeHtmlForEmail(p.nome || '')},</p>
                <p><strong>${escapeHtmlForEmail(titolo)}</strong></p>
                <p>${escapeHtmlForEmail(corpo)}</p>
                <p><a href="${indirizzo}">Rispondi da ORION</a>: arrivo, arrivo più tardi o non posso. Dall'app si risponde dalla notifica.</p>`
        }));
    }
}

async function avvisaCheBasta(ctx, chiamate, persone) {
    const { titoloChiusa } = testiChiamata(ctx, null);
    const corpo = 'Siamo abbastanza: non serve partire. Grazie lo stesso.';
    for (const c of chiamate) await notifiche.scadi({ tipo: 'chiamata', riferimento: { tipo: 'chiamata', id: c.id } });
    const conApp = new Set(chiamate.filter(c => c.avviso_app).map(c => c.id));
    for (const p of persone.filter(x => conApp.has(x.chiamata_id))) {
        await notifiche.notifica(p.id, {
            tipo: 'chiamata_chiusa', categoria: categoriaAvviso(ctx), titolo: titoloChiusa, testo: corpo,
            riferimento: { tipo: 'chiamata', id: p.chiamata_id }, chiave: `chiamata-chiusa:${p.chiamata_id}:${p.id}`, oreValidita: 6
        });
    }
    const conEmail = new Set(chiamate.filter(c => c.avviso_email).map(c => c.id));
    await mandaEmail(persone.filter(x => conEmail.has(x.chiamata_id)), () => ({
        oggetto: titoloChiusa, corpo, html: `<p><strong>${escapeHtmlForEmail(titoloChiusa)}</strong></p><p>${escapeHtmlForEmail(corpo)}</p>`
    }));
}

// Chi è già in squadra lavora: non si richiama, anche se alla chiamata non ha mai risposto.
const sqlSenzaRisposta = (ctx) => `
    NOT EXISTS (SELECT 1 FROM disponibilita d WHERE d.${colonna(ctx)} = $2 AND d.user_id = cp.user_id)
    ${ctx.tipo === 'emergenza' ? `AND NOT EXISTS (SELECT 1 FROM squadra_membri sm JOIN users us ON us.username = sm.username WHERE us.id = cp.user_id)` : ''}`;

const personeInterne = async (ids) => (await pool.query(`${SQL_INTERNI} AND u.id = ANY($1::int[])`, [ids])).rows;

// Una volta sola, a metà dell'attesa: chi poi non risponde passa comunque fra quelli da chiamare a voce, all'ora prevista.
async function richiamaInAutomatico() {
    const { rows } = await pool.query(`
        UPDATE chiamate c SET richiamo_automatico_il = NOW()
         WHERE c.richiamo_automatico AND c.richiamo_automatico_il IS NULL AND c.chiusa_il IS NULL AND c.avviso_app
           AND NOW() >= c.creata_il + make_interval(secs => c.minuti_attesa * 30)
        RETURNING c.*, NOW() < c.creata_il + make_interval(mins => c.minuti_attesa) AS in_tempo`);
    for (const c of rows.filter(x => x.in_tempo)) {
        const ctx = await contestoDa({ body: {}, query: c.attivita_id ? { attivita_id: c.attivita_id } : {} });
        if (!ctx || !ctx.aperto || (ctx.tipo === 'emergenza' && ctx.id !== c.emergency_id)) continue;
        const senza = await pool.query(
            `SELECT cp.user_id FROM chiamate_persone cp WHERE cp.chiamata_id = $1 AND ${sqlSenzaRisposta(ctx)}
                AND cp.chiamato_il <= NOW() - make_interval(secs => $3)`, [c.id, ctx.id, c.minuti_attesa * 30]);
        if (!senza.rowCount) continue;
        // Le email non si ripetono: chi non ha l'app è già fra quelli da chiamare a voce allo scadere dell'attesa.
        await avvisa(ctx, { ...c, avviso_email: false }, await personeInterne(senza.rows.map(x => x.user_id)), { richiamo: true });
        logger.info(`[Chiamata] Richiamo automatico della chiamata ${c.id}: ${senza.rowCount} persone.`);
    }
}

export function avviaRichiamiAutomatici() {
    let inCorso = false;
    setInterval(async () => {
        if (inCorso) return;
        inCorso = true;
        try { await richiamaInAutomatico(); } catch (e) { logger.error('[Chiamata] Richiamo automatico non riuscito:', e); } finally { inCorso = false; }
    }, CONTROLLO_RICHIAMI_MS).unref();
}

let quadriDaAggiornare = null;
// Cinquanta telefoni che ricevono insieme non devono far rileggere il quadro cinquanta volte.
function avvisaQuadriFraPoco() {
    quadriDaAggiornare ??= setTimeout(() => { quadriDaAggiornare = null; avvisaClienti('reload_disponibili'); }, 1500);
    quadriDaAggiornare.unref?.();
}

async function segnaRicevute(userId, ids) {
    if (!ids.length) return;
    const r = await pool.query(
        'UPDATE chiamate_persone SET ricevuta_il = NOW() WHERE user_id = $1 AND chiamata_id = ANY($2::int[]) AND ricevuta_il IS NULL', [userId, ids]);
    if (r.rowCount) avvisaQuadriFraPoco();
}
quandoIlTelefonoLegge((userId, lette) =>
    segnaRicevute(userId, lette.filter(n => n.riferimento_tipo === 'chiamata' && n.riferimento_id).map(n => n.riferimento_id)));

async function quadroDisponibilita(req, ctx) {
    const col = colonna(ctx);
    const telefono = await mostraTelefonoCaposquadra(req);
    const [chiamate, persone] = await Promise.all([
        pool.query(`
            SELECT c.id, c.messaggio, c.criterio, c.corso_id, c.avviso_app, c.avviso_email, c.minuti_attesa,
                   c.creata_da_nome, c.creata_il, c.richiamata_il,
                   c.richiamo_automatico, c.richiamo_automatico_il, c.chiusa_il, c.chiusa_da_nome,
                   (SELECT COUNT(*)::int FROM chiamate_persone cp WHERE cp.chiamata_id = c.id) AS chiamati
              FROM chiamate c WHERE c.${col} = $1 ORDER BY c.creata_il`, [ctx.id]),
        pool.query(`
            WITH ultime AS (
                SELECT DISTINCT ON (cp.user_id) cp.user_id, cp.chiamata_id, cp.chiamato_il, cp.avvisato_app, cp.avvisato_email, cp.ricevuta_il, c.minuti_attesa, c.chiusa_il
                  FROM chiamate_persone cp JOIN chiamate c ON c.id = cp.chiamata_id
                 WHERE c.${col} = $1 ORDER BY cp.user_id, cp.chiamato_il DESC),
            chi AS (SELECT user_id FROM ultime UNION SELECT user_id FROM disponibilita WHERE ${col} = $1)
            SELECT u.id, u.username, u.nome, u.cognome,
                   CASE WHEN $2 THEN NULLIF(TRIM(u.telefono), '') END AS telefono,
                   d.stato, d.risposta, d.minuti_ritardo, d.risposto_il, d.arrivo_previsto, d.arrivato_il, d.congedato_il, d.nota,
                   d.aggiornato_da, l.chiamata_id, l.chiamato_il, l.avvisato_app, l.avvisato_email, l.ricevuta_il,
                   (l.chiusa_il IS NOT NULL AND d.stato IS NULL) AS non_serve,
                   (l.chiamato_il IS NOT NULL AND d.stato IS NULL AND l.chiusa_il IS NULL
                    AND (NOT (l.avvisato_app OR l.avvisato_email OR l.ricevuta_il IS NOT NULL) OR l.chiamato_il < NOW() - make_interval(mins => l.minuti_attesa))) AS da_chiamare,
                   (SELECT s.nome_radio FROM squadra_membri sm JOIN squadre s ON s.id = sm.squadra_id WHERE sm.username = u.username LIMIT 1) AS squadra
              FROM chi JOIN users u ON u.id = chi.user_id
              LEFT JOIN disponibilita d ON d.${col} = $1 AND d.user_id = u.id
              LEFT JOIN ultime l ON l.user_id = u.id
             ORDER BY CASE COALESCE(d.stato, 'senza_risposta')
                      WHEN 'arrivato' THEN 0 WHEN 'in_arrivo' THEN 1 WHEN 'senza_risposta' THEN 2 WHEN 'non_disponibile' THEN 3 ELSE 4 END,
                      d.arrivo_previsto NULLS LAST, u.cognome, u.nome`, [ctx.id, telefono])
    ]);
    const elenco = persone.rows.map(p => {
        const squadra = ctx.tipo === 'emergenza' ? p.squadra : null;
        return { ...p, stato: p.stato || 'senza_risposta', squadra, da_chiamare: p.da_chiamare === true && !squadra };
    });
    const conta = (f) => elenco.filter(f).length;
    return {
        contesto: ctx.tipo === 'emergenza'
            ? { tipo: 'emergenza', id: ctx.id, codice: ctx.emergenza.code, nome: ctx.emergenza.name, simulazione: ctx.simulazione }
            : { tipo: 'attivita', id: ctx.id, titolo: ctx.attivita.titolo, simulazione: false },
        puo_chiamare: puoChiamare(req, ctx),
        chiamate: chiamate.rows,
        persone: elenco,
        conteggi: {
            arrivati: conta(p => p.stato === 'arrivato'),
            in_sede: conta(p => p.stato === 'arrivato' && !p.squadra),
            in_arrivo: conta(p => p.stato === 'in_arrivo'),
            senza_risposta: conta(p => p.stato === 'senza_risposta' && !p.squadra && !p.non_serve),
            da_chiamare: conta(p => p.da_chiamare),
            non_servono: conta(p => p.non_serve && !p.squadra),
            non_disponibili: conta(p => p.stato === 'non_disponibile'),
            congedati: conta(p => p.stato === 'congedato')
        }
    };
}

async function scriviDisponibilita(ctx, userId, campi, chi, esecutore = pool) {
    const col = colonna(ctx);
    const r = await esecutore.query(`
        INSERT INTO disponibilita (${col}, user_id, stato, risposta, minuti_ritardo, risposto_il, arrivo_previsto, arrivato_il, congedato_il, nota, aggiornato_da, via)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        ON CONFLICT (${col}, user_id) WHERE ${col} IS NOT NULL DO UPDATE SET
            stato = EXCLUDED.stato,
            risposta = COALESCE(EXCLUDED.risposta, disponibilita.risposta),
            minuti_ritardo = CASE WHEN EXCLUDED.risposta IS NOT NULL THEN EXCLUDED.minuti_ritardo ELSE disponibilita.minuti_ritardo END,
            risposto_il = COALESCE(EXCLUDED.risposto_il, disponibilita.risposto_il),
            arrivo_previsto = CASE WHEN EXCLUDED.risposta IS NOT NULL OR EXCLUDED.stato = 'in_arrivo' THEN EXCLUDED.arrivo_previsto ELSE disponibilita.arrivo_previsto END,
            -- Il primo arrivo resta: chi torna dopo un congedo riparte da adesso.
            arrivato_il = CASE WHEN EXCLUDED.stato = 'arrivato'
                               THEN CASE WHEN disponibilita.stato = 'arrivato' THEN disponibilita.arrivato_il ELSE EXCLUDED.arrivato_il END
                               ELSE disponibilita.arrivato_il END,
            congedato_il = CASE WHEN EXCLUDED.stato = 'congedato' THEN EXCLUDED.congedato_il
                                WHEN EXCLUDED.stato = 'arrivato' THEN NULL ELSE disponibilita.congedato_il END,
            nota = COALESCE(EXCLUDED.nota, disponibilita.nota),
            aggiornato_il = NOW(), aggiornato_da = EXCLUDED.aggiornato_da,
            via = CASE WHEN EXCLUDED.risposta IS NOT NULL THEN EXCLUDED.via ELSE disponibilita.via END
        RETURNING *`,
        [ctx.id, userId, campi.stato, campi.risposta ?? null, campi.minuti_ritardo ?? null, campi.risposto_il ?? null,
         campi.arrivo_previsto ?? null, campi.arrivato_il ?? null, campi.congedato_il ?? null, campi.nota ?? null, chi, campi.via ?? null]);
    return r.rows[0];
}

// La risposta a una chiamata, dall'app, dal web o da Telegram (`via`): le stesse regole per tutti.
export async function rispondiAllaChiamata(req, id, corpo, via = null) {
    const risposta = corpo.risposta;
    if (!Number.isInteger(id) || !RISPOSTE.includes(risposta)) return { stato: 400, corpo: { message: 'Rispondi "arrivo", "ritardo" o "no".' } };
    const minuti = risposta === 'ritardo' ? parseInt(corpo.minuti, 10) : null;
    if (risposta === 'ritardo' && (!Number.isInteger(minuti) || minuti < 5 || minuti > 720)) return { stato: 400, corpo: { message: 'Indica fra quanti minuti arrivi (da 5 a 720).' } };
    const c = (await pool.query(
        `SELECT c.* FROM chiamate c JOIN chiamate_persone cp ON cp.chiamata_id = c.id AND cp.user_id = $2 WHERE c.id = $1`,
        [id, req.user.id])).rows[0];
    if (!c) return { stato: 404, corpo: { message: 'Chiamata non trovata.' } };
    const ctx = await contestoDa({ body: {}, query: c.attivita_id ? { attivita_id: c.attivita_id } : {} });
    if (!ctx || !ctx.aperto || (ctx.tipo === 'emergenza' && ctx.id !== c.emergency_id)) {
        return { stato: 409, corpo: { message: 'La chiamata è chiusa: l\'emergenza o l\'attività è finita.' } };
    }
    const prima = (await pool.query(`SELECT stato FROM disponibilita WHERE ${colonna(ctx)} = $1 AND user_id = $2`, [ctx.id, req.user.id])).rows[0];
    if (c.chiusa_il && risposta !== 'no' && !['in_arrivo', 'arrivato'].includes(prima?.stato)) {
        return { stato: 409, corpo: { message: 'Siamo abbastanza: non serve partire. Grazie lo stesso.', basta: true } };
    }
    const stato = prima?.stato === 'arrivato' ? 'arrivato' : (risposta === 'no' ? 'non_disponibile' : 'in_arrivo');
    const d = await scriviDisponibilita(ctx, req.user.id, {
        stato, risposta, minuti_ritardo: minuti, risposto_il: new Date(),
        arrivo_previsto: risposta === 'ritardo' ? new Date(Date.now() + minuti * 60000) : null,
        nota: testo(corpo.nota, LIMITE.nota), via
    }, nomeDi(req.user));
    await notifiche.scadi({ tipo: 'chiamata', riferimento: { tipo: 'chiamata', id }, userId: req.user.id });
    registraAudit(req, 'chiamata.risposta', { tipo: ctx.tipo, id: ctx.id, dettagli: { chiamata: id, risposta, minuti, via } });
    avvisaClienti('reload_disponibili');
    alRispondere.forEach(f => f('chiamata', id));
    return { stato: 200, corpo: { stato: d.stato, risposta: d.risposta, minuti_ritardo: d.minuti_ritardo, arrivo_previsto: d.arrivo_previsto, arrivato_il: d.arrivato_il } };
}

const alRispondere = new Set();
const allaChiamata = new Set();
const quandoBastaFanno = new Set();
// Telegram si aggancia qui senza che le chiamate debbano conoscerlo.
export function quandoSiRisponde(f) { alRispondere.add(f); }
export function quandoSiChiama(f) { allaChiamata.add(f); }
export function quandoBasta(f) { quandoBastaFanno.add(f); }

export async function contaRisposteChiamata(id) {
    const r = await pool.query(
        `SELECT d.risposta, COUNT(*)::int AS quanti FROM chiamate c
           JOIN chiamate_persone cp ON cp.chiamata_id = c.id
           JOIN disponibilita d ON d.user_id = cp.user_id AND (d.emergency_id = c.emergency_id OR d.attivita_id = c.attivita_id)
          WHERE c.id = $1 AND d.risposta IS NOT NULL GROUP BY d.risposta`, [id]);
    return Object.fromEntries(r.rows.map(x => [x.risposta, x.quanti]));
}

export async function intervalliInSede(emergencyId, esecutore = pool) {
    const r = await esecutore.query(
        `SELECT u.username, d.arrivato_il, d.congedato_il FROM disponibilita d JOIN users u ON u.id = d.user_id
          WHERE d.emergency_id = $1 AND d.arrivato_il IS NOT NULL`, [emergencyId]);
    return r.rows;
}

// Si risponde dalla notifica anche a sessione scaduta: il token degli avvisi vale solo per le chiamate fatte a quella persona.
export function registraRotteChiamateTelefono(app) {
    app.post('/api/avvisi/chiamate/:id/risposta', async (req, res) => {
        try {
            const utente = await utenteDaTokenAvvisi(tokenAvvisiDa(req.headers.authorization));
            if (!utente) return res.status(401).json({ message: 'Questo telefono non riceve più gli avvisi: rientra in ORION.', avvisi_revocati: true });
            if (!(await personeInterne([utente.id])).length) return res.status(403).json({ message: 'La chiamata è degli interni.' });
            req.user = { id: utente.id, username: utente.username, nome: utente.nome, cognome: utente.cognome };
            const { risposta, minuti } = req.body || {};
            const esito = await rispondiAllaChiamata(req, parseInt(req.params.id, 10), { risposta, minuti }, 'notifica');
            res.status(esito.stato).json(esito.corpo);
        } catch (e) {
            logger.error('Errore POST /api/avvisi/chiamate/:id/risposta:', e);
            res.status(500).json({ message: 'Errore nel salvare la risposta.' });
        }
    });
}

export function registraRotteChiamate(app) {
    const soloInterni = (req, res, next) => esterno(req)
        ? res.status(403).json({ message: 'La chiamata è degli interni.' }) : next();

    async function contesto(req, res) {
        const ctx = await contestoDa(req);
        if (!ctx) {
            res.status(409).json({ message: 'Nessuna emergenza aperta (o attività inesistente).', nessun_contesto: true });
            return null;
        }
        return ctx;
    }

    app.get('/api/chiamate/candidati', soloInterni, async (req, res) => {
        try {
            const ctx = await contesto(req, res);
            if (!ctx) return;
            if (!puoSeguire(req, ctx)) return res.status(403).json({ message: "Le risposte le segue chi gestisce l'attività." });
            const persone = await candidati(req, ctx);
            const ids = [...new Set(persone.flatMap(p => p.corsi))];
            const corsi = ids.length
                ? (await pool.query('SELECT id, name AS nome FROM courses_catalog WHERE id = ANY($1::int[]) ORDER BY name', [ids])).rows : [];
            res.json({ persone, corsi, puo_chiamare: puoChiamare(req, ctx) });
        } catch (e) {
            logger.error('Errore GET /api/chiamate/candidati:', e);
            res.status(500).json({ message: 'Errore nel leggere i volontari.' });
        }
    });

    app.post('/api/chiamate', soloInterni, async (req, res) => {
        const corpo = req.body || {};
        const criterio = corpo.criterio;
        if (!['tutti', 'reperibili', 'corso', 'scelti'].includes(criterio)) return res.status(400).json({ message: 'Scegli chi chiamare.' });
        const avvisoApp = corpo.avviso_app !== false;
        const avvisoEmail = corpo.avviso_email === true;
        if (!avvisoApp && !avvisoEmail) return res.status(400).json({ message: "Scegli almeno un modo: l'app o l'email." });
        const minuti = corpo.minuti_attesa === undefined ? 10 : parseInt(corpo.minuti_attesa, 10);
        if (!Number.isInteger(minuti) || minuti < 1 || minuti > 240) return res.status(400).json({ message: "L'attesa va da 1 a 240 minuti." });
        const corsoId = criterio === 'corso' ? parseInt(corpo.corso_id, 10) : null;
        if (criterio === 'corso' && !Number.isInteger(corsoId)) return res.status(400).json({ message: 'Scegli il corso.' });
        const scelti = criterio === 'scelti' && Array.isArray(corpo.persone)
            ? new Set(corpo.persone.map(n => parseInt(n, 10)).filter(Number.isInteger)) : new Set();
        if (criterio === 'scelti' && !scelti.size) return res.status(400).json({ message: 'Scegli le persone.' });
        try {
            const ctx = await contesto(req, res);
            if (!ctx) return;
            if (!puoChiamare(req, ctx)) return res.status(403).json({ message: 'Chiamare i volontari spetta a chi coordina.' });
            if (!ctx.aperto) return res.status(409).json({ message: "L'attività non è più programmata." });

            const tutti = await candidati(req, ctx);
            const scelta = tutti.filter(p =>
                criterio === 'tutti' ? true
                    : criterio === 'reperibili' ? p.reperibile
                        : criterio === 'corso' ? p.corsi.includes(corsoId)
                            : scelti.has(p.id));
            if (criterio === 'scelti' && scelta.length !== scelti.size) return res.status(400).json({ message: 'Fra le persone scelte c\'è chi non è un interno attivo.' });
            const saltati = { in_squadra: 0, gia_in_arrivo: 0, non_disponibili: 0, assenti: 0 };
            const daChiamare = scelta.filter(p => {
                if (p.squadra) { saltati.in_squadra++; return false; }
                if (p.stato === 'in_arrivo' || p.stato === 'arrivato') { saltati.gia_in_arrivo++; return false; }
                // Chi è scelto a mano si chiama comunque: lo ha deciso la sala.
                if (criterio !== 'scelti' && p.stato === 'non_disponibile') { saltati.non_disponibili++; return false; }
                if (criterio !== 'scelti' && p.assente) { saltati.assenti++; return false; }
                return true;
            });
            if (!daChiamare.length) return res.status(400).json({ message: 'Con questa scelta non resta nessuno da chiamare.', saltati });

            const messaggio = testo(corpo.messaggio, LIMITE.messaggio);
            const client = await pool.connect();
            let chiamata;
            try {
                await client.query('BEGIN');
                chiamata = (await client.query(
                    `INSERT INTO chiamate (${colonna(ctx)}, messaggio, criterio, corso_id, avviso_app, avviso_email, minuti_attesa, creata_da, creata_da_nome, richiamo_automatico)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
                    [ctx.id, messaggio, criterio, corsoId, avvisoApp, avvisoEmail, minuti, req.user.id, nomeDi(req.user), corpo.richiamo_automatico !== false])).rows[0];
                await client.query(
                    `INSERT INTO chiamate_persone (chiamata_id, user_id, avvisato_app, avvisato_email)
                     SELECT $1, x.id, x.app, x.email FROM json_to_recordset($2::json) AS x(id int, app boolean, email boolean)`,
                    [chiamata.id, JSON.stringify(daChiamare.map(p => ({ id: p.id, app: avvisoApp && p.app, email: avvisoEmail && p.email })))]);
                await client.query('COMMIT');
            } catch (e) {
                await client.query('ROLLBACK').catch(() => {});
                throw e;
            } finally {
                client.release();
            }
            const irraggiungibili = daChiamare.filter(p => !(avvisoApp && p.app) && !(avvisoEmail && p.email))
                .map(p => ({ id: p.id, nome: p.nome, cognome: p.cognome, telefono: p.telefono }));
            registraAudit(req, 'chiamata.inviata', {
                tipo: ctx.tipo, id: ctx.id,
                dettagli: { chiamata: chiamata.id, criterio, chiamati: daChiamare.length, saltati, app: avvisoApp, email: avvisoEmail }
            });
            res.status(201).json({ chiamata, chiamati: daChiamare.length, saltati, irraggiungibili });
            avvisaClienti('reload_disponibili');
            const persone = await personeInterne(daChiamare.map(p => p.id));
            avvisa(ctx, chiamata, persone).catch(e => logger.error('[Chiamata] Avvisi non inviati:', e));
            if (corpo.telegram !== false) allaChiamata.forEach(f => f({ chiamata, ctx, criterio, persone: daChiamare.map(p => p.id) }));
        } catch (e) {
            logger.error('Errore POST /api/chiamate:', e);
            if (!res.headersSent) res.status(500).json({ message: 'Errore nel mandare la chiamata.' });
        }
    });

    app.post('/api/chiamate/:id/richiama', soloInterni, async (req, res) => {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id)) return res.status(400).json({ message: 'Chiamata non valida.' });
        try {
            const c = (await pool.query('SELECT * FROM chiamate WHERE id = $1', [id])).rows[0];
            if (!c) return res.status(404).json({ message: 'Chiamata non trovata.' });
            const ctx = await contestoDa({ body: {}, query: c.attivita_id ? { attivita_id: c.attivita_id } : {} });
            if (!ctx || (ctx.tipo === 'emergenza' && ctx.id !== c.emergency_id)) return res.status(409).json({ message: 'La chiamata è di un\'emergenza chiusa.' });
            if (!puoChiamare(req, ctx)) return res.status(403).json({ message: 'Chiamare i volontari spetta a chi coordina.' });
            if (!ctx.aperto) return res.status(409).json({ message: "L'attività non è più programmata." });
            if (c.chiusa_il) return res.status(409).json({ message: 'Hai già detto che siete abbastanza: per chiamare ancora fai una chiamata nuova.' });
            const r = await pool.query(`
                UPDATE chiamate_persone cp SET chiamato_il = NOW()
                 WHERE cp.chiamata_id = $1 AND ${sqlSenzaRisposta(ctx)}
                RETURNING cp.user_id`, [id, ctx.id]);
            if (!r.rowCount) return res.status(409).json({ message: 'Non c\'è nessuno da richiamare: hanno risposto o sono già in squadra.' });
            await pool.query('UPDATE chiamate SET richiamata_il = NOW() WHERE id = $1', [id]);
            registraAudit(req, 'chiamata.richiamata', { tipo: ctx.tipo, id: ctx.id, dettagli: { chiamata: id, richiamati: r.rowCount } });
            res.json({ richiamati: r.rowCount });
            avvisaClienti('reload_disponibili');
            const persone = await personeInterne(r.rows.map(x => x.user_id));
            avvisa(ctx, c, persone, { richiamo: true }).catch(e => logger.error('[Chiamata] Richiamo non inviato:', e));
        } catch (e) {
            logger.error('Errore POST /api/chiamate/:id/richiama:', e);
            if (!res.headersSent) res.status(500).json({ message: 'Errore nel richiamare.' });
        }
    });

    app.post('/api/chiamate/basta', soloInterni, async (req, res) => {
        try {
            const ctx = await contesto(req, res);
            if (!ctx) return;
            if (!puoChiamare(req, ctx)) return res.status(403).json({ message: 'Chiamare i volontari spetta a chi coordina.' });
            if (!ctx.aperto) return res.status(409).json({ message: "L'attività non è più programmata." });
            const chiuse = (await pool.query(
                `UPDATE chiamate SET chiusa_il = NOW(), chiusa_da_nome = $2 WHERE ${colonna(ctx)} = $1 AND chiusa_il IS NULL RETURNING *`,
                [ctx.id, nomeDi(req.user)])).rows;
            if (!chiuse.length) return res.status(409).json({ message: 'Non ci sono chiamate aperte.' });
            const senza = (await pool.query(
                `SELECT cp.user_id, MAX(cp.chiamata_id) AS chiamata_id FROM chiamate_persone cp
                  WHERE cp.chiamata_id = ANY($1::int[]) AND ${sqlSenzaRisposta(ctx)} GROUP BY cp.user_id`, [chiuse.map(c => c.id), ctx.id])).rows;
            registraAudit(req, 'chiamata.chiusa', { tipo: ctx.tipo, id: ctx.id, dettagli: { chiamate: chiuse.map(c => c.id), avvisati: senza.length } });
            res.json({ avvisati: senza.length });
            avvisaClienti('reload_disponibili');
            const diChi = new Map(senza.map(x => [x.user_id, x.chiamata_id]));
            const persone = (await personeInterne([...diChi.keys()])).map(p => ({ ...p, chiamata_id: diChi.get(p.id) }));
            avvisaCheBasta(ctx, chiuse, persone).catch(e => logger.error('[Chiamata] Avviso "siamo abbastanza" non inviato:', e));
            quandoBastaFanno.forEach(f => f({ ctx, chiamate: chiuse, persone: persone.map(p => p.id) }));
        } catch (e) {
            logger.error('Errore POST /api/chiamate/basta:', e);
            if (!res.headersSent) res.status(500).json({ message: 'Errore nel chiudere la chiamata.' });
        }
    });

    app.get('/api/chiamate/mie', soloInterni, async (req, res) => {
        try {
            const r = await pool.query(`
                SELECT DISTINCT ON (COALESCE(c.emergency_id, -c.attivita_id))
                       c.id, c.messaggio, c.creata_il, c.emergency_id, c.attivita_id,
                       e.code AS emergenza_codice, e.name AS emergenza_nome, a.titolo AS attivita_titolo,
                       d.stato, d.risposta, d.minuti_ritardo, d.arrivo_previsto, d.arrivato_il
                  FROM chiamate_persone cp JOIN chiamate c ON c.id = cp.chiamata_id
                  LEFT JOIN emergencies e ON e.id = c.emergency_id
                  LEFT JOIN attivita a ON a.id = c.attivita_id
                  LEFT JOIN disponibilita d ON d.user_id = cp.user_id
                       AND ((c.emergency_id IS NOT NULL AND d.emergency_id = c.emergency_id) OR (c.attivita_id IS NOT NULL AND d.attivita_id = c.attivita_id))
                 WHERE cp.user_id = $1
                   AND ((c.emergency_id IS NOT NULL AND e.status = 'ACTIVE') OR (c.attivita_id IS NOT NULL AND a.stato = 'programmata'))
                   AND (d.stato IS NOT NULL OR (c.chiusa_il IS NULL AND (c.emergency_id IS NULL OR NOT EXISTS (
                        SELECT 1 FROM squadra_membri sm JOIN users u ON u.username = sm.username WHERE u.id = cp.user_id))))
                 ORDER BY COALESCE(c.emergency_id, -c.attivita_id), c.creata_il DESC`, [req.user.id]);
            segnaRicevute(req.user.id, r.rows.map(x => x.id)).catch(e => logger.warn(`[Chiamata] Ricezione non segnata: ${e.message}`));
            res.json(r.rows.map(x => ({
                ...x,
                simulazione: x.emergency_id && activeEmergency?.id === x.emergency_id ? activeEmergency.simulazione === true : false,
                stato: x.stato || 'senza_risposta'
            })));
        } catch (e) {
            logger.error('Errore GET /api/chiamate/mie:', e);
            res.status(500).json({ message: 'Errore nel leggere le chiamate.' });
        }
    });

    app.get('/api/chiamate/:id', soloInterni, async (req, res) => {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id)) return res.status(400).json({ message: 'Chiamata non valida.' });
        try {
            const c = (await pool.query(`
                SELECT c.id, c.messaggio, c.creata_il, c.creata_da_nome, c.emergency_id, c.attivita_id, c.chiusa_il,
                       e.code AS emergenza_codice, e.name AS emergenza_nome, e.status AS emergenza_stato,
                       a.titolo AS attivita_titolo, a.stato AS attivita_stato,
                       EXISTS (SELECT 1 FROM chiamate_persone cp WHERE cp.chiamata_id = c.id AND cp.user_id = $2) AS chiamato
                  FROM chiamate c LEFT JOIN emergencies e ON e.id = c.emergency_id LEFT JOIN attivita a ON a.id = c.attivita_id
                 WHERE c.id = $1`, [id, req.user.id])).rows[0];
            if (!c || (!c.chiamato && !haPermesso(req, 'emergenze.apertura', 'gruppo.attivita'))) return res.status(404).json({ message: 'Chiamata non trovata.' });
            const d = (await pool.query(
                `SELECT stato, risposta, minuti_ritardo, arrivo_previsto, arrivato_il, nota FROM disponibilita
                  WHERE user_id = $1 AND ${c.emergency_id ? 'emergency_id' : 'attivita_id'} = $2`,
                [req.user.id, c.emergency_id || c.attivita_id])).rows[0];
            if (c.chiamato) segnaRicevute(req.user.id, [id]).catch(e => logger.warn(`[Chiamata] Ricezione non segnata: ${e.message}`));
            const aperta = c.emergency_id ? c.emergenza_stato === 'ACTIVE' : c.attivita_stato === 'programmata';
            res.json({
                id: c.id, messaggio: c.messaggio, creata_il: c.creata_il, creata_da_nome: c.creata_da_nome,
                emergency_id: c.emergency_id, attivita_id: c.attivita_id,
                emergenza_codice: c.emergenza_codice, emergenza_nome: c.emergenza_nome, attivita_titolo: c.attivita_titolo,
                simulazione: c.emergency_id && activeEmergency?.id === c.emergency_id ? activeEmergency.simulazione === true : false,
                aperta, chiamato: c.chiamato, basta: !!c.chiusa_il,
                stato: d?.stato || 'senza_risposta', risposta: d?.risposta || null, minuti_ritardo: d?.minuti_ritardo ?? null,
                arrivo_previsto: d?.arrivo_previsto || null, arrivato_il: d?.arrivato_il || null, nota: d?.nota || null
            });
        } catch (e) {
            logger.error('Errore GET /api/chiamate/:id:', e);
            res.status(500).json({ message: 'Errore nel leggere la chiamata.' });
        }
    });

    app.post('/api/chiamate/:id/risposta', soloInterni, async (req, res) => {
        try {
            const esito = await rispondiAllaChiamata(req, parseInt(req.params.id, 10), req.body || {});
            res.status(esito.stato).json(esito.corpo);
        } catch (e) {
            logger.error('Errore POST /api/chiamate/:id/risposta:', e);
            res.status(500).json({ message: 'Errore nel salvare la risposta.' });
        }
    });

    app.post('/api/disponibilita/arrivato', soloInterni, async (req, res) => {
        try {
            const ctx = await contesto(req, res);
            if (!ctx) return;
            if (!ctx.aperto) return res.status(409).json({ message: "L'attività non è più programmata." });
            const col = colonna(ctx);
            const chiamato = await pool.query(
                `SELECT 1 FROM chiamate_persone cp JOIN chiamate c ON c.id = cp.chiamata_id WHERE c.${col} = $1 AND cp.user_id = $2
                 UNION SELECT 1 FROM disponibilita WHERE ${col} = $1 AND user_id = $2`, [ctx.id, req.user.id]);
            if (!chiamato.rowCount) return res.status(403).json({ message: 'Non risulti chiamato: lo segna la sala quando arrivi.' });
            const d = await scriviDisponibilita(ctx, req.user.id, { stato: 'arrivato', arrivato_il: new Date() }, nomeDi(req.user));
            registraAudit(req, 'disponibilita.arrivato', { tipo: ctx.tipo, id: ctx.id, dettagli: { da_se: true } });
            avvisaClienti('reload_disponibili');
            res.json({ stato: d.stato, arrivato_il: d.arrivato_il });
        } catch (e) {
            logger.error('Errore POST /api/disponibilita/arrivato:', e);
            res.status(500).json({ message: "Errore nel segnare l'arrivo." });
        }
    });

    app.get('/api/disponibilita', soloInterni, async (req, res) => {
        try {
            const ctx = await contesto(req, res);
            if (!ctx) return;
            if (!puoSeguire(req, ctx)) return res.status(403).json({ message: "Le risposte le segue chi gestisce l'attività." });
            res.json(await quadroDisponibilita(req, ctx));
        } catch (e) {
            logger.error('Errore GET /api/disponibilita:', e);
            res.status(500).json({ message: 'Errore nel leggere le disponibilità.' });
        }
    });

    app.put('/api/disponibilita/:userId', soloInterni, async (req, res) => {
        const userId = parseInt(req.params.userId, 10);
        const stato = req.body?.stato;
        if (!Number.isInteger(userId) || !STATI.includes(stato)) return res.status(400).json({ message: 'Stato non valido.' });
        try {
            const ctx = await contesto(req, res);
            if (!ctx) return;
            if (!puoSeguire(req, ctx)) return res.status(403).json({ message: "Le risposte le segue chi gestisce l'attività." });
            if (!ctx.aperto) return res.status(409).json({ message: "L'attività non è più programmata." });
            const persona = (await pool.query(`${SQL_INTERNI} AND u.id = $1`, [userId])).rows[0];
            if (!persona) return res.status(400).json({ message: 'Solo i volontari interni hanno una disponibilità.' });
            const prima = (await pool.query(`SELECT stato FROM disponibilita WHERE ${colonna(ctx)} = $1 AND user_id = $2`, [ctx.id, userId])).rows[0];
            if (stato === 'congedato' && prima?.stato !== 'arrivato') return res.status(409).json({ message: 'Si congeda solo chi è in sede.' });
            const adesso = new Date();
            const minuti = stato === 'in_arrivo' && req.body?.minuti !== undefined ? parseInt(req.body.minuti, 10) : null;
            const d = await scriviDisponibilita(ctx, userId, {
                stato,
                arrivato_il: stato === 'arrivato' ? adesso : null,
                congedato_il: stato === 'congedato' ? adesso : null,
                arrivo_previsto: Number.isInteger(minuti) && minuti > 0 ? new Date(adesso.getTime() + minuti * 60000) : null,
                nota: testo(req.body?.nota, LIMITE.nota)
            }, nomeDi(req.user));
            registraAudit(req, `disponibilita.${stato}`, { tipo: ctx.tipo, id: ctx.id, dettagli: { user_id: userId, persona: nomeDi(persona), prima: prima?.stato || null } });
            avvisaClienti('reload_disponibili');
            res.json(d);
        } catch (e) {
            logger.error('Errore PUT /api/disponibilita/:userId:', e);
            res.status(500).json({ message: 'Errore nel salvare la disponibilità.' });
        }
    });

    const organizza = (req) => haPermesso(req, 'gruppo.attivita');

    app.get('/api/reperibilita', soloInterni, async (req, res) => {
        const da = giorno(req.query.da) || oggiLocale(), a = giorno(req.query.a) || da;
        try {
            const r = await pool.query(`
                SELECT p.id, p.user_id, p.dal, p.al, p.nota, u.nome, u.cognome
                  FROM reperibilita p JOIN users u ON u.id = p.user_id
                 WHERE p.al >= $1 AND p.dal <= $2 AND ($3 OR p.user_id = $4)
                 ORDER BY p.dal, u.cognome, u.nome`, [da, a, organizza(req), req.user.id]);
            res.json(r.rows);
        } catch (e) {
            logger.error('Errore GET /api/reperibilita:', e);
            res.status(500).json({ message: 'Errore nel leggere la reperibilità.' });
        }
    });

    app.post('/api/reperibilita', soloInterni, async (req, res) => {
        if (!organizza(req)) return res.status(403).json({ message: 'Ti serve il permesso "Organizzare attività e presenze".' });
        const dal = giorno(req.body?.dal), al = giorno(req.body?.al);
        const persone = Array.isArray(req.body?.persone) ? [...new Set(req.body.persone.map(n => parseInt(n, 10)).filter(Number.isInteger))] : [];
        if (!dal || !al || al < dal) return res.status(400).json({ message: 'Indica il periodo (dal, al).' });
        if ((new Date(al) - new Date(dal)) / 86400000 > 92) return res.status(400).json({ message: 'Un turno dura al massimo tre mesi.' });
        if (!persone.length) return res.status(400).json({ message: 'Scegli chi è reperibile.' });
        try {
            const ok = await pool.query(`${SQL_INTERNI} AND u.id = ANY($1::int[])`, [persone]);
            if (ok.rowCount !== persone.length) return res.status(400).json({ message: "Fra le persone c'è chi non è un interno attivo." });
            const r = await pool.query(
                `INSERT INTO reperibilita (user_id, dal, al, nota, creato_da) SELECT unnest($1::int[]), $2, $3, $4, $5 RETURNING id`,
                [persone, dal, al, testo(req.body?.nota, LIMITE.nota), req.user.id]);
            registraAudit(req, 'reperibilita.aggiunta', { tipo: 'reperibilita', id: r.rows[0].id, dettagli: { dal, al, persone } });
            res.status(201).json({ aggiunti: r.rowCount });
        } catch (e) {
            logger.error('Errore POST /api/reperibilita:', e);
            res.status(500).json({ message: 'Errore nel salvare la reperibilità.' });
        }
    });

    app.delete('/api/reperibilita/:id', soloInterni, async (req, res) => {
        if (!organizza(req)) return res.status(403).json({ message: 'Ti serve il permesso "Organizzare attività e presenze".' });
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id)) return res.status(400).json({ message: 'Turno non valido.' });
        try {
            const r = await pool.query('DELETE FROM reperibilita WHERE id = $1 RETURNING user_id, dal, al', [id]);
            if (!r.rowCount) return res.status(404).json({ message: 'Turno non trovato.' });
            registraAudit(req, 'reperibilita.tolta', { tipo: 'reperibilita', id, dettagli: r.rows[0] });
            res.status(204).end();
        } catch (e) {
            logger.error('Errore DELETE /api/reperibilita/:id:', e);
            res.status(500).json({ message: 'Errore nel togliere il turno.' });
        }
    });

    app.get('/api/assenze/mie', soloInterni, async (req, res) => {
        try {
            const r = await pool.query(
                'SELECT id, dal, al, nota FROM assenze WHERE user_id = $1 AND al >= $2 ORDER BY dal', [req.user.id, oggiLocale()]);
            res.json(r.rows);
        } catch (e) {
            logger.error('Errore GET /api/assenze/mie:', e);
            res.status(500).json({ message: 'Errore nel leggere le assenze.' });
        }
    });

    app.get('/api/assenze', soloInterni, async (req, res) => {
        if (!haPermesso(req, 'gruppo.attivita', 'emergenze.apertura')) return res.status(403).json({ message: 'Ti serve il permesso "Organizzare attività e presenze".' });
        const da = giorno(req.query.da) || oggiLocale(), a = giorno(req.query.a) || da;
        try {
            const r = await pool.query(`
                SELECT s.id, s.user_id, s.dal, s.al, s.nota, u.nome, u.cognome
                  FROM assenze s JOIN users u ON u.id = s.user_id
                 WHERE s.al >= $1 AND s.dal <= $2 ORDER BY s.dal, u.cognome`, [da, a]);
            res.json(r.rows);
        } catch (e) {
            logger.error('Errore GET /api/assenze:', e);
            res.status(500).json({ message: 'Errore nel leggere le assenze.' });
        }
    });

    app.post('/api/assenze', soloInterni, async (req, res) => {
        const dal = giorno(req.body?.dal), al = giorno(req.body?.al);
        if (!dal || !al || al < dal) return res.status(400).json({ message: 'Indica il periodo (dal, al).' });
        if (al < oggiLocale()) return res.status(400).json({ message: 'Un periodo già passato non serve.' });
        if ((new Date(al) - new Date(dal)) / 86400000 > 366) return res.status(400).json({ message: "Un'assenza dura al massimo un anno." });
        try {
            const r = await pool.query(
                'INSERT INTO assenze (user_id, dal, al, nota) VALUES ($1, $2, $3, $4) RETURNING id, dal, al, nota',
                [req.user.id, dal, al, testo(req.body?.nota, LIMITE.nota)]);
            registraAudit(req, 'assenza.dichiarata', { tipo: 'assenza', id: r.rows[0].id, dettagli: { dal, al } });
            res.status(201).json(r.rows[0]);
        } catch (e) {
            logger.error('Errore POST /api/assenze:', e);
            res.status(500).json({ message: "Errore nel salvare l'assenza." });
        }
    });

    app.delete('/api/assenze/:id', soloInterni, async (req, res) => {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id)) return res.status(400).json({ message: 'Assenza non valida.' });
        try {
            const r = await pool.query(
                'DELETE FROM assenze WHERE id = $1 AND (user_id = $2 OR $3) RETURNING user_id, dal, al',
                [id, req.user.id, organizza(req)]);
            if (!r.rowCount) return res.status(404).json({ message: 'Assenza non trovata.' });
            registraAudit(req, 'assenza.tolta', { tipo: 'assenza', id, dettagli: r.rows[0] });
            res.status(204).end();
        } catch (e) {
            logger.error('Errore DELETE /api/assenze/:id:', e);
            res.status(500).json({ message: "Errore nel togliere l'assenza." });
        }
    });
}

