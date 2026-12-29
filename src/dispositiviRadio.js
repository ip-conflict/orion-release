// I dispositivi che fanno solo da radio (mezzi, radio fisse): entrano con una chiave, mai con una password.

import crypto from 'crypto';
import logger from './logger.js';
import { registraAudit } from './audit.js';
import { checkAdminRole, chiudiSessioni, emettiSessione, scriviRuoli } from './autenticazione.js';
import { pool } from './db.js';
import { codiceDispositivoLimiter, passwordLimiter } from './middleware/rateLimiters.js';
import { impronta } from './pubbliche.js';
import { chiavePubblica, firmaValida } from './telefoniChiave.js';
import { aggiornaPersonaVoce, dispositiviCollegati } from './voce.js';
import { leggiProfili, ruoloVoce } from './voceCanali.js';

const MINUTI_CODICE = 10;
const DURATA_SFIDA_MS = 2 * 60_000;
const GIORNI_DI_SILENZIO = 30;
const NOME_MASSIMO = 40;

// Senza 0, O, 1, I e L, che a voce o scritti a penna si confondono.
const LETTERE_A_MANO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const LUNGHEZZA_A_MANO = 8;
const CODICE_QR = /^[A-Za-z0-9_-]{20,64}$/;
const CODICE_A_MANO = new RegExp(`^[${LETTERE_A_MANO}]{${LUNGHEZZA_A_MANO}}$`);

export const testoCollegaDispositivo = (codice, chiave) => `orion-dispositivo-collega:${codice}:${chiave}`;
export const testoAccessoDispositivo = (id, sfida) => `orion-dispositivo-accesso:${id}:${sfida}`;

const intero = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 && Number(v) <= 2147483647 ? Number(v) : null);
const testo = (v, max) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const errore = (statusCode, message) => ({ customError: true, statusCode, message });

const chiaveSfide = () => crypto.createHash('sha256').update(`orion-sfide-dispositivi:${process.env.JWT_SECRET || ''}`).digest();
const sigillo = (corpo) => crypto.createHmac('sha256', chiaveSfide()).update(corpo).digest('base64url');

// Otto lettere da un'impronta semplice si ricavano per tentativi: chi leggesse il database potrebbe collegarsi.
const improntaCodice = (codice) => (CODICE_A_MANO.test(codice) ? sigillo(`a-mano:${codice}`) : impronta(codice));

// Le sfide non si tengono in memoria, solo quelle usate: chi ne chiede tante non può far cadere quelle degli altri.
const sfideUsate = new Map();

export function nuovaSfida(adesso = Date.now()) {
    const corpo = `${adesso + DURATA_SFIDA_MS}.${crypto.randomBytes(16).toString('base64url')}`;
    return `${corpo}.${sigillo(corpo)}`;
}

export function sfidaBuona(sfida, adesso = Date.now()) {
    if (typeof sfida !== 'string' || sfida.length > 200) return false;
    const taglio = sfida.lastIndexOf('.');
    const corpo = sfida.slice(0, taglio);
    const atteso = Buffer.from(sigillo(corpo));
    const dato = Buffer.from(sfida.slice(taglio + 1));
    if (taglio < 1 || dato.length !== atteso.length || !crypto.timingSafeEqual(dato, atteso)) return false;
    return Number(corpo.split('.')[0]) > adesso && !sfideUsate.has(sfida);
}

export function consumaSfida(sfida) {
    const adesso = Date.now();
    for (const [s, scade] of sfideUsate) if (scade <= adesso) sfideUsate.delete(s);
    sfideUsate.set(sfida, adesso + DURATA_SFIDA_MS);
}

function usernameDa(nome) {
    const base = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
        .replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 30) || 'dispositivo';
    return `radio.${base}.${crypto.randomBytes(3).toString('hex')}`;
}

async function inTransazione(lavoro) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const esito = await lavoro(client);
        await client.query('COMMIT');
        return esito;
    } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        throw e;
    } finally {
        client.release();
    }
}

