// Cifratura di file caricati, backup e segreti nel database: vedi "La cifratura" nel
// manuale tecnico. La chiave sta in chiave-dati.key, mai nel database né nei backup.

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import logger from './logger.js';
import bcrypt from 'bcrypt';
import { pool } from './db.js';
import { pipeline } from 'stream/promises';
import { CARTELLA_BACKUP_APP, RADICE_DATI } from './percorsi.js';
import { leggiNomeBackup } from './nomiBackup.js';
import {
    MAGIA, apriFileCon, cifraCon, decifraCon, eCifrato, flussoCifratoCon,
    leggiChiaveDiRecupero, leggiFileChiaveDa, scriviChiaveDiRecupero
} from './formatoCifrato.js';

export { eCifrato };

export const FILE_CHIAVE = process.env.ORION_CHIAVE_FILE || path.join(RADICE_DATI, 'chiave-dati.key');

const PREFISSO_TESTO = 'enc1:';

// I loghi restano in chiaro: sono pubblici.
export const CARTELLE_PROTETTE = [
    path.join(RADICE_DATI, 'protected_uploads', 'certificates'),
    path.join(RADICE_DATI, 'protected_uploads', 'documents'),
    path.join(RADICE_DATI, 'protected_uploads', 'images'),
    path.join(RADICE_DATI, 'protected_uploads', 'magazzino'),
    path.join(RADICE_DATI, 'protected_uploads', 'documenti-gruppo'),
    path.join(RADICE_DATI, 'protected_uploads', 'emergency_logs'),
    path.join(RADICE_DATI, 'protected_uploads', 'voce'),
    path.join(RADICE_DATI, 'uploads', 'photos')
];

let chiave = null;
// pronta | mancante (dati cifrati ma nessuna chiave) | diversa (la chiave sul disco non è quella dei dati)
let stato = 'mancante';

const impronta = (k) => crypto.createHash('sha256').update(k).digest('hex').slice(0, 32);

async function leggiImpostazione(nome) {
    const r = await pool.query('SELECT setting_value FROM branding_settings WHERE setting_key = $1', [nome]);
    return r.rows[0]?.setting_value ?? null;
}
async function scriviImpostazione(nome, valore) {
    await pool.query(
        `INSERT INTO branding_settings (setting_key, setting_value) VALUES ($1, $2)
         ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value`, [nome, valore]);
}

const leggiFileChiave = () => leggiFileChiaveDa(FILE_CHIAVE);

function scriviFileChiave(k) {
    const temporaneo = `${FILE_CHIAVE}.${process.pid}.tmp`;
    fs.writeFileSync(temporaneo, k.toString('base64') + '\n', { mode: 0o600 });
    fs.renameSync(temporaneo, FILE_CHIAVE);
}

export async function preparaCifratura() {
    const registrata = await leggiImpostazione('cifratura_impronta');
    const suDisco = leggiFileChiave();
    if (suDisco) {
        if (!registrata) {
            await scriviImpostazione('cifratura_impronta', impronta(suDisco));
            chiave = suDisco; stato = 'pronta';
        } else if (registrata === impronta(suDisco)) {
            chiave = suDisco; stato = 'pronta';
        } else {
            chiave = null; stato = 'diversa';
            logger.error(`[Cifratura] La chiave in ${FILE_CHIAVE} non è quella con cui sono cifrati i dati (per esempio dopo un ripristino da un'altra installazione): inserisci la chiave di recupero dalla pagina Sistema.`);
        }
    } else if (registrata) {
        chiave = null; stato = 'mancante';
        logger.error(`[Cifratura] Manca la chiave dei dati (${FILE_CHIAVE}): i file e i backup cifrati non si leggono finché un amministratore non inserisce la chiave di recupero dalla pagina Sistema.`);
    } else {
        const nuova = crypto.randomBytes(32);
        scriviFileChiave(nuova);
        await scriviImpostazione('cifratura_impronta', impronta(nuova));
        await scriviImpostazione('cifratura_recupero_salvata', 'false');
        chiave = nuova; stato = 'pronta';
        logger.warn(`[Cifratura] Creata la chiave dei dati in ${FILE_CHIAVE}. L'amministratore deve scaricare la chiave di recupero dalla pagina Sistema.`);
    }
    if (stato === 'pronta') await cifraSegretiInChiaro().catch(e => logger.error('[Cifratura] Segreti non cifrati:', e));
    return stato;
}

