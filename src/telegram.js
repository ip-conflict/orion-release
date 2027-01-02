// Telegram: il bot dell'associazione porta nel gruppo e in privato le emergenze, le chiamate e le
// attività, e raccoglie le risposte con le stesse regole dell'app. Vedi "Telegram" nel manuale tecnico.

import crypto from 'crypto';
import express from 'express';
import logger from './logger.js';
import { pool } from './db.js';
import { registraAudit } from './audit.js';
import { ruoloPrincipale } from './autenticazione.js';
import { cifraTesto, decifraTesto } from './cifratura.js';
import { domainName } from './config.js';
import { fusoOrario } from './date.js';
import { permessiDi } from './permessi.js';
import { debugModulo } from './registroMemoria.js';
import { notifiche } from './tempoReale.js';
import { contaRisposteChiamata, quandoBasta, quandoSiChiama, quandoSiRisponde, rispondiAllaChiamata } from './chiamate.js';
import { attivitaAccese, contaRisposteAttivita, quandoNasceAttivita, quandoSiRispondeAttivita, rispondiAllAttivita } from './attivita.js';
import { quandoSiApreEmergenza } from './emergenze.js';

// L'indirizzo è fisso; le prove lo puntano a un Telegram finto.
const URL_API = (process.env.ORION_TELEGRAM_URL || 'https://api.telegram.org').replace(/\/$/, '');
const CHIAVE = 'telegram_config';
export const CHIAVI_TELEGRAM = [CHIAVE];
const DURATA_CODICE_MS = 10 * 60_000;
// Telegram tollera una ventina di messaggi al minuto in un gruppo: i conteggi si aggiornano al più ogni tanto.
const AGGIORNA_OGNI_MS = Number(process.env.ORION_TELEGRAM_AGGIORNA_MS) || 5_000;
// Dal tasto "In ritardo" non si chiedono i minuti: si segna mezz'ora, come la scelta più comune nell'app.
const MINUTI_RITARDO = 30;
const CATEGORIE = ['emergenza', 'personale'];
// L'SOS e la voce non escono mai da ORION; chiamate e convocazioni arrivano già con i loro tasti.
const NON_INOLTRARE = new Set(['sos', 'chiamata', 'chiamata_chiusa', 'convocazione']);

class ErroreTelegram extends Error {
    constructor(messaggio, codice = null, parametri = null) {
        super(messaggio);
        this.codice = codice;
        this.parametri = parametri;
    }
}

const pausa = (ms) => new Promise(r => setTimeout(r, ms));
const impronta = (testo) => crypto.createHash('sha256').update(String(testo)).digest('hex');
const uguali = (a, b) => crypto.timingSafeEqual(Buffer.from(impronta(a), 'hex'), Buffer.from(impronta(b), 'hex'));
const ora = (d) => new Date(d).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: fusoOrario() });
const giornoEOra = (d) => new Date(d).toLocaleString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: fusoOrario() });

let configurazione = null;
async function leggiConfig(forzata = false) {
    if (configurazione && !forzata) return configurazione;
    const r = await pool.query('SELECT setting_value FROM branding_settings WHERE setting_key = $1', [CHIAVE]);
    try { configurazione = r.rows[0]?.setting_value ? JSON.parse(r.rows[0].setting_value) : {}; } catch { configurazione = {}; }
    return configurazione;
}
async function aggiornaConfig(cambi) {
    const nuova = { ...(await leggiConfig(true)), ...cambi };
    await pool.query(
        `INSERT INTO branding_settings (setting_key, setting_value, updated_at) VALUES ($1, $2, NOW())
         ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = NOW()`,
        [CHIAVE, JSON.stringify(nuova)]);
    configurazione = nuova;
    return nuova;
}
const configurato = (c) => !!(c?.token && c?.bot?.username);