function rispondiErrore(res, e, dove, messaggio) {
    if (e.customError) return res.status(e.statusCode).json({ message: e.message });
    logger.error(`Errore ${dove}:`, e);
    res.status(500).json({ message: messaggio });
}

const SCOLLEGATO = 'Questo dispositivo non è più collegato a ORION: serve un nuovo codice dalla pagina Dispositivi radio.';
const CODICE_NON_VALIDO = 'Codice non valido, già usato o scaduto: creane uno nuovo dalla pagina Dispositivi radio.';

export function registraRotteDispositiviPubbliche(app) {
    app.post('/api/dispositivo/collega', codiceDispositivoLimiter, async (req, res) => {
        const codice = typeof req.body?.codice === 'string' ? req.body.codice.trim() : '';
        const pubblica = chiavePubblica(req.body?.chiave);
        if (!CODICE_QR.test(codice) && !CODICE_A_MANO.test(codice)) return res.status(400).json({ message: CODICE_NON_VALIDO });
        if (!pubblica || !firmaValida(pubblica, testoCollegaDispositivo(codice, pubblica), req.body?.firma)) {
            return res.status(400).json({ message: "Il dispositivo non ha confermato la sua chiave: aggiorna l'app e riprova." });
        }
        try {
            const utente = await inTransazione(async (client) => {
                const { rows: [d] } = await client.query(
                    `UPDATE dispositivi_radio d
                        SET chiave_pubblica = $2, modello = $3, collegato_il = NOW(), silenzio_avvisato_il = NULL,
                            codice_impronta = NULL, codice_a_mano_impronta = NULL, codice_scade_il = NULL
                       FROM users u
                      WHERE $1 IN (d.codice_impronta, d.codice_a_mano_impronta) AND d.codice_scade_il > NOW() AND u.id = d.user_id
                        AND u.dispositivo AND COALESCE(u.is_active, true) AND u.eliminato_il IS NULL
                      RETURNING u.id, u.username, u.role, u.nome`,
                    [improntaCodice(codice), pubblica, testo(req.body?.modello, 100) || null]);
                if (!d) throw errore(401, CODICE_NON_VALIDO);
                // Il telefono di prima perde sessione e radio: un dispositivo sta su un telefono solo.
                await chiudiSessioni(d.id, client);
                await client.query('DELETE FROM token_voce WHERE user_id = $1', [d.id]);
                return d;
            });
            const { token } = emettiSessione(res, utente, ['esterno'], { via: 'dispositivo' });
            registraAudit({ user: utente, ip: req.ip }, 'dispositivo_radio.collegato', {
                tipo: 'dispositivo_radio', id: utente.id, dettagli: { nome: utente.nome, modello: testo(req.body?.modello, 100) || null }
            });
            res.json({ token, userId: utente.id, username: utente.username, dispositivo: utente.id, nome: utente.nome });
        } catch (e) {
            if (e.code === '23505') return res.status(409).json({ message: 'Questa chiave è già di un altro dispositivo: riprova.' });
            rispondiErrore(res, e, 'POST /api/dispositivo/collega', 'Il collegamento non è riuscito.');
        }
    });

    app.post('/api/dispositivo/sfida', (req, res) => res.json({ sfida: nuovaSfida() }));

    app.post('/api/dispositivo/accesso', passwordLimiter, async (req, res) => {
        const id = intero(req.body?.dispositivo);
        const { sfida, firma } = req.body || {};
        if (!id) return res.status(400).json({ message: 'Dispositivo non valido.' });
        if (!sfidaBuona(sfida)) return res.status(409).json({ message: 'La richiesta è scaduta: riprova.', sfida_scaduta: true });
        try {
            const { rows: [d] } = await pool.query(
                `SELECT u.id, u.username, u.role, d.chiave_pubblica
                   FROM dispositivi_radio d JOIN users u ON u.id = d.user_id
                  WHERE d.user_id = $1 AND d.chiave_pubblica IS NOT NULL AND u.dispositivo
                    AND COALESCE(u.is_active, true) AND u.eliminato_il IS NULL`, [id]);
            if (!d || !firmaValida(d.chiave_pubblica, testoAccessoDispositivo(id, sfida), firma)) {
                return res.status(401).json({ message: SCOLLEGATO, scollegato: true });
            }
            if (!sfidaBuona(sfida)) return res.status(409).json({ message: 'La richiesta è scaduta: riprova.', sfida_scaduta: true });
            consumaSfida(sfida);
            const { token } = emettiSessione(res, d, ['esterno'], { via: 'dispositivo' });
            res.json({ token, userId: d.id, username: d.username, dispositivo: d.id });
        } catch (e) {
            rispondiErrore(res, e, 'POST /api/dispositivo/accesso', 'Errore interno del server');
        }
    });
}

