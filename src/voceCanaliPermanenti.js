// I canali permanenti della voce: si creano e si gestiscono qui, si entra solo accettando un invito.
// Chi li gestisce vede chi c'è ma non sente né legge i messaggi di un canale di cui non fa parte.

import logger from './logger.js';
import { registraAudit } from './audit.js';
import { pool } from './db.js';
import { haPermesso } from './permessi.js';
import { notifiche } from './tempoReale.js';
import { aggiornaPersonaVoce, annunciaTrascrizioniSpente, moduloCanaliAcceso, moduloVoceAcceso } from './voce.js';
import { riprendiCanale } from './voceTrascrizione.js';
import { statoVoceDi } from './voceCanali.js';

const STATI = ['in_ascolto', 'non_disturbare', 'assente'];
// "Finché non lo tolgo" si sceglie apposta: oltre una settimana non si va con una scadenza.
const MASSIMO_NON_DISTURBARE_MS = 7 * 24 * 3600_000;

const gestisce = (req) => haPermesso(req, 'voce.canali');

async function moduliAccesi(req, res, next) {
    try {
        if ((await moduloVoceAcceso()) && (await moduloCanaliAcceso())) return next();
        res.status(404).json({ message: 'I canali permanenti sono spenti.', modulo_spento: true });
    } catch (e) {
        logger.error('Errore lettura voce_canali_enabled:', e);
        res.status(500).json({ message: 'Errore interno.' });
    }
}

// Gli esterni con accesso permanente si possono invitare; gli accessi temporanei di un'emergenza no.
async function puoEssereInvitato(userId) {
    const r = await pool.query(
        `SELECT 1 FROM users WHERE id = $1 AND COALESCE(is_active, true) AND eliminato_il IS NULL AND NOT dispositivo AND COALESCE(temporaneo, false) = false`, [userId]);
    return r.rowCount > 0;
}

async function canale(id) {
    return (await pool.query('SELECT * FROM voce_canali WHERE id = $1', [id])).rows[0] || null;
}

async function responsabileDi(canaleId, userId) {
    return (await pool.query('SELECT 1 FROM voce_canali_membri WHERE canale_id = $1 AND user_id = $2 AND responsabile', [canaleId, userId])).rowCount > 0;
}

function leggiCampi(corpo, parziale = false) {
    const campi = {};
    if (!parziale || corpo.nome !== undefined) {
        const nome = typeof corpo.nome === 'string' ? corpo.nome.trim() : '';
        if (!nome || nome.length > 60) return { errore: 'Il nome va da 1 a 60 caratteri.' };
        campi.nome = nome;
    }
    if (!parziale || corpo.conservazione_giorni !== undefined) {
        const giorni = corpo.conservazione_giorni === undefined ? 30 : Number.parseInt(corpo.conservazione_giorni, 10);
        if (!Number.isInteger(giorni) || giorni < 7 || giorni > 90) return { errore: 'I messaggi si tengono da 7 a 90 giorni.' };
        campi.conservazione_giorni = giorni;
    }
    if (!parziale || corpo.scade_il !== undefined) {
        if (corpo.scade_il === null || corpo.scade_il === '' || corpo.scade_il === undefined) campi.scade_il = null;
        else {
            const d = new Date(corpo.scade_il);
            if (Number.isNaN(d.getTime()) || d <= new Date()) return { errore: 'La scadenza va nel futuro.' };
            campi.scade_il = d.toISOString();
        }
    }
    return { campi };
}

