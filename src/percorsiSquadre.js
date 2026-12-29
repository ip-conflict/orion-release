// Il percorso scelto dal telefono di una squadra, per vederlo dal centro operativo finché è in viaggio.

import logger from './logger.js';
import { ACTIVE_REPORT_STATUSES_BACKEND } from './costanti.js';
import { pool } from './db.js';
import { activeEmergency } from './statoEmergenza.js';
import { avvisaClienti } from './tempoReale.js';

const IN_VIAGGIO = ['assegnata', 'partita'];
const NAVIGATORI = ['google', 'orion'];
const PUNTI_MASSIMI = 1500;
const ETA_MASSIMA_MS = 6 * 3600000;

const intero = (v, massimo) => Number.isInteger(v) && v >= 0 && v <= massimo;
const elencoId = (v) => Array.isArray(v) && v.length <= 100 && v.every(id => intero(id, 2147483647) && id > 0);
const puntoValido = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
const cinqueDecimali = (n) => Math.round(n * 1e5) / 1e5;

function leggiPercorso(corpo) {
    const { segnalazione_id, linea, metri, secondi, navigatore, evita = [], attraversa = [], eta_ms = 0 } = corpo ?? {};
    if (!intero(segnalazione_id, 2147483647)) return { errore: 'Manca la segnalazione.' };
    if (!Array.isArray(linea) || linea.length < 2 || linea.length > PUNTI_MASSIMI || !linea.every(puntoValido)) {
        return { errore: `Il percorso è una linea da 2 a ${PUNTI_MASSIMI} punti [longitudine, latitudine].` };
    }
    if (!intero(metri, 1e7) || !intero(secondi, 1e7)) return { errore: 'Distanza e durata sono numeri interi.' };
    if (!NAVIGATORI.includes(navigatore)) return { errore: `Il navigatore è uno fra: ${NAVIGATORI.join(', ')}.` };
    if (!elencoId(evita) || !elencoId(attraversa)) return { errore: 'Le zone evitate e attraversate sono elenchi di al massimo 100 numeri.' };
    return {
        percorso: {
            segnalazione_id, metri, secondi, navigatore, evita, attraversa,
            linea: linea.map(p => p.map(cinqueDecimali)),
            etaSecondi: Number.isFinite(eta_ms) ? Math.min(Math.max(eta_ms, 0), ETA_MASSIMA_MS) / 1000 : 0
        }
    };
}

// Dove andrà una squadra serve solo finché ci sta andando: appena non è più in viaggio si cancella.
export async function cancellaPercorsiFiniti(db = pool) {
    await db.query(
        `DELETE FROM percorsi_squadre p USING report_team_assignments a JOIN reports r ON r.id = a.report_id
          WHERE a.assignment_id = p.assignment_id AND NOT (a.stato = ANY($1::text[]) AND r.status = ANY($2::text[]))`,
        [IN_VIAGGIO, ACTIVE_REPORT_STATUSES_BACKEND]);
}