async function nuovoCodice(client, id) {
    const codice = crypto.randomBytes(24).toString('base64url');
    const aMano = Array.from({ length: LUNGHEZZA_A_MANO }, () => LETTERE_A_MANO[crypto.randomInt(LETTERE_A_MANO.length)]).join('');
    const { rows: [r] } = await client.query(
        `UPDATE dispositivi_radio SET codice_impronta = $2, codice_a_mano_impronta = $3, codice_scade_il = NOW() + make_interval(mins => $4)
          WHERE user_id = $1 RETURNING codice_scade_il`, [id, improntaCodice(codice), improntaCodice(aMano), MINUTI_CODICE]);
    return { codice, aMano, scade_il: r.codice_scade_il };
}

async function scriviCanali(client, id, canali) {
    await client.query(
        `DELETE FROM voce_canali_membri WHERE user_id = $1 AND canale_id <> ALL($2::int[])`, [id, canali]);
    await client.query(
        `INSERT INTO voce_canali_membri (canale_id, user_id)
         SELECT c.id, $1 FROM voce_canali c WHERE c.id = ANY($2::int[]) AND c.chiuso_il IS NULL ON CONFLICT DO NOTHING`, [id, canali]);
}

async function assegna(client, id, richiesta) {
    const tipo = richiesta?.tipo ?? null;
    const chi = intero(richiesta?.id);
    if (tipo !== null && !['squadra', 'persona'].includes(tipo)) throw errore(400, 'Un dispositivo si assegna a una squadra o a una persona.');
    if (tipo && !chi) throw errore(400, 'Indica a chi assegnare il dispositivo.');
    let nome = null;
    if (tipo === 'squadra') {
        const s = (await client.query('SELECT nome_radio, coc FROM squadre WHERE id = $1', [chi])).rows[0];
        if (!s) throw errore(404, 'La squadra non esiste più.');
        if (s.coc) throw errore(400, 'La Sala operativa parla dalla Sala radio: scegli una squadra operativa.');
        nome = s.nome_radio;
    } else if (tipo === 'persona') {
        const p = (await client.query(
            `SELECT TRIM(CONCAT(nome, ' ', cognome)) AS nome FROM users
              WHERE id = $1 AND NOT dispositivo AND COALESCE(is_active, true) AND eliminato_il IS NULL`, [chi])).rows[0];
        if (!p) throw errore(404, 'La persona non esiste o non è più attiva.');
        nome = p.nome;
    }
    await client.query(
        `UPDATE dispositivi_radio SET squadra_id = $2, persona_id = $3, assegnato_il = CASE WHEN $4 THEN NOW() END WHERE user_id = $1`,
        [id, tipo === 'squadra' ? chi : null, tipo === 'persona' ? chi : null, tipo !== null]);
    return { tipo, id: tipo ? chi : null, nome };
}

const leggiDispositivo = async (id, esecutore = pool) => (await esecutore.query(
    `SELECT u.id, u.nome FROM users u JOIN dispositivi_radio d ON d.user_id = u.id
      WHERE u.id = $1 AND u.dispositivo AND u.eliminato_il IS NULL`, [id])).rows[0] || null;

const idCanali = (v) => (Array.isArray(v) ? [...new Set(v.map(intero).filter(Boolean))].slice(0, 100) : []);

