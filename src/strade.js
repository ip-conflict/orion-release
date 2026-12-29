// Le strade del territorio che i telefoni scaricano per calcolare da soli il percorso.

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Worker } from 'worker_threads';
import logger from './logger.js';
import { registraAudit } from './audit.js';
import { pool } from './db.js';
import { BYTE_MASSIMI } from './formatoStrade.js';
import { RADICE_DATI } from './percorsi.js';
import { haPermesso, richiedePermesso } from './permessi.js';
import { activeEmergency } from './statoEmergenza.js';
import { notifiche } from './tempoReale.js';
import {
    AREA_MASSIMA_KM2, RAGGIO_DI_BASE_KM, RAGGIO_MASSIMO_KM, RAGGIO_MINIMO_KM, VERTICI_MASSIMI,
    areaTerritorio, improntaTerritorio, territorioCompleto, territorioValido
} from './territorio.js';

const CARTELLA = path.join(RADICE_DATI, 'protected_uploads', 'strade');
const INFO = path.join(CARTELLA, 'strade.json');
const INDIRIZZO = process.env.ORION_STRADE_URL || 'https://overpass-api.de/api/interpreter';
const PAUSA_MS = parseInt(process.env.ORION_STRADE_PAUSA_MS, 10) || 5000;

const GIORNO_MS = 86400000;
const GIORNI_TRA_SCARICHI = 30;
const GIORNI_STRADE_VECCHIE = 60;
const RIPROVA_DOPO_MS = 6 * 3600000;
const TEMPO_MASSIMO_MS = 3 * 3600000;
const KB_PER_KM2 = 1.9;
const CHIAVI = ['percorsi_enabled', 'percorsi_territorio', 'map_center_lat', 'map_center_lon'];

let info = null;
let lavoro = null;
let ultimoErrore = null;
let nonPrimaDi = 0;