async function chiamaApi(metodo, corpo = {}, token = null) {
    const c = token ? null : await leggiConfig();
    const chiave = token ?? (c?.token ? decifraTesto(c.token) : null);
    if (!chiave) throw new ErroreTelegram('Telegram non è configurato.');
    for (let tentativo = 0; ; tentativo++) {
        let r;
        try {
            r = await fetch(`${URL_API}/bot${chiave}/${metodo}`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(15_000)
            });
        } catch (e) {
            throw new ErroreTelegram(`Telegram non risponde: ${e.message}.`);
        }
        const d = await r.json().catch(() => ({}));
        debugModulo('telegram', `${metodo}: ${d.ok ? 'fatto' : `${d.error_code ?? r.status} ${d.description ?? ''}`.trim()}`);
        if (d.ok) return d.result;
        const attesa = Number(d.parameters?.retry_after);
        if (d.error_code === 429 && attesa > 0 && attesa <= 10 && tentativo === 0) {
            await pausa(attesa * 1000);
            continue;
        }
        throw new ErroreTelegram(d.description || `Telegram ha risposto ${r.status}.`, d.error_code ?? r.status, d.parameters ?? null);
    }
}

async function segnaErrore(e, dove) {
    logger.warn(`[Telegram] ${dove}: ${e.message}`);
    await aggiornaConfig({ ultimo_errore: { testo: `${dove}: ${e.message}`, il: new Date().toISOString() } }).catch(() => {});
}

async function manda(chatId, testo, tasti = null) {
    return chiamaApi('sendMessage', { chat_id: chatId, text: testo, ...(tasti ? { reply_markup: { inline_keyboard: tasti } } : {}) });
}

// Un gruppo diventato supergruppo cambia identificativo: Telegram lo dice nell'errore, e si riprova lì.
async function mandaAlGruppo(testo, tasti) {
    const c = await leggiConfig();
    if (!c.gruppo?.chat_id || c.gruppo_perso) return null;
    try {
        return await manda(c.gruppo.chat_id, testo, tasti);
    } catch (e) {
        const nuovo = e.parametri?.migrate_to_chat_id;
        if (!nuovo) throw e;
        await aggiornaConfig({ gruppo: { ...c.gruppo, chat_id: nuovo } });
        return manda(nuovo, testo, tasti);
    }
}

// Chi ha bloccato il bot non riceve più niente: il collegamento si toglie invece di riprovare ogni volta.
async function mandaAPersona(userId, testo, tasti = null) {
    const p = (await pool.query('SELECT telegram_id FROM telegram_persone WHERE user_id = $1', [userId])).rows[0];
    if (!p) return null;
    try {
        return await manda(p.telegram_id, testo, tasti);
    } catch (e) {
        if (e.codice === 403) {
            await pool.query('DELETE FROM telegram_persone WHERE user_id = $1', [userId]);
            logger.info(`[Telegram] Una persona ha bloccato il bot: collegamento tolto (utente ${userId}).`);
            return null;
        }
        throw e;
    }
}

const BASTA = 'Siamo abbastanza: non serve partire. Grazie lo stesso.';
const TASTI_CHIAMATA = (id) => [[
    { text: 'Arrivo', callback_data: `c:${id}:arrivo` },
    { text: 'In ritardo', callback_data: `c:${id}:ritardo` },
    { text: 'Non posso', callback_data: `c:${id}:no` }
]];
const TASTI_ATTIVITA = (id) => [[
    { text: 'Mi iscrivo', callback_data: `a:${id}:si` },
    { text: 'Non posso', callback_data: `a:${id}:no` }
]];

function titoloContesto(ctx) {
    if (ctx.tipo === 'attivita') return `Attività: ${ctx.attivita.titolo}`;
    const e = ctx.emergenza;
    return `Emergenza ${e.code}${e.name ? ` · ${e.name}` : ''}`;
}

async function comune() {
    const r = await pool.query("SELECT setting_value FROM branding_settings WHERE setting_key = 'allerta_comune'");
    return r.rows[0]?.setting_value?.trim() || null;
}