export function registraRottePercorsiSquadre(app) {
    app.put('/api/squadre/:id/percorso', async (req, res) => {
        const squadraId = Number(req.params.id);
        if (!intero(squadraId, 2147483647)) return res.status(400).json({ message: 'Squadra non valida.' });
        const { percorso: p, errore } = leggiPercorso(req.body);
        if (errore) return res.status(400).json({ message: errore });
        try {
            const membro = await pool.query('SELECT 1 FROM squadra_membri WHERE squadra_id = $1 AND username = $2', [squadraId, req.user.username]);
            if (!membro.rowCount) return res.status(403).json({ message: 'Il percorso lo manda solo chi è nella squadra.' });
            const acceso = await pool.query("SELECT 1 FROM branding_settings WHERE setting_key = 'percorsi_enabled' AND setting_value = 'true'");
            if (!acceso.rowCount) return res.status(409).json({ message: 'I Percorsi sicuri sono spenti.' });
            const { rows } = await pool.query(
                `SELECT a.assignment_id FROM report_team_assignments a JOIN reports r ON r.id = a.report_id
                  WHERE a.squadra_id = $1 AND a.report_id = $2 AND r.emergency_id = $3 AND a.stato = ANY($4::text[]) AND r.status = ANY($5::text[])`,
                [squadraId, p.segnalazione_id, activeEmergency?.id ?? null, IN_VIAGGIO, ACTIVE_REPORT_STATUSES_BACKEND]);
            if (!rows.length) return res.status(409).json({ message: 'La squadra non è in viaggio verso questa segnalazione.' });
            // Un percorso rimasto senza rete non deve coprire quello che un compagno ha scelto dopo.
            await pool.query(
                `INSERT INTO percorsi_squadre (assignment_id, linea, metri, secondi, navigatore, evita, attraversa, scelto_da, scelto_il)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW() - make_interval(secs => $9::float8))
                 ON CONFLICT (assignment_id) DO UPDATE SET linea = EXCLUDED.linea, metri = EXCLUDED.metri, secondi = EXCLUDED.secondi,
                    navigatore = EXCLUDED.navigatore, evita = EXCLUDED.evita, attraversa = EXCLUDED.attraversa,
                    scelto_da = EXCLUDED.scelto_da, scelto_il = EXCLUDED.scelto_il
                  WHERE percorsi_squadre.scelto_il <= EXCLUDED.scelto_il`,
                [rows[0].assignment_id, JSON.stringify(p.linea), p.metri, p.secondi, p.navigatore, p.evita, p.attraversa, req.user.id, p.etaSecondi]);
            res.json({ message: 'Percorso ricevuto.' });
            // Solo il numero della squadra: chi lo può vedere lo chiede.
            avvisaClienti('percorso_squadra', { squadraId });
        } catch (e) {
            logger.error('Errore PUT /api/squadre/:id/percorso:', { error: e.message });
            if (!res.headersSent) res.status(500).json({ message: 'Percorso non salvato.' });
        }
    });

    app.get('/api/squadre/:id/percorso', async (req, res) => {
        const squadraId = Number(req.params.id);
        if (!intero(squadraId, 2147483647)) return res.status(400).json({ message: 'Squadra non valida.' });
        try {
            const { rows } = await pool.query(
                `SELECT a.report_id AS segnalazione_id, p.linea, p.metri, p.secondi, p.navigatore, p.scelto_il,
                        NULLIF(CONCAT_WS(' ', u.nome, u.cognome), '') AS scelto_da,
                        (SELECT COALESCE(json_agg(json_build_object('tipo', e.tipo, 'nome', e.nome) ORDER BY e.id), '[]') FROM elementi_mappa e WHERE e.id = ANY(p.evita)) AS evita,
                        (SELECT COALESCE(json_agg(json_build_object('tipo', e.tipo, 'nome', e.nome) ORDER BY e.id), '[]') FROM elementi_mappa e WHERE e.id = ANY(p.attraversa)) AS attraversa
                   FROM percorsi_squadre p JOIN report_team_assignments a ON a.assignment_id = p.assignment_id
                   JOIN reports r ON r.id = a.report_id LEFT JOIN users u ON u.id = p.scelto_da
                  WHERE a.squadra_id = $1 AND r.emergency_id = $2 AND a.stato = ANY($3::text[]) AND r.status = ANY($4::text[])
                  ORDER BY p.scelto_il DESC LIMIT 1`,
                [squadraId, activeEmergency?.id ?? null, IN_VIAGGIO, ACTIVE_REPORT_STATUSES_BACKEND]);
            res.json({ percorso: rows[0] ?? null });
        } catch (e) {
            logger.error('Errore GET /api/squadre/:id/percorso:', { error: e.message });
            res.status(500).json({ message: 'Percorso non disponibile.' });
        }
    });
}