// Per gli script davanti a un database ancora vuoto: se la chiave è sbagliata lo dice il tag GCM.
export function usaChiaveDelFile() {
    const k = leggiFileChiave();
    if (k) { chiave = k; stato = 'pronta'; }
    return !!k;
}

export const cifraturaPronta = () => stato === 'pronta';

const inAttesaDellaChiave = [];
export function quandoLaChiaveEPronta(lavoro) {
    if (stato === 'pronta') return Promise.resolve().then(lavoro);
    inAttesaDellaChiave.push(lavoro);
}
// Uno alla volta: sono backup, e due insieme si scarterebbero a vicenda.
async function eseguiLavoriInAttesa() {
    for (const lavoro of inAttesaDellaChiave.splice(0)) {
        await Promise.resolve().then(lavoro).catch(e => logger.error('[Cifratura] Lavoro in attesa della chiave non riuscito:', e));
    }
}
export const statoCifratura = () => stato;

export class ChiaveNonDisponibile extends Error {
    constructor() {
        super("La chiave di cifratura dei dati non è disponibile: un amministratore deve inserire la chiave di recupero dalla pagina Sistema.");
        this.statusCode = 503;
    }
}

export function chiaveDiRecupero() {
    if (!chiave) throw new ChiaveNonDisponibile();
    return scriviChiaveDiRecupero(chiave);
}

export async function inserisciChiaveDiRecupero(testo) {
    const k = leggiChiaveDiRecupero(testo);
    if (!k) return { ok: false, message: 'La chiave di recupero ha 52 caratteri (lettere e cifre, a gruppi di quattro): controlla di averla copiata tutta.' };
    const registrata = await leggiImpostazione('cifratura_impronta');
    if (registrata && registrata !== impronta(k)) {
        return { ok: false, message: 'Questa chiave non è quella con cui sono cifrati i dati di questa installazione.' };
    }
    scriviFileChiave(k);
    if (!registrata) await scriviImpostazione('cifratura_impronta', impronta(k));
    await scriviImpostazione('cifratura_recupero_salvata', 'true');
    chiave = k; stato = 'pronta';
    logger.warn('[Cifratura] Chiave dei dati rimessa dalla chiave di recupero.');
    await cifraSegretiInChiaro().catch(e => logger.error('[Cifratura] Segreti non cifrati:', e));
    eseguiLavoriInAttesa();
    return { ok: true, message: 'Chiave rimessa: file e backup cifrati si leggono di nuovo.' };
}

export async function segnaRecuperoSalvato() {
    await scriviImpostazione('cifratura_recupero_salvata', 'true');
}
export async function recuperoSalvato() {
    return (await leggiImpostazione('cifratura_recupero_salvata')) !== 'false';
}

export function cifra(buf) {
    if (!chiave) throw new ChiaveNonDisponibile();
    return cifraCon(chiave, buf);
}

export function decifra(buf) {
    if (!eCifrato(buf)) return buf;
    if (!chiave) throw new ChiaveNonDisponibile();
    return decifraCon(chiave, buf);
}

export function cifraTesto(testo) {
    if (testo == null || testo === '' || String(testo).startsWith(PREFISSO_TESTO) || !chiave) return testo;
    return PREFISSO_TESTO + cifra(Buffer.from(String(testo), 'utf8')).toString('base64');
}
export function decifraTesto(testo) {
    if (typeof testo !== 'string' || !testo.startsWith(PREFISSO_TESTO)) return testo;
    return decifra(Buffer.from(testo.slice(PREFISSO_TESTO.length), 'base64')).toString('utf8');
}