// Nel gruppo solo il necessario: niente nomi di persone, indirizzi, telefoni. Il resto sta in ORION.
async function annunciaEmergenza(emergenza) {
    const c = await leggiConfig();
    if (!configurato(c)) return;
    const dove = await comune();
    const testo = [`🚨 Emergenza aperta: ${emergenza.code}${emergenza.name ? ` · ${emergenza.name}` : ''}`,
        [dove, `ore ${ora(emergenza.start_time || Date.now())}`].filter(Boolean).join(' · '),
        'Aspetta la chiamata della sala o apri ORION.'].join('\n');
    try {
        await mandaAlGruppo(testo);
    } catch (e) {
        await segnaErrore(e, 'Emergenza al gruppo');
    }
}

async function annunciaChiamata({ chiamata, ctx, criterio, persone }) {
    const c = await leggiConfig();
    if (!configurato(c) || ctx.simulazione) return;
    const testo = [`📣 Chiamata dei volontari`, titoloContesto(ctx), `ore ${ora(chiamata.creata_il || Date.now())}`].join('\n');
    try {
        if (criterio === 'tutti') {
            const m = await mandaAlGruppo(testo, TASTI_CHIAMATA(chiamata.id));
            if (m) await ricordaMessaggio(m, 'chiamata', chiamata.id, testo);
            return;
        }
        for (const id of persone) await mandaAPersona(id, `${testo}\nSei fra le persone chiamate.`, TASTI_CHIAMATA(chiamata.id));
    } catch (e) {
        await segnaErrore(e, 'Chiamata');
    }
}

async function annunciaCheBasta({ ctx, chiamate, persone }) {
    const c = await leggiConfig();
    if (!configurato(c) || ctx.simulazione) return;
    try {
        for (const x of chiamate) await aggiornaConteggi('chiamata', x.id);
        for (const id of persone) await mandaAPersona(id, `✅ ${titoloContesto(ctx)}\n${BASTA}`);
    } catch (e) {
        await segnaErrore(e, 'Siamo abbastanza');
    }
}

async function annunciaAttivita({ attivita, convocati }) {
    const c = await leggiConfig();
    if (!configurato(c)) return;
    const testo = [`📅 Nuova attività: ${attivita.titolo}`, [attivita.tipo, giornoEOra(attivita.inizio)].filter(Boolean).join(' · ')].join('\n');
    try {
        if (attivita.convocazione === 'scelti') {
            for (const id of convocati) await mandaAPersona(id, `${testo}\nSei fra le persone convocate.`, TASTI_ATTIVITA(attivita.id));
            return;
        }
        const m = await mandaAlGruppo(testo, TASTI_ATTIVITA(attivita.id));
        if (m) await ricordaMessaggio(m, 'attivita', attivita.id, testo);
    } catch (e) {
        await segnaErrore(e, 'Attività');
    }
}

async function ricordaMessaggio(m, tipo, riferimentoId, testo) {
    await pool.query('INSERT INTO telegram_messaggi (chat_id, message_id, tipo, riferimento_id, testo) VALUES ($1, $2, $3, $4, $5)',
        [m.chat.id, m.message_id, tipo, riferimentoId, testo]);
}

function rigaConteggi(tipo, n) {
    if (tipo === 'chiamata') return `Arrivo: ${(n.arrivo || 0)} · In ritardo: ${(n.ritardo || 0)} · Non posso: ${(n.no || 0)}`;
    return `Iscritti: ${n.si || 0} · Non possono: ${n.no || 0}`;
}