export function registraRotteCanaliPermanenti(app) {
    app.get('/api/voce/canali-permanenti', moduliAccesi, async (req, res) => {
        try {
            const tutti = gestisce(req);
            const { rows: canali } = await pool.query(
                `SELECT c.id, c.nome, c.conservazione_giorni, c.scade_il, c.creato_il, c.chiuso_il, c.trascrizione,
                        (c.chiuso_il IS NOT NULL OR (c.scade_il IS NOT NULL AND c.scade_il <= NOW())) AS finito,
                        me.user_id IS NOT NULL AS sono_membro, COALESCE(me.responsabile, false) AS sono_responsabile
                   FROM voce_canali c LEFT JOIN voce_canali_membri me ON me.canale_id = c.id AND me.user_id = $1
                  WHERE $2 OR me.user_id IS NOT NULL
                  ORDER BY (c.chiuso_il IS NOT NULL), c.nome`, [req.user.id, tutti]);
            const ids = canali.map(c => c.id);
            const { rows: membri } = ids.length ? await pool.query(
                `SELECT m.canale_id, u.id, TRIM(CONCAT(u.nome, ' ', u.cognome)) AS nome, u.dispositivo, m.responsabile, m.entrato_il,
                        u.voce_stato, u.voce_stato_fino
                   FROM voce_canali_membri m JOIN users u ON u.id = m.user_id
                  WHERE m.canale_id = ANY($1::int[]) ORDER BY m.responsabile DESC, u.cognome, u.nome`, [ids]) : { rows: [] };
            const { rows: inviti } = ids.length ? await pool.query(
                `SELECT i.id, i.canale_id, u.id AS user_id, TRIM(CONCAT(u.nome, ' ', u.cognome)) AS nome, i.creato_il
                   FROM voce_canali_inviti i JOIN users u ON u.id = i.user_id
                  WHERE i.canale_id = ANY($1::int[]) AND i.risposta IS NULL ORDER BY i.creato_il`, [ids]) : { rows: [] };
            const { rows: mieiInviti } = await pool.query(
                `SELECT i.id, c.id AS canale_id, c.nome AS canale, TRIM(CONCAT(u.nome, ' ', u.cognome)) AS invitato_da, i.creato_il
                   FROM voce_canali_inviti i JOIN voce_canali c ON c.id = i.canale_id LEFT JOIN users u ON u.id = i.invitato_da
                  WHERE i.user_id = $1 AND i.risposta IS NULL AND c.chiuso_il IS NULL ORDER BY i.creato_il`, [req.user.id]);
            const io = (await pool.query('SELECT voce_stato, voce_stato_fino, voce_casa FROM users WHERE id = $1', [req.user.id])).rows[0];
            res.json({
                puo_creare: tutti,
                mio: { stato: statoVoceDi(io), stato_fino: io.voce_stato_fino, casa: io.voce_casa },
                inviti: mieiInviti,
                canali: canali.map(c => {
                    const gestito = tutti || c.sono_responsabile;
                    return {
                        ...c, gestisco: gestito,
                        membri: membri.filter(m => m.canale_id === c.id).map(m => ({ id: m.id, nome: m.nome, dispositivo: m.dispositivo, responsabile: m.responsabile, stato: statoVoceDi(m) })),
                        inviti: gestito ? inviti.filter(i => i.canale_id === c.id) : []
                    };
                })
            });
        } catch (e) {
            logger.error('Errore GET /api/voce/canali-permanenti:', e);
            res.status(500).json({ message: 'Errore nel leggere i canali.' });
        }
    });

    app.post('/api/voce/canali-permanenti', moduliAccesi, async (req, res) => {
        if (!gestisce(req)) return res.status(403).json({ message: 'I canali permanenti li crea chi li gestisce.' });
        const { campi, errore } = leggiCampi(req.body || {});
        if (errore) return res.status(400).json({ message: errore });
        try {
            const { rows: [c] } = await pool.query(
                'INSERT INTO voce_canali (nome, conservazione_giorni, scade_il, creato_da) VALUES ($1, $2, $3, $4) RETURNING *',
                [campi.nome, campi.conservazione_giorni, campi.scade_il, req.user.id]);
            registraAudit(req, 'voce.canale_creato', { tipo: 'canale_voce', id: c.id, dettagli: { nome: c.nome, giorni: c.conservazione_giorni, scade_il: c.scade_il } });
            res.status(201).json(c);
        } catch (e) {
            logger.error('Errore POST /api/voce/canali-permanenti:', e);
            res.status(500).json({ message: 'Canale non creato.' });
        }
    });

    app.put('/api/voce/canali-permanenti/:id', moduliAccesi, async (req, res) => {
        const id = Number.parseInt(req.params.id, 10);
        if (!gestisce(req)) return res.status(403).json({ message: 'I canali permanenti li modifica chi li gestisce.' });
        const { campi, errore } = leggiCampi(req.body || {}, true);
        if (errore) return res.status(400).json({ message: errore });
        try {
            const prima = await canale(id);
            if (!prima || prima.chiuso_il) return res.status(404).json({ message: 'Canale non trovato.' });
            const nuovo = { ...prima, ...campi };
            await pool.query('UPDATE voce_canali SET nome = $2, conservazione_giorni = $3, scade_il = $4 WHERE id = $1',
                [id, nuovo.nome, nuovo.conservazione_giorni, nuovo.scade_il]);
            registraAudit(req, 'voce.canale_modificato', { tipo: 'canale_voce', id, dettagli: campi });
            await aggiornaMembri(id);
            res.json(await canale(id));
        } catch (e) {
            logger.error('Errore PUT /api/voce/canali-permanenti:', e);
            res.status(500).json({ message: 'Canale non modificato.' });
        }
    });

    // La trascrizione la decide anche il responsabile del canale: spenta, il server non trascrive più
    // e toglie i testi già fatti (l'audio resta); riaccesa, rifà i testi dei messaggi ancora tenuti.
    app.put('/api/voce/canali-permanenti/:id/trascrizione', moduliAccesi, async (req, res) => {
        const id = Number.parseInt(req.params.id, 10);
        if (typeof req.body?.attiva !== 'boolean') return res.status(400).json({ message: 'Indica se la trascrizione è accesa.' });
        const attiva = req.body.attiva;
        try {
            const c = await canale(id);
            if (!c || c.chiuso_il) return res.status(404).json({ message: 'Canale non trovato.' });
            if (!gestisce(req) && !(await responsabileDi(id, req.user.id))) return res.status(403).json({ message: 'La trascrizione la decide chi gestisce il canale o il suo responsabile.' });
            if (c.trascrizione === attiva) return res.json({ ok: true, trascrizione: attiva });
            const client = await pool.connect();
            try {
                await client.query('BEGIN');
                await client.query('UPDATE voce_canali SET trascrizione = $2 WHERE id = $1', [id, attiva]);
                if (!attiva) {
                    await client.query(
                        `UPDATE voce_messaggi SET trascrizione = NULL, trascrizione_stato = 'spenta', trascritto_il = NULL
                          WHERE canale_permanente_id = $1`, [id]);
                }
                await client.query('COMMIT');
            } catch (e) {
                await client.query('ROLLBACK').catch(() => {});
                throw e;
            } finally {
                client.release();
            }
            registraAudit(req, attiva ? 'voce.canale_trascrizione_accesa' : 'voce.canale_trascrizione_spenta', { tipo: 'canale_voce', id, dettagli: { nome: c.nome } });
            if (attiva) riprendiCanale(id).catch(e => logger.warn(`[Voce] Trascrizioni del canale ${id} non riprese: ${e.message}`));
            else annunciaTrascrizioniSpente(`permanente:${id}`);
            res.json({ ok: true, trascrizione: attiva });
        } catch (e) {
            logger.error('Errore PUT /api/voce/canali-permanenti/:id/trascrizione:', e);
            res.status(500).json({ message: 'Impostazione non salvata.' });
        }
    });

    app.post('/api/voce/canali-permanenti/:id/chiudi', moduliAccesi, async (req, res) => {
        const id = Number.parseInt(req.params.id, 10);
        if (!gestisce(req)) return res.status(403).json({ message: 'I canali permanenti li chiude chi li gestisce.' });
        try {
            const r = await pool.query('UPDATE voce_canali SET chiuso_il = NOW() WHERE id = $1 AND chiuso_il IS NULL RETURNING nome', [id]);
            if (!r.rowCount) return res.status(404).json({ message: 'Canale non trovato o già chiuso.' });
            await pool.query("UPDATE voce_canali_inviti SET risposta = 'ritirato', risposto_il = NOW() WHERE canale_id = $1 AND risposta IS NULL", [id]);
            registraAudit(req, 'voce.canale_chiuso', { tipo: 'canale_voce', id, dettagli: { nome: r.rows[0].nome } });
            await aggiornaMembri(id);
            res.json({ ok: true });
        } catch (e) {
            logger.error('Errore POST /api/voce/canali-permanenti/:id/chiudi:', e);
            res.status(500).json({ message: 'Canale non chiuso.' });
        }
    });

    app.get('/api/voce/persone-invitabili', moduliAccesi, async (req, res) => {
        const id = Number.parseInt(req.query.canale, 10);
        try {
            if (!gestisce(req) && !(await responsabileDi(id, req.user.id))) return res.status(403).json({ message: 'Invita chi gestisce il canale.' });
            const { rows } = await pool.query(
                `SELECT u.id, TRIM(CONCAT(u.nome, ' ', u.cognome)) AS nome,
                        EXISTS (SELECT 1 FROM utenti_ruoli r WHERE r.user_id = u.id AND r.ruolo = 'esterno') AS esterno
                   FROM users u
                  WHERE COALESCE(u.is_active, true) AND u.eliminato_il IS NULL AND NOT u.dispositivo AND COALESCE(u.temporaneo, false) = false
                    AND NOT EXISTS (SELECT 1 FROM voce_canali_membri m WHERE m.canale_id = $1 AND m.user_id = u.id)
                    AND NOT EXISTS (SELECT 1 FROM voce_canali_inviti i WHERE i.canale_id = $1 AND i.user_id = u.id AND i.risposta IS NULL)
                  ORDER BY u.cognome, u.nome`, [id]);
            res.json({ persone: rows });
        } catch (e) {
            logger.error('Errore GET /api/voce/persone-invitabili:', e);
            res.status(500).json({ message: 'Errore nel leggere le persone.' });
        }
    });

    app.post('/api/voce/canali-permanenti/:id/inviti', moduliAccesi, async (req, res) => {
        const id = Number.parseInt(req.params.id, 10);
        const userId = Number.parseInt(req.body?.user_id, 10);
        if (!Number.isInteger(userId)) return res.status(400).json({ message: 'Indica chi invitare.' });
        try {
            const c = await canale(id);
            if (!c || c.chiuso_il) return res.status(404).json({ message: 'Canale non trovato.' });
            if (!gestisce(req) && !(await responsabileDi(id, req.user.id))) return res.status(403).json({ message: 'Invita chi gestisce il canale o il suo responsabile.' });
            if (!(await puoEssereInvitato(userId))) return res.status(400).json({ message: 'Si invitano solo persone con un accesso attivo e permanente.' });
            if ((await pool.query('SELECT 1 FROM voce_canali_membri WHERE canale_id = $1 AND user_id = $2', [id, userId])).rowCount) {
                return res.status(409).json({ message: 'È già nel canale.' });
            }
            const { rows: [invito] } = await pool.query(
                `INSERT INTO voce_canali_inviti (canale_id, user_id, invitato_da) VALUES ($1, $2, $3)
                 ON CONFLICT (canale_id, user_id) WHERE risposta IS NULL DO NOTHING RETURNING id`, [id, userId, req.user.id]);
            if (!invito) return res.status(409).json({ message: 'L\'invito è già partito: aspetta la risposta.' });
            await notifiche.notifica(userId, {
                tipo: 'invito_canale', categoria: 'personale',
                titolo: `Invito al canale radio «${c.nome}»`,
                testo: 'Apri la radio dell\'app o la pagina Canali radio per accettare o rifiutare.',
                riferimento: { tipo: 'canale_voce', id }, chiave: `invito-canale-${invito.id}`
            });
            registraAudit(req, 'voce.canale_invito', { tipo: 'canale_voce', id, dettagli: { invitato: userId } });
            res.status(201).json({ id: invito.id });
        } catch (e) {
            logger.error('Errore POST /api/voce/canali-permanenti/:id/inviti:', e);
            res.status(500).json({ message: 'Invito non mandato.' });
        }
    });

    app.delete('/api/voce/canali-permanenti/:id/inviti/:invito', moduliAccesi, async (req, res) => {
        const id = Number.parseInt(req.params.id, 10);
        const invito = Number.parseInt(req.params.invito, 10);
        try {
            if (!gestisce(req) && !(await responsabileDi(id, req.user.id))) return res.status(403).json({ message: 'Ritira l\'invito chi gestisce il canale.' });
            const r = await pool.query(
                "UPDATE voce_canali_inviti SET risposta = 'ritirato', risposto_il = NOW() WHERE id = $1 AND canale_id = $2 AND risposta IS NULL RETURNING user_id",
                [invito, id]);
            if (!r.rowCount) return res.status(404).json({ message: 'Invito non trovato.' });
            await notifiche.scadi({ tipo: 'invito_canale', userId: r.rows[0].user_id, riferimento: { tipo: 'canale_voce', id } });
            registraAudit(req, 'voce.canale_invito_ritirato', { tipo: 'canale_voce', id, dettagli: { invitato: r.rows[0].user_id } });
            res.json({ ok: true });
        } catch (e) {
            logger.error('Errore DELETE invito canale:', e);
            res.status(500).json({ message: 'Invito non ritirato.' });
        }
    });

    // Dalla notifica dell'app si conosce il canale, non l'invito.
    app.post('/api/voce/canali-permanenti/:id/rispondi', moduliAccesi, async (req, res) => {
        try {
            const r = await pool.query('SELECT id FROM voce_canali_inviti WHERE canale_id = $1 AND user_id = $2 AND risposta IS NULL',
                [Number.parseInt(req.params.id, 10) || 0, req.user.id]);
            if (!r.rows[0]) return res.status(404).json({ message: 'Invito non trovato, già risposto o ritirato.' });
            await rispondiInvito(req, res, r.rows[0].id);
        } catch (e) {
            logger.error('Errore POST /api/voce/canali-permanenti/:id/rispondi:', e);
            if (!res.headersSent) res.status(500).json({ message: 'Risposta non salvata.' });
        }
    });

    app.post('/api/voce/inviti/:id/risposta', moduliAccesi, (req, res) => rispondiInvito(req, res, Number.parseInt(req.params.id, 10)));

    app.put('/api/voce/canali-permanenti/:id/membri/:userId', moduliAccesi, async (req, res) => {
        const id = Number.parseInt(req.params.id, 10);
        const userId = Number.parseInt(req.params.userId, 10);
        if (!gestisce(req)) return res.status(403).json({ message: 'I responsabili li nomina chi gestisce i canali.' });
        if (typeof req.body?.responsabile !== 'boolean') return res.status(400).json({ message: 'Indica se è responsabile.' });
        try {
            const r = await pool.query(`UPDATE voce_canali_membri SET responsabile = $3 WHERE canale_id = $1 AND user_id = $2
                AND NOT EXISTS (SELECT 1 FROM users WHERE id = $2 AND dispositivo)`, [id, userId, req.body.responsabile]);
            if (!r.rowCount) return res.status(404).json({ message: 'Non è nel canale.' });
            registraAudit(req, req.body.responsabile ? 'voce.canale_responsabile_nominato' : 'voce.canale_responsabile_tolto', { tipo: 'canale_voce', id, dettagli: { persona: userId } });
            await aggiornaPersonaVoce(userId);
            res.json({ ok: true });
        } catch (e) {
            logger.error('Errore PUT membro canale:', e);
            res.status(500).json({ message: 'Modifica non salvata.' });
        }
    });

    // Chi esce non chiede il permesso; chi è tolto non rientra se non con un nuovo invito.
    app.delete('/api/voce/canali-permanenti/:id/membri/:userId', moduliAccesi, async (req, res) => {
        const id = Number.parseInt(req.params.id, 10);
        const userId = Number.parseInt(req.params.userId, 10);
        const esce = userId === req.user.id;
        try {
            if (!esce && !gestisce(req) && !(await responsabileDi(id, req.user.id))) return res.status(403).json({ message: 'Toglie le persone chi gestisce il canale.' });
            const r = await pool.query('DELETE FROM voce_canali_membri WHERE canale_id = $1 AND user_id = $2', [id, userId]);
            if (!r.rowCount) return res.status(404).json({ message: 'Non è nel canale.' });
            await pool.query('UPDATE users SET voce_casa = NULL WHERE id = $1 AND voce_casa = $2', [userId, id]);
            registraAudit(req, esce ? 'voce.canale_uscita' : 'voce.canale_tolto', { tipo: 'canale_voce', id, dettagli: { persona: userId } });
            await aggiornaPersonaVoce(userId);
            res.json({ ok: true });
        } catch (e) {
            logger.error('Errore DELETE membro canale:', e);
            res.status(500).json({ message: 'Uscita non registrata.' });
        }
    });

    app.put('/api/voce/mia-casa', moduliAccesi, async (req, res) => {
        const id = req.body?.canale_id === null ? null : Number.parseInt(req.body?.canale_id, 10);
        try {
            if (id !== null && !(await pool.query('SELECT 1 FROM voce_canali_membri WHERE canale_id = $1 AND user_id = $2', [id, req.user.id])).rowCount) {
                return res.status(404).json({ message: 'Non sei in questo canale.' });
            }
            await pool.query('UPDATE users SET voce_casa = $2 WHERE id = $1', [req.user.id, id]);
            await aggiornaPersonaVoce(req.user.id);
            res.json({ casa: id });
        } catch (e) {
            logger.error('Errore PUT /api/voce/mia-casa:', e);
            res.status(500).json({ message: 'Scelta non salvata.' });
        }
    });

    // Lo stato vale anche in emergenza: non c'è bisogno del modulo dei canali permanenti.
    app.put('/api/voce/mio-stato', async (req, res) => {
        const stato = req.body?.stato;
        if (!STATI.includes(stato)) return res.status(400).json({ message: 'Stato non valido.' });
        let fino = null;
        if (stato === 'non_disturbare' && req.body?.fino) {
            const d = new Date(req.body.fino);
            if (Number.isNaN(d.getTime()) || d <= new Date() || d.getTime() - Date.now() > MASSIMO_NON_DISTURBARE_MS) {
                return res.status(400).json({ message: 'Il non disturbare dura al massimo una settimana; senza scadenza va scelto «finché non lo tolgo».' });
            }
            fino = d.toISOString();
        }
        try {
            await pool.query('UPDATE users SET voce_stato = $2, voce_stato_fino = $3 WHERE id = $1', [req.user.id, stato, fino]);
            await aggiornaPersonaVoce(req.user.id);
            res.json({ stato, stato_fino: fino });
        } catch (e) {
            logger.error('Errore PUT /api/voce/mio-stato:', e);
            res.status(500).json({ message: 'Stato non salvato.' });
        }
    });
}

