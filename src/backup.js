import './config.js';
import fs from 'fs';
import logger from './logger.js';
import path from 'path';
import zlib from 'zlib';
import { dbDatabase, dbHost, dbPort, dbUser } from './db.js';
import { spawn } from 'child_process';
import { pipeline } from 'stream/promises';
import { cifraturaPronta, flussoCifrato, quandoLaChiaveEPronta } from './cifratura.js';
import { CARTELLA_BACKUP_APP, RADICE_DATI } from './percorsi.js';
import { leggiNomeBackup, nomeBackup } from './nomiBackup.js';

export { CARTELLA_BACKUP_APP };
export const CARTELLA_BACKUP_CRON = process.env.ORION_BACKUP_NOTTE_DIR || path.join(RADICE_DATI, 'backup', 'notte');
const GIORNI_BACKUP = parseInt(process.env.ORION_BACKUP_RETENTION_DAYS, 10) || 30;
const ORE_MAX_SENZA_BACKUP = 20;
export const CARTELLA_BACKUP_FILE = process.env.ORION_BACKUP_FILE_DIR || path.join(RADICE_DATI, 'backup', 'file');

// server.js chiude le API finché questo è impostato.
export let manutenzioneInCorso = null;
export function impostaManutenzione(stato) {
    manutenzioneInCorso = stato;
    if (stato) logger.warn(`[Manutenzione] Modalità manutenzione ATTIVA: ${stato.motivo}.`);
    else logger.info('[Manutenzione] Modalità manutenzione disattivata.');
}
let inCoda = Promise.resolve();
let backupDisabilitato = false; // impostato se la cartella non è scrivibile

// La chiave manca solo quando i dati sono già cifrati: un dump in chiaro li scoprirebbe tutti. Si aspetta
// la chiave senza avvisare nessuno; se non torna, l'avviso dei backup fermi arriva da sé dopo 48 ore.
const rimandati = new Map(); // motivo -> chi aspetta il percorso
function rimandaAllaChiave(motivo, poi) {
    if (!rimandati.has(motivo)) {
        rimandati.set(motivo, []);
        logger.warn(`[Backup] Backup "${motivo}" rimandato: la chiave dei dati non è disponibile e in chiaro non si scrive. Parte quando la chiave torna.`);
        quandoLaChiaveEPronta(async () => {
            const inAttesa = rimandati.get(motivo);
            rimandati.delete(motivo);
            const percorso = await eseguiBackupDatabase(motivo);
            if (percorso) for (const f of inAttesa) await Promise.resolve().then(() => f(percorso)).catch(e => logger.error(`[Backup] Dopo il backup "${motivo}":`, e));
        });
    }
    if (poi) rimandati.get(motivo).push(poi);
}

// Uno alla volta, senza scartare: quello di chiusura contiene cose che il backup già partito non ha.
export function eseguiBackupDatabase(motivo, opzioni = {}) {
    const esito = inCoda.then(() => faiBackup(motivo, opzioni));
    inCoda = esito.catch(() => {});
    return esito;
}