const aggiornamenti = new Map();
function programmaConteggi(tipo, id) {
    const chiave = `${tipo}:${id}`;
    const a = aggiornamenti.get(chiave) || { ultimo: 0, timer: null };
    if (a.timer) return;
    a.timer = setTimeout(async () => {
        a.timer = null;
        a.ultimo = Date.now();
        await aggiornaConteggi(tipo, id).catch(e => segnaErrore(e, 'Conteggi'));
    }, Math.max(0, a.ultimo + AGGIORNA_OGNI_MS - Date.now()));
    aggiornamenti.set(chiave, a);
}

async function aggiornaConteggi(tipo, id) {
    const { rows } = await pool.query('SELECT chat_id, message_id, testo FROM telegram_messaggi WHERE tipo = $1 AND riferimento_id = $2', [tipo, id]);
    if (!rows.length) return;
    const n = tipo === 'chiamata' ? await contaRisposteChiamata(id) : await contaRisposteAttivita(id);
    const basta = tipo === 'chiamata' && !!(await pool.query('SELECT chiusa_il FROM chiamate WHERE id = $1', [id])).rows[0]?.chiusa_il;
    for (const m of rows) {
        try {
            await chiamaApi('editMessageText', {
                chat_id: m.chat_id, message_id: Number(m.message_id), text: `${m.testo}\n\n${rigaConteggi(tipo, n)}${basta ? `\n${BASTA}` : ''}`,
                reply_markup: { inline_keyboard: basta ? [] : tipo === 'chiamata' ? TASTI_CHIAMATA(id) : TASTI_ATTIVITA(id) }
            });
        } catch (e) {
            // Telegram rifiuta un testo identico a quello che c'è: non è un errore.
            if (!/not modified/i.test(e.message)) throw e;
        }
    }
}

async function inoltraNotifica(userId, n) {
    if (NON_INOLTRARE.has(n.tipo)) return;
    const c = await leggiConfig();
    if (!configurato(c)) return;
    if (n.tipo === 'emergenza_aperta' && c.gruppo?.chat_id && !c.gruppo_perso) return;
    const p = (await pool.query('SELECT categorie FROM telegram_persone WHERE user_id = $1', [userId])).rows[0];
    if (!p || !p.categorie.includes(n.categoria)) return;
    await mandaAPersona(userId, `🔔 ${n.titolo}\nApri ORION per i dettagli.`).catch(e => segnaErrore(e, 'Avviso personale'));
}

// Come in authenticateToken, ma per chi preme un tasto su Telegram: solo gli interni attivi.
async function utenteDa(userId) {
    const r = await pool.query(
        `SELECT u.id, u.username, u.nome, u.cognome, u.temporaneo,
                ARRAY(SELECT ruolo::text FROM utenti_ruoli WHERE user_id = u.id) AS ruoli,
                ARRAY(SELECT permesso FROM utenti_permessi WHERE user_id = u.id) AS permessi_in_piu
           FROM users u WHERE u.id = $1 AND COALESCE(u.is_active, true) AND u.eliminato_il IS NULL`, [userId]);
    const u = r.rows[0];
    if (!u || u.ruoli.includes('esterno')) return null;
    return { id: u.id, username: u.username, nome: u.nome, cognome: u.cognome, ruoli: u.ruoli, role: ruoloPrincipale(u.ruoli),
        temporaneo: u.temporaneo === true, permessi: permessiDi(u.ruoli, u.permessi_in_piu) };
}

const CONFERME = {
    arrivo: 'Segnato: arrivi.',
    ritardo: `Segnato: arrivi in ritardo, fra circa ${MINUTI_RITARDO} minuti. Per cambiare l'ora usa l'app.`,
    no: 'Segnato: non puoi.',
    si: 'Segnato: ti sei iscritto.'
};

