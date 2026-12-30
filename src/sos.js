// Gli SOS: chi li manda, chi li vede, chi li chiude. Non dipendono dal modulo voce né da un'emergenza aperta.

import logger from './logger.js';
import { diServizio } from './autenticazione.js';
import { registraAudit } from './audit.js';
import { leggiConfigSegreteria } from './configSegreteria.js';
import { pool } from './db.js';
import { sqlHaPermesso } from './permessi.js';
import { activeEmergency } from './statoEmergenza.js';
import { avvisaClienti, notifiche } from './tempoReale.js';
import { leggiProfili, ruoloVoce } from './voceCanali.js';

const ALLARGA_MS = Number(process.env.ORION_SOS_ALLARGA_MS) || 30_000;
const CONTROLLO_MS = 3_000;
const ETA_MASSIMA_MS = 24 * 3600_000;
const POSIZIONI_OGNI_MS = 5_000;
const PUNTI_MOSTRATI = 240;
// Chi seguiva l'SOS deve leggere com'è finito, anche riaprendo l'app poco dopo.
const MOSTRA_CHIUSI_MINUTI = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const quandoPreso = [];
export const suSosPreso = (f) => quandoPreso.push(f);

export class SosDiUnAltro extends Error {}

const oraItaliana = (d) => new Date(d).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: process.env.TZ || 'Europe/Rome' });
const chiE = (s) => `${s.autore_nome || 'Sconosciuto'}${s.autore_squadra ? ` (${s.autore_squadra})` : ''}`;
const evento = (testo, il = new Date()) => JSON.stringify([{ il: new Date(il).toISOString(), testo }]);
const etaValida = (v) => Math.min(Math.max(Number(v) || 0, 0), ETA_MASSIMA_MS);
const numero = (v) => Number.isInteger(Number(v)) && Number(v) > 0 && Number(v) <= 2147483647 ? Number(v) : null;

function punto(lat, lon, etaMs) {
    // Number(null) è 0: senza questo controllo una posizione mancante finirebbe nel golfo di Guinea.
    if (lat == null || lon == null || lat === '' || lon === '') return null;
    const p = { lat: Number(lat), lon: Number(lon), il: new Date(Date.now() - etaValida(etaMs)) };
    return Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 ? p : null;
}

// L'evento non porta nomi né posizioni: ognuno rilegge l'elenco e il server gli dà solo i suoi.
const annuncia = (s) => avvisaClienti('sos', { id: s.id, squadra_id: s.squadra_id, autore_id: s.autore_id });

async function scriviInSala(sos, testo, autore = null) {
    if (!sos.emergency_id) return;
    const { rows: [voce] } = await pool.query(
        `INSERT INTO diario_sala (emergency_id, testo, autore_id, autore_nome) VALUES ($1, $2, $3, $4)
         RETURNING id, testo, autore_nome, creata_il`, [sos.emergency_id, testo, autore?.id ?? null, autore?.nome ?? null]);
    avvisaClienti('nota_sala', { emergency_id: sos.emergency_id, voce });
}

const annota = (id, testo) => pool.query('UPDATE voce_sos SET eventi = eventi || $2::jsonb WHERE id = $1', [id, evento(testo)]);

async function compagniDiSquadra(sos) {
    if (!sos.squadra_id) return [];
    const { rows } = await pool.query(
        `SELECT u.id FROM squadra_membri sm JOIN users u ON u.username = sm.username
          WHERE sm.squadra_id = $1 AND u.id <> $2 AND COALESCE(u.is_active, true) AND u.eliminato_il IS NULL`,
        [sos.squadra_id, sos.autore_id ?? 0]);
    return rows.map(r => r.id);
}

async function coordinatoriECapisquadra(autoreId) {
    const { condizione, parametri } = sqlHaPermesso('emergenze.apertura', 2);
    const { rows } = await pool.query(
        `SELECT u.id FROM users u
          WHERE COALESCE(u.is_active, true) AND u.eliminato_il IS NULL AND u.id <> $1
            AND (${condizione}
                 OR EXISTS (SELECT 1 FROM squadra_membri sm JOIN squadre s ON s.id = sm.squadra_id
                             WHERE sm.username = u.username AND sm.caposquadra AND NOT s.coc))`,
        [autoreId ?? 0, ...parametri]);
    return rows.map(r => r.id);
}

const scadiNotifiche = (id) => notifiche.scadi({ tipo: 'sos', riferimento: { tipo: 'sos', id } });

