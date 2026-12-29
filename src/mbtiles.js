import fs from 'fs';
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import { fileURLToPath } from 'url';

export const FORMATI = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };

let sqlite = null;
export async function moduloSqlite() {
    if (sqlite) return sqlite;
    try {
        sqlite = await import('node:sqlite');
    } catch {
        sqlite = false;
    }
    return sqlite;
}

// Solo raster: i tasselli vettoriali servirebbero un motore di stile.
export async function leggiMbtiles(file) {
    const modulo = await moduloSqlite();
    if (!modulo) throw new Error('Questo server non sa leggere i file MBTiles: serve Node.js 22.13 o più recente.');
    const testa = Buffer.alloc(16);
    const fd = fs.openSync(file, 'r');
    try { fs.readSync(fd, testa, 0, 16, 0); } finally { fs.closeSync(fd); }
    if (testa.toString('latin1') !== 'SQLite format 3\u0000') {
        throw new Error('Il file non è un MBTiles leggibile (non è un database SQLite).');
    }
    let db;
    try {
        db = new modulo.DatabaseSync(file, { readOnly: true });
    } catch {
        throw new Error('Il file non è un MBTiles leggibile (non è un database SQLite).');
    }
    try {
        const tabelle = db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table','view')").all().map(r => r.name);
        if (!tabelle.includes('tiles') || !tabelle.includes('metadata')) {
            throw new Error('Il file non è un MBTiles: mancano le tabelle "tiles" e "metadata".');
        }
        const meta = Object.fromEntries(db.prepare('SELECT name, value FROM metadata').all().map(r => [String(r.name).toLowerCase(), r.value]));
        let formato = String(meta.format || '').toLowerCase();
        const primo = db.prepare('SELECT tile_data FROM tiles LIMIT 1').get();
        if (!primo) throw new Error('Il file non contiene tasselli.');
        if (!formato) formato = formatoDai(primo.tile_data);
        if (formato === 'pbf' || formato === 'mvt') {
            throw new Error('Il file contiene tasselli vettoriali (pbf): servono tasselli raster, PNG, JPG o WEBP. In QGIS: "Genera tasselli raster XYZ (MBTiles)".');
        }
        if (!FORMATI[formato]) throw new Error(`Formato dei tasselli non gestito: "${formato || 'sconosciuto'}". Servono PNG, JPG o WEBP.`);
        const zoom = db.prepare('SELECT MIN(zoom_level) AS minimo, MAX(zoom_level) AS massimo, COUNT(*) AS quanti FROM tiles').get();
        let limiti = null;
        if (meta.bounds) {
            const b = String(meta.bounds).split(',').map(Number);
            if (b.length === 4 && b.every(Number.isFinite)) limiti = b; // ovest, sud, est, nord
        }
        return {
            nome: meta.name || null,
            descrizione: meta.description || null,
            attribuzione: meta.attribution || null,
            formato,
            zoom_minimo: Number(zoom.minimo),
            zoom_massimo: Number(zoom.massimo),
            tasselli: Number(zoom.quanti),
            limiti
        };
    } finally {
        db.close();
    }
}

function formatoDai(byte) {
    if (!byte || byte.length < 4) return '';
    if (byte[0] === 0x89 && byte[1] === 0x50) return 'png';
    if (byte[0] === 0xff && byte[1] === 0xd8) return 'jpg';
    if (byte[0] === 0x52 && byte[1] === 0x49 && byte[8] === 0x57) return 'webp';
    if (byte[0] === 0x1f && byte[1] === 0x8b) return 'pbf';
    return '';
}

// node:sqlite è sincrono e contare i tasselli di un file da qualche GB dura minuti: nel processo principale
// fermerebbe la sala intera.
export function leggiMbtilesInDisparte(file) {
    return new Promise((risolvi, rifiuta) => {
        const lettore = new Worker(fileURLToPath(import.meta.url), { workerData: { mbtiles: file } });
        lettore.once('message', ({ letto, errore }) => (errore ? rifiuta(new Error(errore)) : risolvi(letto)));
        lettore.once('error', rifiuta);
        lettore.once('exit', () => rifiuta(new Error('Il file non si è potuto leggere.')));
    });
}

if (!isMainThread && workerData?.mbtiles) {
    leggiMbtiles(workerData.mbtiles)
        .then(letto => parentPort.postMessage({ letto }), e => parentPort.postMessage({ errore: e.message }));
}