async function suTasto(q) {
    const risponde = (testo) => chiamaApi('answerCallbackQuery', { callback_query_id: q.id, text: testo.slice(0, 200), show_alert: testo.length > 60 })
        .catch(e => logger.warn(`[Telegram] Risposta al tasto non mandata: ${e.message}`));
    const m = /^([ca]):(\d{1,9}):(arrivo|ritardo|no|si)$/.exec(q.data || '');
    if (!m || (m[1] === 'c' && m[3] === 'si') || (m[1] === 'a' && !['si', 'no'].includes(m[3]))) return risponde('Questo tasto non vale più.');
    const persona = (await pool.query('SELECT user_id FROM telegram_persone WHERE telegram_id = $1', [q.from?.id])).rows[0];
    if (!persona) return risponde('Prima collega il tuo account: in ORION apri il profilo e premi «Collega Telegram». La risposta non è stata segnata.');
    const utente = await utenteDa(persona.user_id);
    if (!utente) return risponde('Il tuo account ORION non è attivo: la risposta non è stata segnata.');
    const req = { user: utente, ip: null };
    let esito;
    if (m[1] === 'c') {
        esito = await rispondiAllaChiamata(req, Number(m[2]), { risposta: m[3], minuti: MINUTI_RITARDO }, 'telegram');
    } else {
        if (!(await attivitaAccese())) return risponde('Le attività in ORION sono spente.');
        esito = await rispondiAllAttivita(req, Number(m[2]), { risposta: m[3] }, 'telegram');
    }
    return risponde(esito.stato === 200 ? CONFERME[m[3]] : esito.corpo.message);
}

const CODICE_VALIDO = /^[A-Za-z0-9_-]{8,64}$/;

async function nuovoCodice(tipo, userId = null) {
    const codice = crypto.randomBytes(18).toString('base64url');
    await pool.query('DELETE FROM telegram_codici WHERE tipo = $1 AND (user_id = $2 OR ($2::int IS NULL AND user_id IS NULL) OR scade_il < NOW())', [tipo, userId]);
    const scade = new Date(Date.now() + DURATA_CODICE_MS);
    await pool.query('INSERT INTO telegram_codici (impronta, tipo, user_id, scade_il) VALUES ($1, $2, $3, $4)', [impronta(codice), tipo, userId, scade]);
    return { codice, scade_il: scade.toISOString() };
}

// A uso singolo: si cancella mentre si legge.
async function usaCodice(codice, tipo) {
    if (!CODICE_VALIDO.test(codice || '')) return null;
    const r = await pool.query('DELETE FROM telegram_codici WHERE impronta = $1 AND tipo = $2 RETURNING user_id, scade_il > NOW() AS valido', [impronta(codice), tipo]);
    return r.rows[0]?.valido ? r.rows[0] : null;
}

