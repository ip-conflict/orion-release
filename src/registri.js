// Il registro e il debug dalla pagina Sistema, e il registro di MediaMTX letto dal file condiviso.
import fs from 'fs';
import { pool } from './db.js';
import { MODULI_DEBUG, RIGHE_TENUTE, debugAcceso, impostaDebug, maschera, righe, scadenzaDebug, ultimaRiga } from './registroMemoria.js';

const CHIAVE_DEBUG = 'debug_moduli';
const ORA_MS = () => parseInt(process.env.ORION_DEBUG_ORA_MS, 10) || 3600000;
// MediaMTX non accorcia il suo file: oltre questa misura se ne tiene la coda.
const MASSIMO_FILE_MEDIAMTX = 5 * 1024 * 1024;

let lettiIl = 0;
async function leggiDebug(forzata = false) {
    if (!forzata && Date.now() - lettiIl < 15000) return;
    try {
        const r = await pool.query('SELECT setting_value FROM branding_settings WHERE setting_key = $1', [CHIAVE_DEBUG]);
        const letto = r.rows[0]?.setting_value ? JSON.parse(r.rows[0].setting_value) : {};
        impostaDebug(Object.fromEntries(Object.entries(letto).map(([k, v]) => [k, Date.parse(v) || 0])));
        lettiIl = Date.now();
    } catch { /* il database non risponde: si tiene quello che si sapeva */ }
}
const fino = (modulo) => (debugAcceso(modulo) ? new Date(scadenzaDebug(modulo)).toISOString() : null);

async function scriviDebug(modulo, ore) {
    await leggiDebug(true);
    const nuovi = Object.fromEntries(Object.keys(MODULI_DEBUG).filter(debugAcceso).map(k => [k, fino(k)]));
    if (ore > 0) nuovi[modulo] = new Date(Date.now() + ore * ORA_MS()).toISOString();
    else delete nuovi[modulo];
    await pool.query(
        `INSERT INTO branding_settings (setting_key, setting_value, updated_at) VALUES ($1, $2, NOW())
         ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = NOW()`,
        [CHIAVE_DEBUG, JSON.stringify(nuovi)]);
    await leggiDebug(true);
}

const LIVELLO_MEDIAMTX = { DEB: 'debug', INF: 'info', WAR: 'warn', ERR: 'error' };
async function righeMediaMtx(file) {
    let fd;
    try { fd = await fs.promises.open(file, 'r'); } catch { return null; }
    try {
        const { size } = await fd.stat();
        const da = Math.max(0, size - 256 * 1024);
        const buf = Buffer.alloc(size - da);
        await fd.read(buf, 0, buf.length, da);
        const testo = buf.toString('utf8');
        const elenco = (da > 0 ? testo.slice(testo.indexOf('\n') + 1) : testo).split('\n').filter(Boolean).slice(-RIGHE_TENUTE);
        return elenco.map((riga, i) => {
            const m = /^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}:\d{2}:\d{2}) (DEB|INF|WAR|ERR) (.*)$/.exec(riga);
            return m
                ? { n: i + 1, il: `${m[1]}-${m[2]}-${m[3]}T${m[4]}`, livello: LIVELLO_MEDIAMTX[m[5]], modulo: 'MediaMTX', testo: maschera(m[6]) }
                : { n: i + 1, il: null, livello: 'info', modulo: 'MediaMTX', testo: maschera(riga) };
        });
    } finally {
        await fd.close();
    }
}

// MediaMTX scrive il file in aggiunta (O_APPEND): troncato, continua a scrivere in fondo.
export async function accorciaRegistroMediaMtx(file = process.env.ORION_DRONE_REGISTRO) {
    if (!file) return;
    try {
        const { size } = await fs.promises.stat(file);
        if (size <= MASSIMO_FILE_MEDIAMTX) return;
        const fd = await fs.promises.open(file, 'r+');
        try {
            const coda = Buffer.alloc(512 * 1024);
            await fd.read(coda, 0, coda.length, size - coda.length);
            await fd.truncate(0);
            await fd.write(coda.subarray(coda.indexOf(10) + 1), 0, undefined, 0);
        } finally {
            await fd.close();
        }
    } catch { /* il file non c'è, o non è dell'utente dell'istanza: lo dice la pagina */ }
}

export function registraRotteRegistri(app, { soloAdmin, registraAudit, logger }) {
    leggiDebug().catch(() => {});
    setInterval(() => leggiDebug().catch(() => {}), 30000).unref();

    app.get('/api/sistema/registro', soloAdmin, async (req, res) => {
        await leggiDebug();
        const dopo = parseInt(req.query.dopo, 10) || 0;
        const debug = Object.fromEntries(Object.keys(MODULI_DEBUG).map(k => [k, fino(k)]));
        if (req.query.fonte === 'mediamtx') {
            const file = process.env.ORION_DRONE_REGISTRO;
            const elenco = file ? await righeMediaMtx(file) : null;
            return res.json({
                fonte: 'mediamtx', righe: elenco || [], debug, moduli_debug: MODULI_DEBUG,
                assente: elenco === null ? (file ? 'Il registro di MediaMTX non c\'è ancora: si crea quando MediaMTX riparte.' : 'Il registro di MediaMTX si vede dalle istanze in container con il drone installato da questa versione: su quelle installate prima va rilanciato attiva-drone.sh.') : null
            });
        }
        res.json({
            fonte: 'orion', righe: righe.filter(r => r.n > dopo), ultimo: ultimaRiga(), debug, moduli_debug: MODULI_DEBUG,
            moduli: [...new Set(righe.map(r => r.modulo))].sort()
        });
    });

    app.get('/api/sistema/registro/scarica', soloAdmin, (req, res) => {
        registraAudit(req, 'sistema.registro_scaricato', {});
        res.set({ 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': 'attachment; filename="orion-registro.txt"' });
        res.send(righe.map(r => `${r.il} ${r.livello.toUpperCase()} [${r.modulo}] ${r.testo}`).join('\n') + '\n');
    });

    app.put('/api/sistema/registro/debug', soloAdmin, async (req, res) => {
        const { modulo, ore } = req.body || {};
        if (!Object.hasOwn(MODULI_DEBUG, modulo)) return res.status(400).json({ message: 'Modulo sconosciuto.' });
        if (![0, 1, 4].includes(Number(ore))) return res.status(400).json({ message: 'Il debug si accende per 1 o 4 ore, oppure si spegne.' });
        try {
            await scriviDebug(modulo, Number(ore));
            registraAudit(req, 'sistema.debug', { dettagli: { modulo, ore: Number(ore) } });
            logger.warn(`[Sistema] Debug di ${MODULI_DEBUG[modulo]} ${Number(ore) ? `acceso per ${ore} ${Number(ore) === 1 ? 'ora' : 'ore'}` : 'spento'} da ${req.user.username}.`);
            res.json({ modulo, fino: fino(modulo) });
        } catch (e) {
            logger.error('Errore PUT /api/sistema/registro/debug:', e);
            res.status(500).json({ message: 'Errore nel cambiare il debug.' });
        }
    });
}