async function cifraSegretiInChiaro() {
    const r = await pool.query("SELECT setting_value FROM branding_settings WHERE setting_key = 'smtp_pass'");
    const v = r.rows[0]?.setting_value;
    if (v && !v.startsWith(PREFISSO_TESTO)) {
        await scriviImpostazione('smtp_pass', cifraTesto(v));
        logger.info('[Cifratura] Password della posta cifrata nel database.');
    }
    const f = await pool.query("SELECT setting_value FROM branding_settings WHERE setting_key = 'firebase_account'");
    const fv = f.rows[0]?.setting_value;
    if (fv && !fv.startsWith(PREFISSO_TESTO)) {
        await scriviImpostazione('firebase_account', cifraTesto(fv));
        logger.info('[Cifratura] Chiave di Firebase cifrata nel database.');
    }
    const m = await pool.query("SELECT id, mfa_segreto FROM users WHERE mfa_segreto IS NOT NULL AND mfa_segreto NOT LIKE 'enc1:%'");
    for (const u of m.rows) {
        await pool.query('UPDATE users SET mfa_segreto = $2 WHERE id = $1 AND mfa_segreto = $3', [u.id, cifraTesto(u.mfa_segreto), u.mfa_segreto]);
    }
    if (m.rowCount) logger.info(`[Cifratura] Cifrati ${m.rowCount} segreti della verifica in due passaggi.`);
    const esiti = await pool.query("SELECT id, status FROM user_medical_records WHERE status NOT LIKE 'enc1:%'");
    for (const r of esiti.rows) {
        await pool.query('UPDATE user_medical_records SET status = $2 WHERE id = $1 AND status = $3', [r.id, cifraTesto(r.status), r.status]);
    }
    if (esiti.rowCount) logger.info(`[Cifratura] Cifrati ${esiti.rowCount} esiti di visite mediche.`);
}

// Scrive accanto e poi rinomina: un'interruzione non lascia mezzo file.
export async function cifraFile(percorso) {
    if (!chiave) return false;
    const dati = await fs.promises.readFile(percorso);
    if (eCifrato(dati)) return false;
    const info = await fs.promises.stat(percorso);
    const temporaneo = `${percorso}.cifra-${process.pid}.tmp`;
    await fs.promises.writeFile(temporaneo, cifra(dati), { mode: info.mode & 0o777 });
    await fs.promises.rename(temporaneo, percorso);
    return true;
}

// I backup arrivano a centinaia di MB: si cifrano a flusso, e tengono la loro data, che decide ordine e scadenza.
export async function cifraBackup(percorso) {
    if (!chiave) return false;
    const info = await fs.promises.stat(percorso);
    if (info.size < 1000 || await fileCifrato(percorso)) return false;
    const temporaneo = `${percorso}.cifra-${process.pid}.tmp`;
    try {
        await pipeline(fs.createReadStream(percorso), flussoCifratoCon(chiave), fs.createWriteStream(temporaneo, { mode: info.mode & 0o777 }));
        await fs.promises.utimes(temporaneo, info.atime, info.mtime);
        await fs.promises.rename(temporaneo, percorso);
    } catch (e) {
        await fs.promises.unlink(temporaneo).catch(() => {});
        throw e;
    }
    return true;
}

async function backupInChiaro() {
    let nomi;
    try { nomi = await fs.promises.readdir(CARTELLA_BACKUP_APP); } catch { return []; }
    const trovati = [];
    for (const nome of nomi.filter(n => leggiNomeBackup(n))) {
        const p = path.join(CARTELLA_BACKUP_APP, nome);
        const info = await fs.promises.stat(p).catch(() => null);
        if (info?.isFile() && info.size >= 1000 && !(await fileCifrato(p).catch(() => true))) trovati.push({ percorso: p, mtimeMs: info.mtimeMs });
    }
    return trovati;
}