async function suMessaggio(m) {
    const c = await leggiConfig();
    if (m.migrate_to_chat_id && c.gruppo && String(m.chat?.id) === String(c.gruppo.chat_id)) {
        await aggiornaConfig({ gruppo: { ...c.gruppo, chat_id: m.migrate_to_chat_id } });
        logger.info('[Telegram] Il gruppo è diventato un supergruppo: collegamento aggiornato.');
        return;
    }
    // La modalità privacy del bot fa arrivare solo i comandi; qualunque altra cosa si ignora senza leggerla.
    const testo = typeof m.text === 'string' ? m.text.trim() : '';
    if (!testo.startsWith('/')) return;
    const [scritto, argomento = ''] = testo.split(/\s+/, 2);
    const comando = scritto.split('@')[0].toLowerCase();
    const privata = m.chat?.type === 'private';
    if (comando === '/collega' && !privata) {
        if (!(await usaCodice(argomento, 'gruppo'))) {
            return manda(m.chat.id, 'Codice non valido o scaduto: prendine uno nuovo dalle Impostazioni di ORION, in Funzioni sperimentali.');
        }
        await aggiornaConfig({ gruppo: { chat_id: m.chat.id, titolo: m.chat.title || null, collegato_il: new Date().toISOString() }, gruppo_perso: false });
        await registraAudit(null, 'telegram.gruppo_collegato', { dettagli: { gruppo: m.chat.title || null } });
        return manda(m.chat.id, 'ORION è collegato a questo gruppo: qui arriveranno le emergenze, le chiamate a tutti e le attività aperte.');
    }
    if (comando === '/start' && privata) {
        if (!argomento) return manda(m.chat.id, 'Per ricevere qui le chiamate di ORION apri il tuo profilo in ORION e premi «Collega Telegram».');
        const codice = await usaCodice(argomento, 'persona');
        if (!codice?.user_id || !m.from?.id) return manda(m.chat.id, 'Codice non valido o scaduto: ripeti «Collega Telegram» dal profilo di ORION.');
        await pool.query('DELETE FROM telegram_persone WHERE telegram_id = $1 AND user_id <> $2', [m.from.id, codice.user_id]);
        await pool.query(
            `INSERT INTO telegram_persone (user_id, telegram_id) VALUES ($1, $2)
             ON CONFLICT (user_id) DO UPDATE SET telegram_id = EXCLUDED.telegram_id, collegato_il = NOW()`, [codice.user_id, m.from.id]);
        const u = (await pool.query('SELECT username, nome, cognome FROM users WHERE id = $1', [codice.user_id])).rows[0];
        await registraAudit({ user: { id: codice.user_id, username: u?.username } }, 'telegram.persona_collegata', { tipo: 'utente', id: codice.user_id });
        return manda(m.chat.id, `Collegato all'account ORION di ${[u?.nome, u?.cognome].filter(Boolean).join(' ')}. Qui riceverai le chiamate e gli avvisi che scegli nel profilo. Per scollegarti scrivi /stop.`);
    }
    if (comando === '/stop' && privata && m.from?.id) {
        const r = await pool.query('DELETE FROM telegram_persone WHERE telegram_id = $1 RETURNING user_id', [m.from.id]);
        if (r.rows[0]) await registraAudit({ user: { id: r.rows[0].user_id } }, 'telegram.persona_scollegata', { tipo: 'utente', id: r.rows[0].user_id });
        return manda(m.chat.id, r.rowCount ? 'Scollegato: da qui non riceverai più niente da ORION.' : 'Questo account Telegram non è collegato a ORION.');
    }
}

async function suMembro(u) {
    const c = await leggiConfig();
    const stato = u.new_chat_member?.status;
    if (!['left', 'kicked'].includes(stato)) return;
    if (c.gruppo && String(u.chat?.id) === String(c.gruppo.chat_id)) {
        await aggiornaConfig({ gruppo_perso: true });
        logger.warn('[Telegram] Il bot è stato tolto dal gruppo collegato.');
    } else if (u.chat?.type === 'private') {
        await pool.query('DELETE FROM telegram_persone WHERE telegram_id = $1', [u.chat.id]);
    }
}

async function gestisci(aggiornamento) {
    if (aggiornamento.callback_query) return suTasto(aggiornamento.callback_query);
    if (aggiornamento.message) return suMessaggio(aggiornamento.message);
    if (aggiornamento.my_chat_member) return suMembro(aggiornamento.my_chat_member);
}

// Pubblica per forza: Telegram la chiama da fuori. Il percorso e l'intestazione sono segreti diversi.
export function registraWebhookTelegram(app) {
    app.post('/api/telegram/:percorso', express.json({ limit: '64kb' }), async (req, res) => {
        try {
            const c = await leggiConfig();
            const segreto = c.segreto ? decifraTesto(c.segreto) : null;
            const arrivato = req.get('X-Telegram-Bot-Api-Secret-Token') || '';
            if (!segreto || !c.percorso || !uguali(req.params.percorso, c.percorso) || !uguali(arrivato, segreto)) return res.status(401).end();
            res.status(200).end();
            await gestisci(req.body || {});
        } catch (e) {
            logger.error('[Telegram] Aggiornamento non gestito:', e);
            if (!res.headersSent) res.status(200).end();
        }
    });
}