const fileDi = (i) => path.join(CARTELLA, `strade-${i.sha256}.orst`);
const oraDiNotte = () => {
    const ora = Number(new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
    return ora >= 2 && ora < 5;
};

async function impostazioni() {
    const { rows } = await pool.query('SELECT setting_key, setting_value FROM branding_settings WHERE setting_key = ANY($1::text[])', [CHIAVI]);
    const s = Object.fromEntries(rows.map(r => [r.setting_key, r.setting_value]));
    const lat = parseFloat(s.map_center_lat), lon = parseFloat(s.map_center_lon);
    const centro = Number.isFinite(lat) && Number.isFinite(lon) ? [lon, lat] : null;
    let salvato = null;
    try { salvato = territorioValido(JSON.parse(s.percorsi_territorio)).valore ?? null; } catch { /* mai scelto: vale il cerchio di base */ }
    return {
        acceso: s.percorsi_enabled === 'true', centro,
        salvato: salvato ?? { tipo: 'cerchio', raggio_km: RAGGIO_DI_BASE_KM },
        territorio: territorioCompleto(salvato, centro)
    };
}

function leggiInfo() {
    try {
        const letto = JSON.parse(fs.readFileSync(INFO, 'utf8'));
        info = fs.existsSync(fileDi(letto)) ? letto : null;
    } catch (e) {
        if (e.code !== 'ENOENT') logger.error('[Strade] Descrizione del file non leggibile:', { error: e.message });
        info = null;
    }
}

function pubblica(parziale, fatto, altro) {
    const vecchia = info;
    const nuova = { ...fatto, ...altro, pubblicata_il: new Date().toISOString() };
    fs.renameSync(parziale, fileDi(nuova));
    fs.writeFileSync(`${INFO}.part`, JSON.stringify(nuova, null, 2));
    fs.renameSync(`${INFO}.part`, INFO);
    info = nuova;
    if (vecchia && vecchia.sha256 !== nuova.sha256) fs.rm(fileDi(vecchia), { force: true }, () => {});
}

class Interrotto extends Error {}

function eseguiInDisparte(workerData, ferma) {
    return new Promise((risolvi, rifiuta) => {
        const w = new Worker(new URL('./stradeLavoro.js', import.meta.url), { workerData, resourceLimits: { maxOldGenerationSizeMb: 1536 } });
        let motivo = new Error('Il lavoro sulle strade si è fermato.');
        const chiudi = (e) => { motivo = e; w.terminate(); };
        const tempo = setTimeout(() => chiudi(new Error('Il lavoro sulle strade è durato troppo.')), TEMPO_MASSIMO_MS);
        ferma(() => chiudi(new Interrotto('Scarico interrotto.')));
        w.on('message', (m) => {
            if (m.fatto) risolvi(m.fatto);
            else if (lavoro && 'avanzamento' in m) lavoro.avanzamento = m.avanzamento;
        });
        w.on('error', rifiuta);
        w.on('exit', () => { clearTimeout(tempo); rifiuta(motivo); });
    });
}

const nuovoParziale = () => {
    fs.mkdirSync(CARTELLA, { recursive: true });
    return path.join(CARTELLA, `${crypto.randomUUID()}.part`);
};

async function avvisaAmministratori(titolo, testo, chiave) {
    const { rows } = await pool.query(
        `SELECT DISTINCT u.id FROM users u JOIN utenti_ruoli ur ON ur.user_id = u.id
          WHERE COALESCE(u.is_active, true) AND u.eliminato_il IS NULL AND ur.ruolo = 'admin'`);
    await notifiche.notificaA(rows.map(r => r.id), { tipo: 'strade_problema', titolo, testo, chiave });
}

async function scarica(territorio) {
    const file = nuovoParziale();
    const impronta = improntaTerritorio(territorio);
    lavoro = { impronta, avanzamento: 0, ferma: () => {} };
    try {
        const prima = info?.impronta === impronta ? { km: info.km } : null;
        const fatto = await eseguiInDisparte(
            { lavoro: 'scarica', territorio, file, prima, indirizzo: INDIRIZZO, pausaMs: PAUSA_MS }, (f) => { lavoro.ferma = f; });
        pubblica(file, fatto, { impronta, origine: 'openstreetmap' });
        ultimoErrore = null;
        nonPrimaDi = 0;
        logger.info(`[Strade] Pubblicate ${fatto.strade} strade, ${fatto.km} km, ${Math.round(fatto.byte / 1024)} KB.`);
    } catch (e) {
        fs.rm(file, { force: true }, () => {});
        if (e instanceof Interrotto) return void setImmediate(prova);
        nonPrimaDi = Date.now() + RIPROVA_DOPO_MS;
        ultimoErrore = { messaggio: e.message, il: new Date().toISOString() };
        logger.warn(`[Strade] Scarico non riuscito, ${info ? 'restano quelle di prima' : 'non ce ne sono ancora'}: ${e.message}`);
        await avvisaAmministratori('Strade per i percorsi non aggiornate', `${e.message} ${info ? 'I telefoni usano ancora quelle di prima.' : 'I percorsi non si possono ancora calcolare.'}`,
            `strade:${new Date().toISOString().slice(0, 7)}`).catch(err => logger.error('[Strade] Avviso non mandato:', err));
    } finally {
        lavoro = null;
    }
}

async function giro({ subito = false } = {}) {
    const { acceso, territorio } = await impostazioni();
    if (!acceso || !territorio) return lavoro?.ferma();
    const impronta = improntaTerritorio(territorio);
    if (lavoro) {
        if (activeEmergency || (lavoro.impronta && lavoro.impronta !== impronta)) lavoro.ferma();
        return;
    }
    const eta = info ? Date.now() - Date.parse(info.generata_il) : Infinity;
    if (info && eta > GIORNI_STRADE_VECCHIE * GIORNO_MS) {
        await avvisaAmministratori('Strade per i percorsi vecchie', `Le strade distribuite ai telefoni hanno più di ${GIORNI_STRADE_VECCHIE} giorni: dalla pagina Impostazioni si possono aggiornare.`,
            `strade-vecchie:${info.generata_il.slice(0, 10)}`);
    }
    if (activeEmergency) return;
    const cambiato = !info || info.impronta !== impronta;
    const scaduto = eta > GIORNI_TRA_SCARICHI * GIORNO_MS && oraDiNotte();
    if (subito || ((cambiato || scaduto) && Date.now() >= nonPrimaDi)) scarica(territorio);
}

const prova = () => giro().catch(e => logger.error('[Strade] Controllo non riuscito:', e));

export function avviaStrade() {
    leggiInfo();
    fs.promises.readdir(CARTELLA).then(nomi => nomi.filter(n => n.endsWith('.part'))
        .forEach(n => fs.rm(path.join(CARTELLA, n), { force: true }, () => {}))).catch(() => {});
    setInterval(prova, parseInt(process.env.ORION_STRADE_CONTROLLO_MS, 10) || 60000).unref();
}

async function stato(req) {
    const { acceso, centro, salvato, territorio } = await impostazioni();
    const pubblico = {
        attivo: acceso, presente: !!info,
        ...(info ? {
            sha256: info.sha256, byte: info.byte, generata_il: info.generata_il, strade: info.strade, km: info.km,
            territorio: info.territorio, url: '/api/mappa/strade/file'
        } : {})
    };
    if (!haPermesso(req, 'emergenze.piano')) return pubblico;
    const area = territorio ? areaTerritorio(territorio) : null;
    return {
        ...pubblico, origine: info?.origine ?? null, centro, scelto: salvato,
        area_km2: area && Math.round(area), byte_stimati: area && Math.round(area * KB_PER_KM2 * 1024),
        da_aggiornare: !!territorio && info?.impronta !== improntaTerritorio(territorio),
        in_corso: lavoro ? { avanzamento: lavoro.avanzamento } : null, errore: ultimoErrore,
        emergenza_aperta: !!activeEmergency,
        limiti: { raggio_minimo_km: RAGGIO_MINIMO_KM, raggio_massimo_km: RAGGIO_MASSIMO_KM, area_massima_km2: Math.round(AREA_MASSIMA_KM2), vertici: VERTICI_MASSIMI, kb_per_km2: KB_PER_KM2 }
    };
}

function riceviFile(req, destinazione) {
    return new Promise((risolvi, rifiuta) => {
        const uscita = fs.createWriteStream(destinazione, { flags: 'wx' });
        let letti = 0;
        // Si rifiuta a file chiuso: cancellato prima, ricomparirebbe.
        const fallisci = (e) => { uscita.once('close', () => rifiuta(e)); uscita.destroy(); };
        req.on('data', (d) => {
            letti += d.length;
            if (letti > BYTE_MASSIMI) {
                req.removeAllListeners('data');
                req.resume();
                return fallisci(Object.assign(new Error(`File troppo grande: al massimo ${BYTE_MASSIMI / 1048576} MB.`), { stato: 413 }));
            }
            if (!uscita.write(d)) { req.pause(); uscita.once('drain', () => req.resume()); }
        });
        req.on('end', () => uscita.end());
        req.on('aborted', () => fallisci(new Error('Caricamento interrotto.')));
        uscita.on('error', fallisci);
        uscita.on('finish', () => risolvi(letti));
    });
}

export function registraRotteStrade(app) {
    const conErrori = (f) => async (req, res) => {
        try {
            await f(req, res);
        } catch (e) {
            logger.error(`Errore ${req.method} ${req.path}:`, e);
            if (!res.headersSent) res.status(500).json({ message: 'Errore con le strade del territorio.' });
        }
    };

    app.get('/api/mappa/strade', conErrori(async (req, res) => { res.json(await stato(req)); }));

    app.get('/api/mappa/strade/file', (req, res) => {
        if (!info) return res.status(404).json({ message: 'Le strade del territorio non ci sono ancora.' });
        // L'impronta come ETag: chi riprende uno scarico a metà non incolla due versioni diverse.
        res.set({ ETag: `"${info.sha256}"`, 'Cache-Control': 'private, no-cache', 'Content-Type': 'application/octet-stream' });
        res.sendFile(fileDi(info), { lastModified: false }, (e) => { if (e && !res.headersSent) res.status(404).end(); });
    });

    app.put('/api/mappa/strade/territorio', richiedePermesso('emergenze.piano'), conErrori(async (req, res) => {
        const { valore, errore } = territorioValido(req.body);
        if (errore) return res.status(400).json({ message: errore });
        await pool.query(
            `INSERT INTO branding_settings (setting_key, setting_value, updated_at) VALUES ('percorsi_territorio', $1, NOW())
             ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = NOW()`, [JSON.stringify(valore)]);
        registraAudit(req, 'mappa.territorio_strade', { tipo: 'strade', dettagli: valore.tipo === 'cerchio' ? valore : { tipo: 'poligono', vertici: valore.geometria.coordinates[0].length - 1 } });
        nonPrimaDi = 0;
        await giro();
        res.json(await stato(req));
    }));

    app.post('/api/mappa/strade/aggiorna', richiedePermesso('emergenze.piano'), conErrori(async (req, res) => {
        const { acceso, territorio } = await impostazioni();
        if (!acceso) return res.status(409).json({ message: 'I Percorsi sicuri sono spenti.' });
        if (!territorio) return res.status(409).json({ message: 'Prima scegli il centro della mappa, oppure disegna il territorio.' });
        if (activeEmergency) return res.status(409).json({ message: "Con un'emergenza aperta le strade non si aggiornano: riprova quando è chiusa." });
        if (!lavoro) registraAudit(req, 'mappa.strade_aggiorna', { tipo: 'strade' });
        await giro({ subito: true });
        res.json(await stato(req));
    }));

    app.post('/api/mappa/strade/file', richiedePermesso('emergenze.piano'), conErrori(async (req, res) => {
        if (lavoro) return res.status(409).json({ message: 'È già in corso un aggiornamento delle strade: riprova quando è finito.' });
        const { territorio } = await impostazioni();
        lavoro = { impronta: null, avanzamento: 0, ferma: () => {} };
        const file = nuovoParziale();
        try {
            await riceviFile(req, file);
            const fatto = await eseguiInDisparte({ lavoro: 'controlla', file }, () => {});
            pubblica(file, fatto, { impronta: territorio && improntaTerritorio(territorio), origine: 'caricato' });
            ultimoErrore = null;
            registraAudit(req, 'mappa.strade_caricate', { tipo: 'strade', dettagli: { strade: fatto.strade, km: fatto.km, byte: fatto.byte } });
        } catch (e) {
            fs.rm(file, { force: true }, () => {});
            if (e.code) throw e;
            return res.status(e.stato || 400).json({ message: e.message });
        } finally {
            lavoro = null;
        }
        res.json(await stato(req));
    }));
}