export function registraRotteDispositiviRadio(app, { dominio, notifiche }) {
    const conLink = ({ codice, aMano, scade_il }) => ({
        link: `https://${dominio}/app.html#d=${codice}`, indirizzo: dominio, codice: `${aMano.slice(0, 4)}-${aMano.slice(4)}`, scade_il
    });

    async function chiAssegna(req, res, next) {
        try {
            const profilo = (await leggiProfili(pool, [req.user.id])).get(req.user.id);
            const r = profilo ? ruoloVoce(profilo) : {};
            if (!r.esterno && (r.sala || r.coordinatore)) return next();
            res.status(403).json({ message: 'I dispositivi radio li assegna chi fa la sala o coordina.' });
        } catch (e) {
            rispondiErrore(res, e, 'controllo di chi assegna i dispositivi', 'Errore interno del server');
        }
    }

    async function conDispositivo(req, res, next) {
        try {
            const id = intero(req.params.id);
            req.dispositivo = id ? await leggiDispositivo(id) : null;
            if (!req.dispositivo) return res.status(404).json({ message: 'Dispositivo non trovato.' });
            next();
        } catch (e) {
            rispondiErrore(res, e, 'lettura di un dispositivo radio', 'Errore interno del server');
        }
    }

    app.get('/api/dispositivi-radio', chiAssegna, async (req, res) => {
        try {
            const gestisce = req.user.ruoli.includes('admin');
            const [{ rows }, squadre, persone, canali] = await Promise.all([
                pool.query(
                    `SELECT u.id, u.nome, u.ultimo_accesso, d.modello, d.collegato_il, d.chiave_pubblica IS NOT NULL AS collegato,
                            d.codice_scade_il > NOW() AS qr_in_attesa, d.creato_il, TRIM(CONCAT(c.nome, ' ', c.cognome)) AS creato_da,
                            d.squadra_id, s.nome_radio, d.persona_id, TRIM(CONCAT(p.nome, ' ', p.cognome)) AS persona,
                            ARRAY(SELECT m.canale_id FROM voce_canali_membri m JOIN voce_canali v ON v.id = m.canale_id
                                   WHERE m.user_id = u.id AND v.chiuso_il IS NULL) AS canali
                       FROM users u JOIN dispositivi_radio d ON d.user_id = u.id
                       LEFT JOIN users c ON c.id = d.creato_da
                       LEFT JOIN squadre s ON s.id = d.squadra_id
                       LEFT JOIN users p ON p.id = d.persona_id AND COALESCE(p.is_active, true) AND p.eliminato_il IS NULL
                      WHERE u.dispositivo AND u.eliminato_il IS NULL ORDER BY u.nome`),
                pool.query('SELECT id, nome_radio, nome FROM squadre WHERE NOT coc ORDER BY nome_radio'),
                pool.query(
                    `SELECT u.id, TRIM(CONCAT(u.nome, ' ', u.cognome)) AS nome, u.role = 'esterno' AS esterno
                       FROM users u WHERE NOT u.dispositivo AND COALESCE(u.is_active, true) AND u.eliminato_il IS NULL
                      ORDER BY u.cognome, u.nome`),
                gestisce ? pool.query(
                    `SELECT id, nome FROM voce_canali WHERE chiuso_il IS NULL AND (scade_il IS NULL OR scade_il > NOW()) ORDER BY nome`) : { rows: [] }
            ]);
            const inOnda = dispositiviCollegati();
            const profili = await leggiProfili(pool, rows.map(r => r.id));
            res.json({
                gestisce,
                dispositivi: rows.map(d => ({
                    id: d.id, nome: d.nome, modello: d.modello, collegato: d.collegato, collegato_il: d.collegato_il,
                    radio_accesa: inOnda.has(d.id), ultimo_accesso: d.ultimo_accesso, qr_in_attesa: d.qr_in_attesa === true,
                    creato_il: d.creato_il, creato_da: d.creato_da || null, canali: gestisce ? d.canali : [],
                    assegnazione: d.squadra_id ? { tipo: 'squadra', id: d.squadra_id, nome: d.nome_radio }
                        : d.persona_id && d.persona ? { tipo: 'persona', id: d.persona_id, nome: d.persona } : null,
                    squadra: profili.get(d.id)?.squadra?.nome_radio ?? null
                })),
                squadre: squadre.rows, persone: persone.rows, canali: canali.rows
            });
        } catch (e) {
            rispondiErrore(res, e, 'GET /api/dispositivi-radio', 'Errore nel leggere i dispositivi.');
        }
    });

    app.post('/api/dispositivi-radio', checkAdminRole, async (req, res) => {
        const nome = testo(req.body?.nome, NOME_MASSIMO);
        if (!nome) return res.status(400).json({ message: 'Dai un nome al dispositivo, per esempio «Mezzo 3».' });
        try {
            const nuovo = await inTransazione(async (client) => {
                const { rows: [u] } = await client.query(
                    `INSERT INTO users (username, password, role, nome, cognome, is_active, dispositivo)
                     VALUES ($1, NULL, 'esterno', $2, '', true, true) RETURNING id`, [usernameDa(nome), nome]);
                await scriviRuoli(client, u.id, ['esterno']);
                await client.query('INSERT INTO dispositivi_radio (user_id, creato_da) VALUES ($1, $2)', [u.id, req.user.id]);
                await scriviCanali(client, u.id, idCanali(req.body?.canali));
                const assegnazione = await assegna(client, u.id, req.body?.assegnazione);
                return { id: u.id, assegnazione, ...await nuovoCodice(client, u.id) };
            });
            registraAudit(req, 'dispositivo_radio.creato', {
                tipo: 'dispositivo_radio', id: nuovo.id, dettagli: { nome, canali: idCanali(req.body?.canali), assegnato_a: nuovo.assegnazione.nome }
            });
            res.status(201).json({ id: nuovo.id, nome, ...conLink(nuovo) });
        } catch (e) {
            rispondiErrore(res, e, 'POST /api/dispositivi-radio', 'Dispositivo non creato.');
        }
    });

    app.put('/api/dispositivi-radio/:id', checkAdminRole, conDispositivo, async (req, res) => {
        const { id } = req.dispositivo;
        const nome = testo(req.body?.nome, NOME_MASSIMO);
        if (!nome) return res.status(400).json({ message: 'Il dispositivo deve avere un nome.' });
        if (!Array.isArray(req.body?.canali)) return res.status(400).json({ message: 'Indica i canali del dispositivo.' });
        const canali = idCanali(req.body.canali);
        try {
            await inTransazione(async (client) => {
                await client.query('UPDATE users SET nome = $2 WHERE id = $1', [id, nome]);
                await scriviCanali(client, id, canali);
            });
            await aggiornaPersonaVoce(id);
            registraAudit(req, 'dispositivo_radio.modificato', { tipo: 'dispositivo_radio', id, dettagli: { prima: req.dispositivo.nome, nome, canali } });
            res.json({ ok: true });
        } catch (e) {
            rispondiErrore(res, e, 'PUT /api/dispositivi-radio/:id', 'Modifica non salvata.');
        }
    });

    app.put('/api/dispositivi-radio/:id/assegnazione', chiAssegna, conDispositivo, async (req, res) => {
        const { id, nome } = req.dispositivo;
        try {
            const assegnazione = await inTransazione(client => assegna(client, id, req.body));
            await aggiornaPersonaVoce(id);
            registraAudit(req, assegnazione.tipo ? 'dispositivo_radio.assegnato' : 'dispositivo_radio.assegnazione_tolta', {
                tipo: 'dispositivo_radio', id, dettagli: { nome, a: assegnazione.tipo, assegnato_a: assegnazione.nome, assegnato_id: assegnazione.id }
            });
            res.json({ assegnazione: assegnazione.tipo ? assegnazione : null });
        } catch (e) {
            rispondiErrore(res, e, 'PUT /api/dispositivi-radio/:id/assegnazione', 'Assegnazione non salvata.');
        }
    });

    app.post('/api/dispositivi-radio/:id/codice', checkAdminRole, conDispositivo, async (req, res) => {
        const { id, nome } = req.dispositivo;
        try {
            const codice = await nuovoCodice(pool, id);
            registraAudit(req, 'dispositivo_radio.nuovo_qr', { tipo: 'dispositivo_radio', id, dettagli: { nome } });
            res.json({ id, nome, ...conLink(codice) });
        } catch (e) {
            rispondiErrore(res, e, 'POST /api/dispositivi-radio/:id/codice', 'Codice non creato.');
        }
    });

    async function scollega(client, id) {
        await client.query(
            `UPDATE dispositivi_radio SET chiave_pubblica = NULL, collegato_il = NULL, codice_impronta = NULL,
                    codice_a_mano_impronta = NULL, codice_scade_il = NULL WHERE user_id = $1`, [id]);
        await client.query('DELETE FROM token_voce WHERE user_id = $1', [id]);
        await chiudiSessioni(id, client);
    }

    app.post('/api/dispositivi-radio/:id/scollega', checkAdminRole, conDispositivo, async (req, res) => {
        const { id, nome } = req.dispositivo;
        try {
            await inTransazione(client => scollega(client, id));
            registraAudit(req, 'dispositivo_radio.scollegato', { tipo: 'dispositivo_radio', id, dettagli: { nome } });
            res.json({ ok: true });
        } catch (e) {
            rispondiErrore(res, e, 'POST /api/dispositivi-radio/:id/scollega', 'Dispositivo non scollegato.');
        }
    });

    // La riga resta, spenta: i messaggi già detti la citano.
    app.delete('/api/dispositivi-radio/:id', checkAdminRole, conDispositivo, async (req, res) => {
        const { id, nome } = req.dispositivo;
        try {
            await inTransazione(async (client) => {
                await scollega(client, id);
                await client.query('DELETE FROM voce_canali_membri WHERE user_id = $1', [id]);
                await client.query('UPDATE dispositivi_radio SET squadra_id = NULL, persona_id = NULL, assegnato_il = NULL WHERE user_id = $1', [id]);
                await client.query('UPDATE users SET is_active = false, eliminato_il = NOW() WHERE id = $1', [id]);
            });
            registraAudit(req, 'dispositivo_radio.eliminato', { tipo: 'dispositivo_radio', id, dettagli: { nome } });
            res.json({ ok: true });
        } catch (e) {
            rispondiErrore(res, e, 'DELETE /api/dispositivi-radio/:id', 'Dispositivo non eliminato.');
        }
    });

    return {
        async avvisaSilenziosi() {
            try {
                await pool.query(
                    `UPDATE dispositivi_radio d SET silenzio_avvisato_il = NULL FROM users u
                      WHERE u.id = d.user_id AND d.silenzio_avvisato_il IS NOT NULL AND u.ultimo_accesso > d.silenzio_avvisato_il`);
                const { rows } = await pool.query(
                    `UPDATE dispositivi_radio d SET silenzio_avvisato_il = NOW() FROM users u
                      WHERE u.id = d.user_id AND u.eliminato_il IS NULL AND d.chiave_pubblica IS NOT NULL AND d.silenzio_avvisato_il IS NULL
                        AND GREATEST(u.ultimo_accesso, d.collegato_il) < NOW() - make_interval(days => $1)
                      RETURNING u.id, u.nome`, [GIORNI_DI_SILENZIO]);
                if (!rows.length) return;
                const admin = (await pool.query(
                    `SELECT u.id FROM users u JOIN utenti_ruoli r ON r.user_id = u.id AND r.ruolo = 'admin'
                      WHERE COALESCE(u.is_active, true) AND u.eliminato_il IS NULL`)).rows.map(r => r.id);
                for (const d of rows) {
                    await notifiche.notificaA(admin, {
                        tipo: 'dispositivo_silenzioso', titolo: `${d.nome} non si collega da ${GIORNI_DI_SILENZIO} giorni`,
                        testo: 'Resta collegato a ORION: se è perso o non serve più, scollegalo dalla pagina Dispositivi radio.'
                    });
                }
            } catch (e) {
                logger.error('Controllo dei dispositivi radio silenziosi non riuscito:', e);
            }
        }
    };
}