// L'ora fa ripartire le notifiche di un SOS annullato e rimandato, ma tiene uguale la chiave di un avviso riprovato.
const chiaveAvvisi = (sos) => `sos-${sos.id}-${new Date(sos.creato_il).getTime()}`;

async function avvisaCompagni(sos, chiave = chiaveAvvisi(sos)) {
    const riferimento = { tipo: 'sos', id: sos.id };
    const quando = `Ha chiesto aiuto alle ${oraItaliana(sos.creato_il)}.`;
    const compagni = await compagniDiSquadra(sos);
    const squadra = await notifiche.notificaA(compagni, {
        tipo: 'sos', titolo: `SOS di ${chiE(sos)}`,
        testo: `${quando} ${sos.emergency_id ? 'La sala è stata avvisata.' : 'Non c\'è un\'emergenza aperta: chiama tu.'}`,
        riferimento, chiave
    });
    if (squadra) await annota(sos.id, `Avvisata la squadra: ${squadra} ${squadra === 1 ? 'persona' : 'persone'}`);
}

// Senza emergenza nessuno sta in sala: non c'è niente da aspettare.
async function allargaSenzaSala(sos) {
    const giaAvvisati = new Set(await compagniDiSquadra(sos));
    const altri = (await coordinatoriECapisquadra(sos.autore_id)).filter(id => !giaAvvisati.has(id));
    await notifiche.notificaA(altri, {
        tipo: 'sos', titolo: `SOS di ${chiE(sos)}`,
        testo: `Ha chiesto aiuto alle ${oraItaliana(sos.creato_il)}. Non c'è un'emergenza aperta: chiama tu.`,
        riferimento: { tipo: 'sos', id: sos.id }, chiave: chiaveAvvisi(sos)
    }, { tuttiOErrore: true });
    await segnaAllargato(sos, `Avvisati coordinatori e capisquadra: ${altri.length}`);
}

// Solo dopo l'invio: segnato prima, un invio fallito lasciava l'SOS allargato senza che nessuno lo sapesse.
const segnaAllargato = (sos, testo) =>
    pool.query('UPDATE voce_sos SET allargato_il = NOW(), eventi = eventi || $2::jsonb WHERE id = $1 AND date_trunc(\'milliseconds\', creato_il) = $3 AND allargato_il IS NULL',
        [sos.id, evento(testo), sos.creato_il]);

async function aggiungiPosizione(esecutore, sosId, p) {
    if (!p) return false;
    const r = await esecutore.query(
        `INSERT INTO sos_posizioni (sos_id, latitudine, longitudine, rilevata_il)
         SELECT $1::int, $2::float8, $3::float8, $4::timestamptz
          WHERE NOT EXISTS (SELECT 1 FROM sos_posizioni WHERE sos_id = $1::int AND rilevata_il > $4::timestamptz - make_interval(secs => $5))`,
        [sosId, p.lat, p.lon, p.il, POSIZIONI_OGNI_MS / 1000]);
    return r.rowCount > 0;
}