async function aggiornaMembri(canaleId) {
    const { rows } = await pool.query('SELECT user_id FROM voce_canali_membri WHERE canale_id = $1', [canaleId]);
    for (const r of rows) await aggiornaPersonaVoce(r.user_id);
}

async function rispondiInvito(req, res, id) {
    const accetta = req.body?.accetta === true;
    if (typeof req.body?.accetta !== 'boolean') return res.status(400).json({ message: 'Accetta o rifiuta.' });
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const { rows: [invito] } = await client.query(
            `UPDATE voce_canali_inviti i SET risposta = $3, risposto_il = NOW()
               FROM voce_canali c
              WHERE i.id = $1 AND i.user_id = $2 AND i.risposta IS NULL AND c.id = i.canale_id AND c.chiuso_il IS NULL
              RETURNING i.canale_id, c.nome`, [id, req.user.id, accetta ? 'accettato' : 'rifiutato']);
        if (!invito) {
            await client.query('ROLLBACK');
            return res.status(404).json({ message: 'Invito non trovato, già risposto o ritirato.' });
        }
        if (accetta) {
            await client.query('INSERT INTO voce_canali_membri (canale_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [invito.canale_id, req.user.id]);
        }
        await client.query('COMMIT');
        await notifiche.scadi({ tipo: 'invito_canale', userId: req.user.id, riferimento: { tipo: 'canale_voce', id: invito.canale_id } });
        registraAudit(req, accetta ? 'voce.canale_ingresso' : 'voce.canale_invito_rifiutato', { tipo: 'canale_voce', id: invito.canale_id });
        if (accetta) await aggiornaPersonaVoce(req.user.id);
        res.json({ ok: true, canale_id: invito.canale_id });
    } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        logger.error('Errore POST /api/voce/inviti/:id/risposta:', e);
        res.status(500).json({ message: 'Risposta non salvata.' });
    } finally {
        client.release();
    }
}