// Un errore non fa fallire il caricamento: il file resta in chiaro e lo prende il giro orario.
export async function proteggiCaricati(...file) {
    for (const f of file.flat().filter(Boolean)) {
        try {
            await cifraFile(f.path || f);
        } catch (e) {
            logger.error(`[Cifratura] File non cifrato al caricamento (${f.path || f}):`, e);
        }
    }
}

export async function leggiFile(percorso) {
    return decifra(await fs.promises.readFile(percorso));
}

// Un file caricato non deve poter essere servito come pagina o script: con un elenco di
// estensioni vietate ne restava sempre fuori qualcuna (.ecma, .xht, .svgz), qui si elencano le ammesse.
const TIPI_IN_LINEA = {
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp',
    '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8', '.ogg': 'audio/ogg'
};
// L'app Android sceglie con il tipo l'applicazione che apre il documento: questi escono col loro tipo, ma da scaricare.
const TIPI_DA_SCARICARE = {
    '.doc': 'application/msword', '.xls': 'application/vnd.ms-excel', '.ppt': 'application/vnd.ms-powerpoint',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    '.odt': 'application/vnd.oasis.opendocument.text', '.ods': 'application/vnd.oasis.opendocument.spreadsheet',
    '.odp': 'application/vnd.oasis.opendocument.presentation', '.csv': 'text/csv; charset=utf-8'
};

// Il tag GCM si controlla prima di mandare un solo byte: un file alterato non arriva a metà.
export async function inviaFile(res, percorso, { headers = {} } = {}) {
    let dati;
    try {
        dati = await leggiFile(percorso);
    } catch (e) {
        if (e.code === 'ENOENT') return res.status(404).json({ message: 'File non trovato.' });
        if (e instanceof ChiaveNonDisponibile) return res.status(503).json({ message: e.message });
        return res.status(500).json({ message: 'Il file non si legge: è danneggiato o cifrato con un\'altra chiave.' });
    }
    Object.entries(headers).forEach(([k, v]) => res.set(k, v));
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
    const estensione = path.extname(percorso).toLowerCase();
    if (Object.hasOwn(TIPI_IN_LINEA, estensione)) {
        res.set('Content-Type', TIPI_IN_LINEA[estensione]);
    } else {
        res.set('Content-Type', TIPI_DA_SCARICARE[estensione] || 'application/octet-stream');
        // Chi chiama a volte ha già messo il nome originale: si tiene, cambia solo inline in attachment.
        const disposizione = res.get('Content-Disposition');
        res.set('Content-Disposition', disposizione ? disposizione.replace(/^\s*inline\b/i, 'attachment') : 'attachment');
    }
    res.send(dati);
}

export async function cifraFileInChiaro({ etaMinimaMs = 2 * 60 * 1000 } = {}) {
    if (!chiave) return 0;
    let cifrati = 0;
    const adesso = Date.now();
    const visita = async (cartella) => {
        let voci;
        try { voci = await fs.promises.readdir(cartella, { withFileTypes: true }); } catch { return; }
        for (const v of voci) {
            const p = path.join(cartella, v.name);
            if (v.isDirectory()) { await visita(p); continue; }
            if (!v.isFile() || v.name.endsWith('.tmp')) continue;
            try {
                const info = await fs.promises.stat(p);
                if (adesso - info.mtimeMs < etaMinimaMs) continue;
                const fd = await fs.promises.open(p, 'r');
                const testa = Buffer.alloc(MAGIA.length);
                await fd.read(testa, 0, MAGIA.length, 0);
                await fd.close();
                if (testa.equals(MAGIA)) continue;
                if (await cifraFile(p)) cifrati++;
            } catch (e) {
                logger.error(`[Cifratura] ${p} non cifrato:`, e);
            }
        }
    };
    for (const c of CARTELLE_PROTETTE) await visita(c);
    for (const b of await backupInChiaro()) {
        if (adesso - b.mtimeMs < etaMinimaMs) continue;
        try {
            if (await cifraBackup(b.percorso)) cifrati++;
        } catch (e) {
            logger.error(`[Cifratura] Backup ${path.basename(b.percorso)} non cifrato:`, e);
        }
    }
    if (cifrati) logger.info(`[Cifratura] Cifrati ${cifrati} file rimasti in chiaro.`);
    return cifrati;
}