// La voce e la richiesta dell'app portano lo stesso uuid e arrivano in qualsiasi ordine: la seconda si aggancia alla prima.
// Una persona ha un solo SOS aperto: premere di nuovo ci aggiunge il messaggio, o lo riapre se l'aveva annullato.
export async function creaSos(profilo, { uuid, messaggioId = null, squadraId = null, posizione = null, etaMs = 0 }) {
    const emergencyId = activeEmergency?.id ?? null;
    const creatoIl = new Date(Date.now() - etaValida(etaMs));
    const client = await pool.connect();
    let sos;
    let daAvvisare = false;
    try {
        await client.query('BEGIN');
        await client.query("SELECT pg_advisory_xact_lock(hashtext('sos'), $1)", [profilo.id]);
        const { rows: [gia] } = await client.query(
            `SELECT * FROM voce_sos
              WHERE uuid = $1::uuid
                 OR (autore_id = $2 AND chiuso_il IS NULL AND (emergency_id IS NULL OR emergency_id = $3::int))
              ORDER BY (uuid = $1::uuid) DESC, id DESC LIMIT 1`, [uuid, profilo.id, emergencyId]);
        if (gia && gia.uuid === uuid.toLowerCase() && gia.autore_id !== profilo.id) throw new SosDiUnAltro();
        if (!gia) {
            ({ rows: [sos] } = await client.query(
                `INSERT INTO voce_sos (uuid, messaggio_id, emergency_id, creato_il, autore_id, autore_nome, autore_squadra, squadra_id, eventi)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb) RETURNING *`,
                [uuid, messaggioId, emergencyId, creatoIl, profilo.id, profilo.nome, profilo.squadra?.nome_radio ?? null,
                    profilo.squadra && !profilo.squadra.coc ? profilo.squadra.id : squadraId, evento('SOS mandato', creatoIl)]));
            daAvvisare = true;
        } else {
            const riapre = !!gia.annullato_il && !gia.chiuso_il && gia.uuid !== uuid.toLowerCase();
            ({ rows: [sos] } = await client.query(
                `UPDATE voce_sos SET messaggio_id = COALESCE($2, messaggio_id), emergency_id = COALESCE(emergency_id, $3::int),
                        uuid = CASE WHEN $4 THEN $5::uuid ELSE uuid END,
                        creato_il = CASE WHEN $4 THEN NOW() ELSE creato_il END,
                        annullato_il = CASE WHEN $4 THEN NULL ELSE annullato_il END,
                        presa_da_id = CASE WHEN $4 THEN NULL ELSE presa_da_id END,
                        presa_da_nome = CASE WHEN $4 THEN NULL ELSE presa_da_nome END,
                        presa_il = CASE WHEN $4 THEN NULL ELSE presa_il END,
                        allargato_il = CASE WHEN $4 THEN NULL ELSE allargato_il END,
                        eventi = eventi || CASE WHEN $4 THEN $6::jsonb ELSE '[]'::jsonb END
                  WHERE id = $1 RETURNING *`,
                [gia.id, messaggioId, emergencyId, riapre, uuid, evento('SOS mandato di nuovo dopo l\'annullo')]));
            daAvvisare = riapre;
        }
        if (!sos.chiuso_il && !sos.annullato_il) await aggiungiPosizione(client, sos.id, posizione);
        await client.query('COMMIT');
    } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        throw e;
    } finally {
        client.release();
    }
    annuncia(sos);
    if (daAvvisare) {
        logger.warn(`[SOS] SOS ${sos.id} aperto${emergencyId ? '' : ' senza emergenza attiva'}.`);
        // Chi ha premuto non aspetta le notifiche: la risposta gli dice che l'SOS è arrivato.
        (async () => {
            await avvisaCompagni(sos).catch(e => logger.error(`[SOS] Compagni non avvisati dell'SOS ${sos.id}:`, e));
            if (!sos.emergency_id) await allargaSenzaSala(sos);
            await scriviInSala(sos, `SOS di ${chiE(sos)}`, profilo);
            annuncia(sos);
        })().catch(e => logger.error(`[SOS] Avvisi per l'SOS ${sos.id} non riusciti:`, e));
    }
    return sos;
}

async function allargaASala(sos) {
    const destinatari = await coordinatoriECapisquadra(sos.autore_id);
    await notifiche.notificaA(destinatari, {
        tipo: 'sos',
        titolo: `SOS di ${chiE(sos)}: la sala non ha ancora risposto`,
        testo: `Ha chiesto aiuto alle ${oraItaliana(sos.creato_il)}. Chiama la sala o la persona.`,
        riferimento: { tipo: 'sos', id: sos.id },
        chiave: `sos-${sos.id}-sala-${new Date(sos.creato_il).getTime()}`
    }, { tuttiOErrore: true });
    logger.warn(`[SOS] SOS ${sos.id} non preso in carico: avvisate ${destinatari.length} persone fra coordinatori e capisquadra.`);
    const testo = `non preso in carico dopo ${Math.round(ALLARGA_MS / 1000)} secondi: avvisati ${destinatari.length} fra coordinatori e capisquadra`;
    await segnaAllargato(sos, testo.charAt(0).toUpperCase() + testo.slice(1));
    await scriviInSala(sos, `SOS di ${chiE(sos)} ${testo}`);
}

async function allargaAChiCoordina() {
    const { rows } = await pool.query(
        `SELECT * FROM voce_sos
          WHERE (emergency_id = $1 OR emergency_id IS NULL AND creato_il > NOW() - INTERVAL '2 days') AND presa_il IS NULL AND chiuso_il IS NULL AND annullato_il IS NULL AND allargato_il IS NULL
            AND creato_il < NOW() - make_interval(secs => $2)`, [activeEmergency?.id ?? 0, ALLARGA_MS / 1000]);
    for (const sos of rows) {
        try {
            await (sos.emergency_id ? allargaASala(sos) : allargaSenzaSala(sos));
            annuncia(sos);
        } catch (e) {
            logger.error(`[SOS] SOS ${sos.id} non ancora allargato, si riprova:`, e);
        }
    }
}

