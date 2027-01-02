import logger from './logger.js';
import { ruoliDi } from './autenticazione.js';
import { pool } from './db.js';
import { haPermesso } from './permessi.js';

// La stessa regola dell'app (capacita() in appMobile.js): un permesso diverso fra sito e app si aggira passando dall'altro.
export async function puoComporreSquadre(req) {
    if (!req.user || ruoliDi(req.user).includes('esterno')) return false;
    if (haPermesso(req, 'emergenze.apertura')) return true;
    const inSala = await pool.query(
        'SELECT 1 FROM squadra_membri sm JOIN squadre s ON s.id = sm.squadra_id WHERE s.coc AND sm.username = $1', [req.user.username]);
    return inSala.rowCount > 0;
}

export async function soloChiComponeSquadre(req, res, next) {
    try {
        if (await puoComporreSquadre(req)) return next();
        logger.warn(`[Permessi] ${req.user?.username} ha tentato ${req.method} ${req.originalUrl} senza poter comporre le squadre`);
        res.status(403).json({ message: 'Le squadre le compone chi può aprire le emergenze o è nella Sala operativa.' });
    } catch (e) {
        logger.error('Errore nel controllo di chi compone le squadre:', e);
        res.status(500).json({ message: 'Errore interno.' });
    }
}
