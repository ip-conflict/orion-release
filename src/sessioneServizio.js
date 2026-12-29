// La sessione ridotta di chi è in squadra a emergenza aperta, quando quella completa è scaduta.

import logger from './logger.js';
import { registraAudit } from './audit.js';
import { GIORNI_DI_SERVIZIO, diServizio, emettiSessione, sqlServizioValido } from './autenticazione.js';
import { pool } from './db.js';
import { consumaSfida, nuovaSfida, sfidaBuona } from './dispositiviRadio.js';
import { servizioLimiter } from './middleware/rateLimiters.js';
import { activeEmergency } from './statoEmergenza.js';
import { chiavePubblica, firmaValida } from './telefoniChiave.js';

const MINUTI_DALL_ACCESSO = 5;
const MAX_CHIAVI_PER_PERSONA = 5;

export const testoChiaveServizio = (chiave) => `orion-servizio-chiave:${chiave}`;
export const testoAccessoServizio = (id, sfida) => `orion-servizio-accesso:${id}:${sfida}`;

export function registraRotteServizioPubbliche(app) {
    app.post('/api/servizio/sfida', servizioLimiter, (req, res) => res.json({ sfida: nuovaSfida() }));

    app.post('/api/servizio/accesso', servizioLimiter, async (req, res) => {
        const id = Number(req.body?.chiave);
        const { sfida, firma } = req.body || {};
        if (!Number.isInteger(id) || id <= 0 || id > 2147483647) return res.status(400).json({ message: 'Chiave non valida.' });
        if (!sfidaBuona(sfida)) return res.status(409).json({ message: 'La richiesta è scaduta: riprova.', sfida_scaduta: true });
        try {
            const { rows: [k] } = await pool.query(
                `SELECT k.id AS chiave_id, k.chiave_pubblica, k.rinnovo_id, u.id, u.username, u.role,
                        ARRAY(SELECT ruolo::text FROM utenti_ruoli WHERE user_id = u.id) AS ruoli,
                        ${sqlServizioValido('k.id', 'u.id')} AS in_servizio
                   FROM chiavi_servizio k JOIN users u ON u.id = k.user_id
                  WHERE k.id = $1 AND k.verificata_il > NOW() - make_interval(days => $2)
                    AND COALESCE(u.is_active, true) AND u.eliminato_il IS NULL AND NOT u.temporaneo AND NOT u.dispositivo`,
                [id, GIORNI_DI_SERVIZIO]);
            // chiave_tolta dice al telefono di dimenticarla; negli altri casi può servirgli più tardi, se entra in squadra.
            if (!k || !firmaValida(k.chiave_pubblica, testoAccessoServizio(id, sfida), firma)) {
                return res.status(401).json({ message: 'Entra di nuovo in ORION.', chiave_tolta: true });
            }
            if (!activeEmergency || !k.in_servizio) {
                return res.status(403).json({ message: "Senza accesso si resta in servizio solo a emergenza aperta e in una squadra.", fuori_servizio: true });
            }
            if (!sfidaBuona(sfida)) return res.status(409).json({ message: 'La richiesta è scaduta: riprova.', sfida_scaduta: true });
            consumaSfida(sfida);
            await pool.query('UPDATE chiavi_servizio SET usata_il = NOW() WHERE id = $1', [id]);
            const { token } = emettiSessione(res, k, [k.ruoli.includes('esterno') ? 'esterno' : 'volontario'], { via: 'servizio', servizio: id, rinnovo: k.rinnovo_id });
            registraAudit({ user: k, ip: req.ip }, 'sessione.servizio', { tipo: 'utente', id: k.id, dettagli: { emergenza_id: activeEmergency.id } });
            res.json({ token, userId: k.id, username: k.username, servizio: true });
        } catch (e) {
            logger.error('Errore POST /api/servizio/accesso:', e);
            res.status(500).json({ message: 'Errore interno del server' });
        }
    });
}

export function registraRotteServizio(app) {
    app.post('/api/servizio/chiave', async (req, res) => {
        // Come per l'impronta: una sessione rubata non deve poter diventare un accesso di giorni.
        const appenaEntrato = Number.isInteger(req.user.ems) && Date.now() - req.user.ems < MINUTI_DALL_ACCESSO * 60 * 1000;
        if (req.user.temporaneo || diServizio(req.user) || !appenaEntrato || !req.user.jti) {
            return res.status(403).json({ message: 'Il telefono si prepara al servizio solo subito dopo un accesso completo.' });
        }
        const pubblica = chiavePubblica(req.body?.chiave);
        if (!pubblica || !firmaValida(pubblica, testoChiaveServizio(pubblica), req.body?.firma)) {
            return res.status(400).json({ message: 'Il telefono non ha confermato la sua chiave.' });
        }
        const dispositivo = typeof req.body?.dispositivo === 'string' ? req.body.dispositivo.slice(0, 100) : null;
        try {
            const { rows: [k] } = await pool.query(
                `INSERT INTO chiavi_servizio AS k (user_id, chiave_pubblica, dispositivo, sessione, rinnovo_id) VALUES ($1, $2, $3, $4, $5)
                 ON CONFLICT (chiave_pubblica) DO UPDATE SET dispositivo = EXCLUDED.dispositivo, sessione = EXCLUDED.sessione,
                        rinnovo_id = EXCLUDED.rinnovo_id, verificata_il = NOW() WHERE k.user_id = EXCLUDED.user_id
                 RETURNING id`, [req.user.id, pubblica, dispositivo, req.user.jti, req.user.rin ?? null]);
            if (!k) return res.status(409).json({ message: 'Questa chiave è di un altro utente.' });
            await pool.query(
                `DELETE FROM chiavi_servizio WHERE user_id = $1 AND id NOT IN
                   (SELECT id FROM chiavi_servizio WHERE user_id = $1 ORDER BY verificata_il DESC, id DESC LIMIT $2)`,
                [req.user.id, MAX_CHIAVI_PER_PERSONA]);
            res.status(201).json({ chiave: k.id, giorni: GIORNI_DI_SERVIZIO });
        } catch (e) {
            logger.error('Errore POST /api/servizio/chiave:', e);
            res.status(500).json({ message: 'Errore interno del server' });
        }
    });
}

export async function pulisciChiaviServizio() {
    try {
        await pool.query('DELETE FROM chiavi_servizio WHERE verificata_il < NOW() - make_interval(days => $1)', [GIORNI_DI_SERVIZIO]);
    } catch (e) {
        logger.error('Pulizia delle chiavi di servizio non riuscita:', e);
    }
}