async function faiBackup(motivo, { poi } = {}) {
    if (backupDisabilitato) return null;
    if (!cifraturaPronta()) {
        rimandaAllaChiave(motivo, poi);
        return null;
    }
    const inizio = Date.now();
    let temporaneo = null;

    try {
        await fs.promises.mkdir(CARTELLA_BACKUP_APP, { recursive: true });

        const percorsoFile = path.join(CARTELLA_BACKUP_APP, nomeBackup(motivo));
        // Col nome vero solo a lavoro finito: la copia su Drive e gli elenchi non vedono mai un file a metà.
        temporaneo = `${percorsoFile}.tmp`;

        // La password nell'ambiente, non negli argomenti: 'ps' li mostra a tutti.
        const processoDump = spawn('pg_dump', [
            '-h', dbHost, '-p', String(dbPort), '-U', dbUser, '-d', dbDatabase, '--no-password'
        ], { env: { ...process.env, PGPASSWORD: process.env.DB_PASSWORD || '' } });

        let erroriDump = '';
        processoDump.stderr.on('data', pezzo => { erroriDump += pezzo.toString(); });

        const uscitaDump = new Promise((risolvi, rifiuta) => {
            processoDump.on('error', rifiuta);
            processoDump.on('close', codice => codice === 0
                ? risolvi()
                : rifiuta(new Error(`pg_dump terminato con codice ${codice}: ${erroriDump.trim().slice(0, 300)}`)));
        });

        await Promise.all([
            pipeline(processoDump.stdout, zlib.createGzip(), flussoCifrato(), fs.createWriteStream(temporaneo)),
            uscitaDump
        ]);

        // Un dump troncato è peggio di nessun dump.
        const info = await fs.promises.stat(temporaneo);
        if (info.size < 1000) throw new Error(`il file prodotto è troppo piccolo (${info.size} byte)`);
        await fs.promises.rename(temporaneo, percorsoFile);
        temporaneo = null;

        const secondi = ((Date.now() - inizio) / 1000).toFixed(1);
        logger.info(`[Backup] Backup del database completato (${motivo}) in ${secondi}s: ${percorsoFile} (${Math.round(info.size / 1024)} KB)`);

        await rimuoviBackupScaduti();
        return percorsoFile;

    } catch (errore) {
        if (errore.code === 'EACCES' || errore.code === 'EPERM') {
            backupDisabilitato = true;
            logger.error(`[Backup] Cartella ${CARTELLA_BACKUP_APP} non scrivibile dall'utente dell'applicazione: i backup automatici sono disattivati. Nell'istanza è backup/auto: va data all'utente dell'istanza.`);
        } else if (errore.code === 'ENOENT' && errore.syscall === 'spawn pg_dump') {
            backupDisabilitato = true;
            logger.error('[Backup] Comando pg_dump non disponibile sul server: i backup automatici sono disattivati. Installa il pacchetto postgresql-client.');
        } else {
            logger.error(`[Backup] Backup del database non riuscito (${motivo}):`, { error: errore.message });
        }
        return null;
    } finally {
        if (temporaneo) await fs.promises.unlink(temporaneo).catch(() => {});
    }
}

async function rimuoviBackupScaduti() {
    try {
        const limite = Date.now() - GIORNI_BACKUP * 24 * 3600 * 1000;
        const elenco = await fs.promises.readdir(CARTELLA_BACKUP_APP);
        for (const nome of elenco) {
            // Un .tmp vecchio è di un backup interrotto (riavvio, memoria finita): non diventerà mai un backup.
            const interrotto = nome.endsWith('.sql.gz.tmp');
            if (!interrotto && !leggiNomeBackup(nome)) continue;
            const percorso = path.join(CARTELLA_BACKUP_APP, nome);
            const info = await fs.promises.stat(percorso);
            if (info.mtimeMs < (interrotto ? Date.now() - 24 * 3600 * 1000 : limite)) {
                await fs.promises.unlink(percorso);
                logger.debug(`[Backup] Rimosso backup scaduto: ${nome}`);
            }
        }
    } catch (errore) {
        logger.error('[Backup] Pulizia dei backup scaduti non riuscita:', { error: errore.message });
    }
}

async function dataUltimoBackup() {
    let piuRecente = 0;
    for (const cartella of [CARTELLA_BACKUP_APP, CARTELLA_BACKUP_CRON]) {
        try {
            for (const nome of await fs.promises.readdir(cartella)) {
                if (!nome.endsWith('.sql.gz')) continue;
                const info = await fs.promises.stat(path.join(cartella, nome));
                if (info.mtimeMs > piuRecente) piuRecente = info.mtimeMs;
            }
        } catch { /* cartella assente o non leggibile: equivale a nessun backup */ }
    }
    return piuRecente;
}

export async function backupDiRecupero() {
    if (backupDisabilitato) return;
    const ultimo = await dataUltimoBackup();
    const oreTrascorse = ultimo === 0 ? Infinity : (Date.now() - ultimo) / 3600000;
    if (oreTrascorse >= ORE_MAX_SENZA_BACKUP) {
        const descrizione = ultimo === 0 ? 'nessun backup presente' : `ultimo backup ${Math.round(oreTrascorse)} ore fa`;
        logger.info(`[Backup] Avvio backup di recupero (${descrizione}).`);
        await eseguiBackupDatabase('recupero');
    }
}