export function avviaSos() {
    let inCorso = false;
    setInterval(async () => {
        if (inCorso) return;
        inCorso = true;
        try {
            await allargaAChiCoordina();
        } catch (e) {
            logger.error('[SOS] Controllo degli SOS senza risposta non riuscito:', e);
        } finally {
            inCorso = false;
        }
    }, CONTROLLO_MS).unref();
}

const mandaSos = (profilo) => profilo.attivo && !!profilo.squadra && !profilo.squadra.coc;

async function chiChiede(req) {
    const profilo = (await leggiProfili(pool, [req.user.id])).get(req.user.id) || null;
    const r = profilo ? ruoloVoce(profilo) : {};
    return { profilo, sala: !diServizio(req.user) && !!(r.sala || r.coordinatore) };
}

// Il telefono di chi chiede aiuto si mostra con la stessa regola dei membri delle squadre.
async function telefonoVisibile() {
    const r = await pool.query("SELECT setting_value FROM branding_settings WHERE setting_key = 'segreteria_config'");
    return leggiConfigSegreteria(r.rows[0]?.setting_value).enabled === true;
}

async function leggiSos({ profilo, sala }) {
    const squadra = mandaSos(profilo) ? profilo.squadra.id : null;
    const conTelefono = sala && await telefonoVisibile();
    const { rows } = await pool.query(
        `SELECT s.*, CASE WHEN $5 THEN NULLIF(TRIM(u.telefono), '') END AS telefono,
                p.latitude AS squadra_lat, p.longitude AS squadra_lon, p.last_update AS squadra_il, p.precisione_m AS squadra_precisione_m,
                CASE WHEN s.chiuso_il IS NULL AND s.annullato_il IS NULL THEN
                    (SELECT json_agg(json_build_object('lat', x.latitudine, 'lon', x.longitudine, 'il', x.rilevata_il) ORDER BY x.rilevata_il)
                       FROM (SELECT * FROM sos_posizioni WHERE sos_id = s.id ORDER BY rilevata_il DESC LIMIT ${PUNTI_MOSTRATI}) x) END AS percorso
           FROM voce_sos s LEFT JOIN users u ON u.id = s.autore_id
           LEFT JOIN posizioni_squadre p ON p.squadra_id = s.squadra_id
          WHERE (s.emergency_id IS NULL OR s.emergency_id = $1::int)
            AND ($2 OR s.autore_id = $3 OR s.squadra_id = $4::int)
            AND (s.chiuso_il IS NULL OR s.chiuso_il > NOW() - make_interval(mins => ${MOSTRA_CHIUSI_MINUTI}))
          ORDER BY s.id`, [activeEmergency?.id ?? null, sala, profilo.id, squadra, conTelefono]);
    return rows.map(r => {
        const vivo = !r.chiuso_il && !r.annullato_il;
        const percorso = r.percorso || [];
        const ultima = percorso.at(-1) || null;
        return {
            id: r.id, creato_il: r.creato_il, messaggio_id: r.messaggio_id, emergency_id: r.emergency_id, squadra_id: r.squadra_id,
            autore: { id: r.autore_id, nome: r.autore_nome, squadra: r.autore_squadra },
            mio: r.autore_id === profilo.id,
            presa: r.presa_il ? { nome: r.presa_da_nome, il: r.presa_il } : null,
            seguito_da_me: r.presa_da_id === profilo.id,
            allargato_il: r.allargato_il, annullato_il: r.annullato_il, chiuso_il: r.chiuso_il, chiuso_da: r.chiuso_da_nome,
            posizione: !vivo ? null : ultima
                || (r.squadra_lat != null ? { lat: Number(r.squadra_lat), lon: Number(r.squadra_lon), il: r.squadra_il, della_squadra: true, precisione_m: r.squadra_precisione_m } : null),
            percorso,
            ...(sala ? { telefono: r.telefono || null, eventi: r.eventi, nota: r.nota } : {})
        };
    });
}