export function flussoCifrato() {
    if (!chiave) throw new ChiaveNonDisponibile();
    return flussoCifratoCon(chiave);
}

export async function apriFile(percorso) {
    if (!chiave && await fileCifrato(percorso)) throw new ChiaveNonDisponibile();
    return apriFileCon(chiave, percorso);
}

export async function fileCifrato(percorso) {
    const fd = await fs.promises.open(percorso, 'r');
    try {
        const testa = Buffer.alloc(MAGIA.length);
        await fd.read(testa, 0, MAGIA.length, 0);
        return testa.equals(MAGIA);
    } finally {
        await fd.close();
    }
}

export function registraRotteCifratura(app, { soloAdmin, registraAudit }) {
    async function passwordGiusta(req) {
        const r = await pool.query('SELECT password FROM users WHERE id = $1', [req.user.id]);
        return !!r.rows[0] && typeof req.body?.password === 'string' && await bcrypt.compare(req.body.password, r.rows[0].password);
    }

    app.get('/api/sistema/cifratura', soloAdmin, async (req, res) => {
        try {
            let inChiaro = 0;
            const conta = async (cartella) => {
                let voci;
                try { voci = await fs.promises.readdir(cartella, { withFileTypes: true }); } catch { return; }
                for (const v of voci) {
                    const p = path.join(cartella, v.name);
                    if (v.isDirectory()) await conta(p);
                    else if (v.isFile() && !v.name.endsWith('.tmp') && !(await fileCifrato(p).catch(() => true))) inChiaro++;
                }
            };
            for (const c of CARTELLE_PROTETTE) await conta(c);
            inChiaro += (await backupInChiaro()).length;
            res.json({ stato, recupero_salvato: await recuperoSalvato(), file_in_chiaro: inChiaro, file_chiave: FILE_CHIAVE });
        } catch (e) {
            logger.error('Errore stato cifratura:', e);
            res.status(500).json({ message: 'Errore nel leggere lo stato della cifratura.' });
        }
    });

    app.post('/api/sistema/cifratura/recupero', soloAdmin, async (req, res) => {
        try {
            if (!(await passwordGiusta(req))) return res.status(403).json({ message: 'Password sbagliata.' });
            const testo = chiaveDiRecupero();
            registraAudit(req, 'cifratura.chiave_recupero_mostrata');
            res.json({ chiave: testo });
        } catch (e) {
            if (e instanceof ChiaveNonDisponibile) return res.status(503).json({ message: e.message });
            logger.error('Errore chiave di recupero:', e);
            res.status(500).json({ message: 'Errore interno.' });
        }
    });

    app.post('/api/sistema/cifratura/recupero-salvato', soloAdmin, async (req, res) => {
        await segnaRecuperoSalvato();
        registraAudit(req, 'cifratura.chiave_recupero_conservata');
        res.json({ message: 'Bene: ORION non lo chiederà più.' });
    });

    app.post('/api/sistema/cifratura/chiave', soloAdmin, async (req, res) => {
        try {
            if (!(await passwordGiusta(req))) return res.status(403).json({ message: 'Password sbagliata.' });
            const esito = await inserisciChiaveDiRecupero(req.body?.chiave);
            registraAudit(req, 'cifratura.chiave_inserita', { dettagli: { ok: esito.ok } });
            if (!esito.ok) return res.status(400).json({ message: esito.message });
            cifraFileInChiaro().catch(() => {});
            res.json(esito);
        } catch (e) {
            logger.error('Errore inserimento chiave:', e);
            res.status(500).json({ message: 'Errore interno.' });
        }
    });
}