export function registraRotteTelegram(app, { soloAdmin }) {
    quandoSiApreEmergenza((e) => annunciaEmergenza(e).catch(err => logger.error('[Telegram]', err)));
    quandoSiChiama((x) => annunciaChiamata(x).catch(err => logger.error('[Telegram]', err)));
    quandoBasta((x) => annunciaCheBasta(x).catch(err => logger.error('[Telegram]', err)));
    quandoNasceAttivita((x) => annunciaAttivita(x).catch(err => logger.error('[Telegram]', err)));
    quandoSiRisponde((tipo, id) => programmaConteggi(tipo, id));
    quandoSiRispondeAttivita((tipo, id) => programmaConteggi(tipo, id));
    notifiche.inoltraA(inoltraNotifica);

    app.get('/api/sistema/telegram', soloAdmin, async (req, res) => {
        try {
            const c = await leggiConfig(true);
            const persone = (await pool.query('SELECT COUNT(*)::int AS n FROM telegram_persone')).rows[0].n;
            res.json({
                configurato: configurato(c), bot: c.bot?.username || null, nome: c.bot?.nome || null,
                gruppo: c.gruppo ? { titolo: c.gruppo.titolo, collegato_il: c.gruppo.collegato_il } : null,
                gruppo_perso: c.gruppo_perso === true, persone, ultimo_errore: c.ultimo_errore || null,
                dominio: domainName || null
            });
        } catch (e) {
            logger.error('Errore GET /api/sistema/telegram:', e);
            res.status(500).json({ message: 'Errore nel leggere Telegram.' });
        }
    });

    app.put('/api/sistema/telegram', soloAdmin, async (req, res) => {
        const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
        if (!/^\d{5,15}:[A-Za-z0-9_-]{30,64}$/.test(token)) return res.status(400).json({ message: 'Il codice del bot si copia da @BotFather: numeri, due punti e una lunga sequenza di lettere.' });
        if (!domainName) return res.status(409).json({ message: 'Manca il dominio di ORION (DOMAIN_NAME): Telegram deve sapere dove mandare gli aggiornamenti.' });
        try {
            const bot = await chiamaApi('getMe', {}, token);
            const percorso = crypto.randomBytes(18).toString('base64url');
            const segreto = crypto.randomBytes(32).toString('base64url');
            await chiamaApi('setWebhook', {
                url: `https://${domainName}/api/telegram/${percorso}`, secret_token: segreto,
                allowed_updates: ['message', 'callback_query', 'my_chat_member'], drop_pending_updates: true
            }, token);
            const prima = await leggiConfig(true);
            const stessoBot = prima.bot?.id === bot.id;
            await aggiornaConfig({
                token: cifraTesto(token), percorso, segreto: cifraTesto(segreto),
                bot: { id: bot.id, username: bot.username, nome: bot.first_name },
                gruppo: stessoBot ? prima.gruppo || null : null, gruppo_perso: stessoBot ? prima.gruppo_perso === true : false, ultimo_errore: null
            });
            registraAudit(req, 'telegram.configurato', { dettagli: { bot: bot.username } });
            res.json({ bot: bot.username });
        } catch (e) {
            if (e instanceof ErroreTelegram) return res.status(e.codice === 401 || e.codice === 404 ? 400 : 502).json({ message: e.codice === 401 || e.codice === 404 ? 'Telegram non riconosce questo codice: ricopialo da @BotFather.' : e.message });
            logger.error('Errore PUT /api/sistema/telegram:', e);
            res.status(500).json({ message: 'Errore nel configurare Telegram.' });
        }
    });

    app.post('/api/sistema/telegram/codice-gruppo', soloAdmin, async (req, res) => {
        try {
            if (!configurato(await leggiConfig())) return res.status(409).json({ message: 'Prima configura il bot.' });
            const { codice, scade_il } = await nuovoCodice('gruppo');
            registraAudit(req, 'telegram.codice_gruppo');
            res.json({ comando: `/collega ${codice}`, scade_il });
        } catch (e) {
            logger.error('Errore POST /api/sistema/telegram/codice-gruppo:', e);
            res.status(500).json({ message: 'Codice non creato.' });
        }
    });

    app.delete('/api/sistema/telegram', soloAdmin, async (req, res) => {
        try {
            const c = await leggiConfig(true);
            if (c.token) await chiamaApi('deleteWebhook', { drop_pending_updates: true }).catch(e => logger.warn(`[Telegram] Webhook non tolto: ${e.message}`));
            await pool.query('DELETE FROM branding_settings WHERE setting_key = $1', [CHIAVE]);
            await pool.query('DELETE FROM telegram_codici');
            configurazione = null;
            registraAudit(req, 'telegram.scollegato');
            res.json({ ok: true });
        } catch (e) {
            logger.error('Errore DELETE /api/sistema/telegram:', e);
            res.status(500).json({ message: 'Errore nello scollegare Telegram.' });
        }
    });

    const soloInterni = (req, res, next) => (req.user?.ruoli || []).includes('esterno')
        ? res.status(403).json({ message: 'Con l\'accesso esterno Telegram non si collega.' }) : next();

    app.get('/api/telegram/mio', soloInterni, async (req, res) => {
        try {
            const c = await leggiConfig();
            const p = (await pool.query('SELECT categorie, collegato_il FROM telegram_persone WHERE user_id = $1', [req.user.id])).rows[0];
            res.json({ configurato: configurato(c), bot: c.bot?.username || null, gruppo: !!c.gruppo?.chat_id && !c.gruppo_perso,
                collegato: !!p, collegato_il: p?.collegato_il || null, categorie: p?.categorie || CATEGORIE });
        } catch (e) {
            logger.error('Errore GET /api/telegram/mio:', e);
            res.status(500).json({ message: 'Errore nel leggere Telegram.' });
        }
    });

    app.post('/api/telegram/mio/codice', soloInterni, async (req, res) => {
        try {
            const c = await leggiConfig();
            if (!configurato(c)) return res.status(409).json({ message: 'Telegram non è configurato in questa associazione.' });
            const { codice, scade_il } = await nuovoCodice('persona', req.user.id);
            res.json({ link: `https://t.me/${c.bot.username}?start=${codice}`, scade_il });
        } catch (e) {
            logger.error('Errore POST /api/telegram/mio/codice:', e);
            res.status(500).json({ message: 'Collegamento non preparato.' });
        }
    });

    app.put('/api/telegram/mio', soloInterni, async (req, res) => {
        const categorie = Array.isArray(req.body?.categorie) ? [...new Set(req.body.categorie.filter(x => CATEGORIE.includes(x)))] : null;
        if (!categorie) return res.status(400).json({ message: 'Scegli quali avvisi ricevere.' });
        try {
            const r = await pool.query('UPDATE telegram_persone SET categorie = $2 WHERE user_id = $1', [req.user.id, categorie]);
            if (!r.rowCount) return res.status(404).json({ message: 'Telegram non è collegato.' });
            res.json({ categorie });
        } catch (e) {
            logger.error('Errore PUT /api/telegram/mio:', e);
            res.status(500).json({ message: 'Scelta non salvata.' });
        }
    });

    app.delete('/api/telegram/mio', soloInterni, async (req, res) => {
        try {
            await pool.query('DELETE FROM telegram_persone WHERE user_id = $1', [req.user.id]);
            await pool.query("DELETE FROM telegram_codici WHERE tipo = 'persona' AND user_id = $1", [req.user.id]);
            registraAudit(req, 'telegram.persona_scollegata', { tipo: 'utente', id: req.user.id });
            res.json({ ok: true });
        } catch (e) {
            logger.error('Errore DELETE /api/telegram/mio:', e);
            res.status(500).json({ message: 'Errore nello scollegare Telegram.' });
        }
    });
}