export function registraRotteSos(app) {
    const rotta = (nome, f) => async (req, res) => {
        try {
            await f(req, res);
        } catch (e) {
            logger.error(`[SOS] ${nome} non riuscito:`, e);
            if (!res.headersSent) res.status(500).json({ message: 'Richiesta sull\'SOS non riuscita.' });
        }
    };
    const conSala = (nome, f) => rotta(nome, async (req, res) => {
        const id = numero(req.params.id);
        if (!id) return res.status(400).json({ message: 'SOS non valido.' });
        const { profilo, sala } = await chiChiede(req);
        if (!sala) return res.status(403).json({ message: 'Gli SOS li segue la sala.' });
        return f(req, res, id, profilo);
    });
    const rispostaMancata = async (res, id, perche) => {
        const s = (await pool.query('SELECT * FROM voce_sos WHERE id = $1', [id])).rows[0];
        if (!s) return res.status(404).json({ message: 'SOS non trovato.' });
        return res.status(409).json({ message: s.chiuso_il ? 'È già chiuso.' : perche(s) });
    };

    app.get('/api/sos', rotta('Elenco', async (req, res) => {
        const chi = await chiChiede(req);
        if (!chi.profilo) return res.json({ sos: [], sala: false, puo_chiedere: false });
        res.json({ sos: await leggiSos(chi), sala: chi.sala, puo_chiedere: mandaSos(chi.profilo) });
    }));

    app.post('/api/sos', rotta('Invio', async (req, res) => {
        const { uuid, lat, lon, eta_ms, posizione_eta_ms } = req.body || {};
        if (typeof uuid !== 'string' || !UUID.test(uuid)) return res.status(400).json({ message: 'Identificativo dell\'SOS non valido.' });
        const { profilo } = await chiChiede(req);
        if (!profilo || !mandaSos(profilo)) return res.status(403).json({ message: 'L\'SOS lo manda chi è in una squadra.' });
        try {
            const sos = await creaSos(profilo, { uuid, etaMs: eta_ms, posizione: punto(lat, lon, posizione_eta_ms) });
            registraAudit(req, 'sos.mandato', { tipo: 'sos', id: sos.id });
            res.status(201).json({ id: sos.id });
        } catch (e) {
            if (e instanceof SosDiUnAltro) return res.status(409).json({ message: 'Identificativo già usato.' });
            throw e;
        }
    }));

    app.post('/api/sos/:id/posizione', rotta('Posizione', async (req, res) => {
        const id = numero(req.params.id);
        const p = punto(req.body?.lat, req.body?.lon, req.body?.eta_ms);
        if (!id || !p) return res.status(400).json({ message: 'Posizione non valida.' });
        const { rows: [sos] } = await pool.query(
            'SELECT id, squadra_id, autore_id FROM voce_sos WHERE id = $1 AND autore_id = $2 AND chiuso_il IS NULL AND annullato_il IS NULL', [id, req.user.id]);
        // Il telefono smette di mandarla quando il server gli dice che l'SOS non è più aperto.
        if (!sos) return res.status(409).json({ message: 'L\'SOS non è più aperto.', aperto: false });
        if (await aggiungiPosizione(pool, id, p)) annuncia(sos);
        res.json({ ok: true, aperto: true });
    }));

    app.post('/api/sos/:id/annulla', rotta('Annullo', async (req, res) => {
        const id = numero(req.params.id);
        if (!id) return res.status(400).json({ message: 'SOS non valido.' });
        // Annullare ferma l'allarme ma non chiude: il telefono potrebbe non essere più in mano a chi ha chiesto aiuto.
        // Senza emergenza non c'è una sala che verifica: lì l'annullo chiude, se no l'SOS resterebbe aperto per sempre.
        const { rows: [sos] } = await pool.query(
            `UPDATE voce_sos SET annullato_il = NOW(), eventi = eventi || $3::jsonb,
                    chiuso_il = CASE WHEN emergency_id IS NULL THEN NOW() END,
                    chiuso_da_nome = CASE WHEN emergency_id IS NULL THEN autore_nome END
              WHERE id = $1 AND autore_id = $2 AND chiuso_il IS NULL AND annullato_il IS NULL RETURNING *`,
            [id, req.user.id, evento('Annullato da chi l\'ha mandato')]);
        if (!sos) {
            const gia = (await pool.query('SELECT 1 FROM voce_sos WHERE id = $1 AND autore_id = $2', [id, req.user.id])).rowCount;
            return gia ? res.json({ ok: true }) : res.status(404).json({ message: 'SOS non trovato.' });
        }
        if (sos.chiuso_il) await pool.query('DELETE FROM sos_posizioni WHERE sos_id = $1', [id]);
        await scadiNotifiche(id);
        await scriviInSala(sos, `${chiE(sos)} annulla il suo SOS: la sala deve verificare`, { id: sos.autore_id, nome: sos.autore_nome });
        registraAudit(req, 'sos.annullato', { tipo: 'sos', id });
        annuncia(sos);
        res.json({ ok: true });
    }));

    app.post('/api/sos/:id/presa-in-carico', conSala('Presa in carico', async (req, res, id, profilo) => {
        const { rows: [sos] } = await pool.query(
            `UPDATE voce_sos SET presa_da_id = $2, presa_da_nome = $3, presa_il = NOW(), eventi = eventi || $4::jsonb
              WHERE id = $1 AND presa_il IS NULL AND chiuso_il IS NULL AND autore_id IS DISTINCT FROM $2 RETURNING *`,
            [id, profilo.id, profilo.nome, evento(`Preso in carico da ${profilo.nome}`)]);
        if (!sos) return rispostaMancata(res, id, s => (s.presa_da_nome ? `L'ha già preso in carico ${s.presa_da_nome}.` : 'Il tuo SOS lo prende in carico qualcun altro.'));
        if (sos.messaggio_id) {
            await pool.query('UPDATE voce_messaggi SET presa_da_id = $2, presa_da_nome = $3, presa_il = NOW() WHERE id = $1 AND presa_il IS NULL',
                [sos.messaggio_id, profilo.id, profilo.nome]);
        }
        await scadiNotifiche(id);
        await scriviInSala(sos, `${profilo.nome} prende in carico l'SOS di ${chiE(sos)}`, profilo);
        registraAudit(req, 'sos.preso', { tipo: 'sos', id, dettagli: { autore: sos.autore_nome } });
        annuncia(sos);
        quandoPreso.forEach(f => f(sos, profilo));
        res.json({ ok: true, da: profilo.nome });
    }));

    app.post('/api/sos/:id/chiudi', conSala('Chiusura', async (req, res, id, profilo) => {
        const nota = typeof req.body?.nota === 'string' ? req.body.nota.trim().slice(0, 500) : '';
        const { rows: [sos] } = await pool.query(
            `UPDATE voce_sos SET chiuso_il = NOW(), chiuso_da_nome = $3, nota = NULLIF($4, ''), eventi = eventi || $5::jsonb
              WHERE id = $1 AND chiuso_il IS NULL AND (presa_da_id = $2 OR annullato_il IS NOT NULL) RETURNING *`,
            [id, profilo.id, profilo.nome, nota, evento(`Chiuso da ${profilo.nome}`)]);
        if (!sos) {
            return rispostaMancata(res, id, s => (!s.presa_il ? 'Prima va preso in carico.'
                : `Lo chiude chi l'ha preso in carico: ${s.presa_da_nome}.`));
        }
        // Il percorso serve a raggiungere la persona: finito l'SOS non si tiene.
        await pool.query('DELETE FROM sos_posizioni WHERE sos_id = $1', [id]);
        await scadiNotifiche(id);
        await scriviInSala(sos, `${profilo.nome} chiude l'SOS di ${chiE(sos)}${nota ? `: ${nota}` : ''}`, profilo);
        registraAudit(req, 'sos.chiuso', { tipo: 'sos', id, dettagli: { nota: nota || null } });
        annuncia(sos);
        res.json({ ok: true });
    }));

    app.post('/api/sos/:id/riapri', conSala('Riapertura', async (req, res, id, profilo) => {
        const { rows: [sos] } = await pool.query(
            `UPDATE voce_sos SET annullato_il = NULL, presa_da_id = $2, presa_da_nome = $3, presa_il = NOW(), eventi = eventi || $4::jsonb
              WHERE id = $1 AND chiuso_il IS NULL AND annullato_il IS NOT NULL AND autore_id IS DISTINCT FROM $2 RETURNING *`,
            [id, profilo.id, profilo.nome, evento(`Riaperto da ${profilo.nome}`)]);
        if (!sos) return rispostaMancata(res, id, () => 'L\'SOS è già aperto.');
        await scriviInSala(sos, `${profilo.nome} riapre l'SOS di ${chiE(sos)}, che era stato annullato`, profilo);
        registraAudit(req, 'sos.riaperto', { tipo: 'sos', id });
        // Con la chiave del primo avviso, già scaduto con l'annullo, la squadra non riceverebbe niente.
        await avvisaCompagni(sos, `${chiaveAvvisi(sos)}-riaperto-${new Date(sos.presa_il).getTime()}`)
            .catch(e => logger.error(`[SOS] Compagni non avvisati della riapertura dell'SOS ${id}:`, e));
        annuncia(sos);
        quandoPreso.forEach(f => f(sos, profilo));
        res.json({ ok: true });
    }));
}
