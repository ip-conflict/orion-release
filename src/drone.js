// Il drone in diretta: il pilota trasmette in RTMP a MediaMTX con una chiave dell'emergenza, la sala guarda
// in WebRTC passando da ORION, le registrazioni diventano file cifrati dell'emergenza. Vedi "Il drone" nel
// manuale tecnico.
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Readable, Transform } from 'stream';
import { pipeline } from 'stream/promises';
import express from 'express';
import logger from './logger.js';
import { registraAudit } from './audit.js';
import { puoVedereEmergenza, ruoliDi } from './autenticazione.js';
import { apriFile, cifraTesto, cifraturaPronta, decifraTesto, flussoCifrato } from './cifratura.js';
import { pool } from './db.js';
import { RADICE_DATI } from './percorsi.js';
import { haPermesso } from './permessi.js';
import { activeEmergency } from './statoEmergenza.js';
import { avvisaClienti } from './tempoReale.js';
import { debugModulo, maschera } from './registroMemoria.js';

const CARTELLA = path.join(RADICE_DATI, 'protected_uploads', 'drone');
const PERCORSO = /^drone\/([A-Za-z0-9_-]{24,64})$/;
// Lo stesso video ripubblicato da drone-converti.sh dentro il container di MediaMTX, leggibile da ogni browser.
const PERCORSO_SALA = /^sala\/([A-Za-z0-9_-]{24,64})$/;

const impostazione = () => ({
    segreto: process.env.ORION_DRONE_SEGRETO || '',
    api: (process.env.ORION_DRONE_API || 'http://drone:9997').replace(/\/$/, ''),
    webrtc: (process.env.ORION_DRONE_WEBRTC || 'http://drone:8889').replace(/\/$/, ''),
    hls: (process.env.ORION_DRONE_HLS || 'http://drone:8888').replace(/\/$/, ''),
    host: process.env.ORION_DRONE_HOST || process.env.DOMAIN_NAME || 'localhost',
    porta: parseInt(process.env.ORION_DRONE_RTMP_PORTA, 10) || 1935,
    portaWebrtc: parseInt(process.env.ORION_DRONE_WEBRTC_PORTA, 10) || 8189,
    // Senza porta riservata (istanze installate prima) SRT resta spento e il pannello non lo propone.
    portaSrt: parseInt(process.env.ORION_DRONE_SRT_PORTA, 10) || null,
    registrazioni: process.env.ORION_DRONE_REGISTRAZIONI || '/drone-registrazioni',
    riposoMs: parseInt(process.env.ORION_DRONE_RIPOSO_MS, 10) || 20000
});
export const droneConfigurato = () => impostazione().segreto.length >= 16;

export const DRONE_MAX_DIRETTE_LIMITE = 20;
const DRONE_MAX_DIRETTE_DI_SERIE = 3;
async function maxDirette() {
    const r = await pool.query("SELECT setting_value FROM branding_settings WHERE setting_key = 'drone_max_dirette'");
    return parseInt(r.rows[0]?.setting_value, 10) || DRONE_MAX_DIRETTE_DI_SERIE;
}
// Un volo registra da 2 a 6 GB l'ora sullo stesso disco del database: sotto il minimo si rinuncia alle riprese, non a ORION.
const SPAZIO_MINIMO = (Number(process.env.ORION_DRONE_SPAZIO_MINIMO_MB) || 1024) * 1048576;
const SPAZIO_DA_DIRE = Math.max(5 * 1073741824, SPAZIO_MINIMO * 2);
async function spazioLibero() {
    const liberi = await Promise.all([RADICE_DATI, impostazione().registrazioni].map(c => fs.promises.statfs(c).then(s => s.bavail * s.bsize).catch(() => Infinity)));
    return Math.min(...liberi);
}

// Il pilota respinto vede solo "connessione fallita": la sala deve sapere perché.
let ultimoRespinto = null;
// Una chiave che non vale non porta a nessun drone: si ricorda l'ultima, per dire alla sala che la rete funziona.
let ultimoSconosciuto = null;
const conversioni = new Map(); // impronta -> { modo: copia | conversione, da }

const CIFRE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
// Solo lettere e numeri: alcune app di trasmissione scartano gli indirizzi con - o _, e sul radiocomando si
// sbagliano. 32 cifre su 62 sono 190 bit; si scartano i byte da 248 in su perché ogni cifra sia ugualmente probabile.
function nuovaChiave(lunghezza = 32) {
    let chiave = '';
    while (chiave.length < lunghezza) {
        for (const b of crypto.randomBytes(lunghezza)) if (b < 248 && chiave.length < lunghezza) chiave += CIFRE[b % 62];
    }
    return chiave;
}

async function moduloAcceso() {
    if (!droneConfigurato()) return false;
    const r = await pool.query("SELECT setting_value FROM branding_settings WHERE setting_key = 'drone_enabled'");
    return r.rows[0]?.setting_value === 'true';
}

const impronta = (chiave) => crypto.createHash('sha256').update(chiave).digest('hex');
const uguali = (a, b) => {
    const x = Buffer.from(String(a)), y = Buffer.from(String(b));
    return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const basic = () => `Basic ${Buffer.from(`orion:${impostazione().segreto}`).toString('base64')}`;
const esterno = (req) => ruoliDi(req.user).includes('esterno');
const dallApp = (req) => req.get('x-orion-client') === 'app';

// La squadra del drone è quella del pilota, se c'è un pilota (e lo segue se cambia squadra), altrimenti quella scelta.
// Una chiave fissa sta in ogni emergenza finché vale, e dopo che è stata tolta solo in quelle dove ha registrato.
const CHIAVI_EMERGENZA = `
    SELECT k.id, k.nome, k.creata_il, k.revocata_il, k.ultima_diretta_il, k.impronta, k.emergency_id IS NULL AS fissa,
           k.ultimo_tentativo_il, k.ultimo_tentativo_esito, k.ultimo_tentativo_ip,
           (SELECT count(*)::int FROM registrazioni_drone r WHERE r.chiave_id = k.id AND r.emergency_id = $1) AS registrazioni,
           p.id AS pilota_id, p.username AS pilota_username, NULLIF(trim(concat_ws(' ', p.nome, p.cognome)), '') AS pilota_nome,
           s.id AS squadra_id, s.nome_radio AS squadra_nome_radio, s.nome AS squadra_nome
      FROM chiavi_drone k
      LEFT JOIN users p ON p.id = k.pilota_id
      LEFT JOIN squadra_membri pm ON pm.username = p.username
      LEFT JOIN squadre s ON s.id = CASE WHEN k.pilota_id IS NOT NULL THEN pm.squadra_id ELSE k.squadra_id END
     WHERE (k.emergency_id = $1 OR (k.emergency_id IS NULL AND (k.revocata_il IS NULL
            OR EXISTS (SELECT 1 FROM registrazioni_drone r WHERE r.chiave_id = k.id AND r.emergency_id = $1))))`;
const conSquadraEPilota = ({ pilota_id, pilota_username, pilota_nome, squadra_id, squadra_nome_radio, squadra_nome,
    ultimo_tentativo_il, ultimo_tentativo_esito, ultimo_tentativo_ip, ...k }) => ({
    ...k,
    tentativo: ultimo_tentativo_il ? { il: ultimo_tentativo_il, esito: ultimo_tentativo_esito, ip: ultimo_tentativo_ip } : null,
    pilota: pilota_id ? { id: pilota_id, username: pilota_username, nome: pilota_nome } : null,
    squadra: squadra_id ? { id: squadra_id, nome_radio: squadra_nome_radio, nome: squadra_nome } : null
});

// Dall'app la sala (chi apre le emergenze, la squadra Sala operativa) e i caposquadra vedono ogni drone; gli altri solo quello della
// loro squadra. Dal web resta com'è: il centro operativo lo apre ogni interno.
async function chiVedeDallApp(req) {
    const { rows } = await pool.query(
        `SELECT sm.squadra_id, sm.caposquadra, s.coc FROM squadra_membri sm JOIN squadre s ON s.id = sm.squadra_id WHERE sm.username = $1`, [req.user.username]);
    return {
        tutto: haPermesso(req, 'emergenze.apertura') || rows.some(r => r.coc || r.caposquadra),
        squadre: new Set(rows.map(r => r.squadra_id))
    };
}
const vedeDallApp = (chi, k) => chi.tutto || (!!k.squadra && chi.squadre.has(k.squadra.id));

async function leggiPilotaESquadra(corpo) {
    const numero = (v) => (v === null || v === undefined || v === '' ? null : parseInt(v, 10));
    let pilota = numero(corpo?.pilota_id);
    const squadra = numero(corpo?.squadra_id);
    if (Number.isNaN(pilota) || Number.isNaN(squadra)) return { errore: 'Pilota e squadra si indicano con il loro numero.' };
    // Il pannello conosce i membri delle squadre per nome utente.
    if (pilota === null && corpo?.pilota) {
        pilota = (await pool.query('SELECT id FROM users WHERE username = $1', [String(corpo.pilota).trim().toLowerCase()])).rows[0]?.id ?? NaN;
        if (Number.isNaN(pilota)) return { errore: 'Il pilota indicato non c\'è.' };
    }
    if (pilota !== null && !(await pool.query('SELECT 1 FROM users WHERE id = $1 AND is_active AND NOT dispositivo', [pilota])).rowCount) return { errore: 'Il pilota indicato non c\'è o è sospeso.' };
    if (pilota === null && squadra !== null && !(await pool.query('SELECT 1 FROM squadre WHERE id = $1', [squadra])).rowCount) return { errore: 'La squadra indicata non c\'è.' };
    return { pilota, squadra: pilota === null ? squadra : null };
}

async function chiamaMediaMtx(percorso, opzioni = {}) {
    const ferma = new AbortController();
    const tempo = setTimeout(() => ferma.abort(), 8000);
    try {
        return await fetch(impostazione().api + percorso, { ...opzioni, signal: ferma.signal });
    } finally {
        clearTimeout(tempo);
    }
}

// La banda si misura fra due letture distanti almeno qualche secondo: controllaDirette ne fa una ogni dieci.
const campioni = new Map(); // impronta -> { byte, t, kbps }
function misuraBanda(imp, ricevuti, adesso) {
    const prima = campioni.get(imp);
    if (!prima || ricevuti < prima.byte) {
        campioni.set(imp, { byte: ricevuti, t: adesso, kbps: null });
    } else if (adesso - prima.t >= 3000) {
        Object.assign(prima, { kbps: Math.round((ricevuti - prima.byte) * 8 / (adesso - prima.t)), byte: ricevuti, t: adesso });
    }
    return campioni.get(imp).kbps;
}

// Le dirette in corso, per impronta della chiave: MediaMTX conosce solo il percorso con la chiave dentro.
let ultimaLettura = { il: 0, inCorso: new Map() };
async function diretteInCorso() {
    const r = await chiamaMediaMtx('/v3/paths/list?itemsPerPage=1000');
    if (!r.ok) throw new Error(`MediaMTX risponde ${r.status}`);
    const elenco = (await r.json())?.items || [];
    const inCorso = new Map(), sale = new Set();
    for (const p of elenco) {
        if (!p.ready) continue;
        const m = PERCORSO.exec(p.name || '');
        if (m) inCorso.set(impronta(m[1]), { da: p.readyTime || null, ricevuti: p.bytesReceived || 0, tracce: Array.isArray(p.tracks) ? p.tracks.map(String) : [] });
        const sala = PERCORSO_SALA.exec(p.name || '');
        if (sala) sale.add(impronta(sala[1]));
    }
    const adesso = Date.now();
    for (const [imp, d] of inCorso) {
        d.sala = sale.has(imp);
        d.kbps = misuraBanda(imp, d.ricevuti, adesso);
    }
    for (const imp of campioni.keys()) if (!inCorso.has(imp)) campioni.delete(imp);
    for (const imp of conversioni.keys()) if (!inCorso.has(imp)) conversioni.delete(imp);
    ultimaLettura = { il: adesso, inCorso };
    return inCorso;
}

// Si guarda sala/ appena drone-converti.sh l'ha pronto; prima, o con un MediaMTX installato senza, il video com'arriva.
// Il browser non mostra H.265 né B-frame e non cambia percorso a diretta aperta: chi lo chiede aspetta sala/ (null),
// ma solo per il tempo dell'esame del video, così un MediaMTX senza drone-converti.sh si guarda lo stesso.
const ATTESA_SALA_MS = parseInt(process.env.ORION_DRONE_ATTESA_SALA_MS, 10) || 25000;
async function percorsoDaGuardare(segreto, { attendiSala = false } = {}) {
    let inCorso = ultimaLettura.inCorso;
    if (attendiSala || Date.now() - ultimaLettura.il > 3000) inCorso = await diretteInCorso().catch(() => new Map());
    const d = inCorso.get(impronta(segreto));
    if (d?.sala) return `sala/${segreto}`;
    if (attendiSala && d?.da && Date.now() - Date.parse(d.da) < ATTESA_SALA_MS) return null;
    return `drone/${segreto}`;
}

function videoInArrivo(imp, onda) {
    if (!onda) return null;
    const c = conversioni.get(imp);
    return { tracce: onda.tracce, kbps: onda.kbps, sala: onda.sala ? (c?.modo || 'copia') : null, codifica: c?.da || null };
}

// In RTMP MediaMTX risponde "in onda" al pilota prima di guardare il video e di chiedere a ORION: un collegamento che
// chiude lì (video che non riconosce, rete) non lascia tentativi, solo una riga nel suo registro, in UTC.
const SPIEGAZIONI_CHIUSURA = [
    [/no tracks|doesn't contain any track|unsupported|codec|unable to (parse|decode)|invalid|missing/i, 'MediaMTX non riconosce il video che arriva'],
    [/timeout|timed out|deadline/i, 'il video ha smesso di arrivare'],
    [/EOF|reset by peer|broken pipe/i, 'il collegamento si è chiuso prima che arrivasse il video']
];
let chiusuraLetta = { il: 0, valore: null };
async function ultimaChiusuraSenzaDiretta() {
    const file = process.env.ORION_DRONE_REGISTRO;
    if (!file) return null;
    if (Date.now() - chiusuraLetta.il < 3000) return chiusuraLetta.valore;
    let valore = null;
    try {
        const fd = await fs.promises.open(file, 'r');
        try {
            const { size } = await fd.stat();
            const da = Math.max(0, size - 128 * 1024);
            const buf = Buffer.alloc(size - da);
            await fd.read(buf, 0, buf.length, da);
            const inOnda = new Set();
            for (const riga of buf.toString('utf8').split('\n')) {
                const m = /^(\d{4})\/(\d\d)\/(\d\d) (\d\d:\d\d:\d\d) \w{3} \[(RTMP|SRT)\] \[conn (.+?)\] (.*)$/.exec(riga);
                if (!m) continue;
                const [, a, me, g, ora, protocollo, conn, testo] = m;
                const chiusa = /^closed: (.*)$/.exec(testo);
                if (/is publishing to path/.test(testo)) {
                    inOnda.add(conn);
                    valore = null;
                } else if (chiusa && !inOnda.has(conn) && !/authentication failed/i.test(chiusa[1])) {
                    // I rifiuti di ORION li dice già il pannello, chiave per chiave e con il motivo giusto.
                    const motivo = maschera(chiusa[1]).slice(0, 200);
                    valore = {
                        il: `${a}-${me}-${g}T${ora}Z`, protocollo, ip: conn.replace(/^\[|\]?:\d+$/g, ''), motivo,
                        spiegazione: SPIEGAZIONI_CHIUSURA.find(([re]) => re.test(motivo))?.[1] || null
                    };
                }
            }
        } finally {
            await fd.close();
        }
    } catch { /* senza il registro di MediaMTX il pannello dice solo quello che sa ORION */ }
    if (valore && Date.now() - Date.parse(valore.il) > 10 * 60000) valore = null;
    chiusuraLetta = { il: Date.now(), valore };
    return valore;
}

// Chi trasmette adesso, dagli elenchi delle connessioni RTMP e SRT. Li servono i server dei due protocolli e non il
// ciclo dei percorsi, che mentre MediaMTX chiede a ORION se accettare un pilota è fermo ad aspettare la risposta.
async function pilotiInOnda() {
    const piloti = [];
    for (const tipo of ['rtmpconns', 'srtconns']) {
        const r = await chiamaMediaMtx(`/v3/${tipo}/list?itemsPerPage=1000`);
        if (!r.ok) continue; // SRT spento
        for (const c of (await r.json())?.items || []) {
            const m = PERCORSO.exec(c.path || '');
            if (m && c.state === 'publish') piloti.push({ tipo, id: c.id, chiave: m[1], ricevuti: c.bytesReceived ?? c.inboundBytes });
        }
    }
    return piloti;
}

const stacca = (p) => chiamaMediaMtx(`/v3/${p.tipo}/kick/${encodeURIComponent(p.id)}`, { method: 'POST' });

// Persa la rete, il radiocomando si ricollega ma MediaMTX tiene il collegamento morto per dieci secondi. Si stacca solo
// se non riceve più un byte: chi trasmette davvero non si può buttare fuori, nemmeno con la chiave in mano.
const FERMO_MS = 1500;
const inControllo = new Set();
async function staccaSeFermo(prima, nome) {
    if (prima.ricevuti === undefined || inControllo.has(prima.id)) return;
    inControllo.add(prima.id);
    try {
        await new Promise(r => setTimeout(r, FERMO_MS));
        const dopo = (await pilotiInOnda()).find(p => p.id === prima.id && p.tipo === prima.tipo);
        if (!dopo || dopo.ricevuti !== prima.ricevuti) return;
        await stacca(dopo);
        logger.warn(`[Drone] ${nome}: staccato un collegamento fermo, il pilota si sta ricollegando.`);
        registraAudit(null, 'drone.collegamento_fermo_staccato', { tipo: 'emergenza', id: activeEmergency?.id ?? null, dettagli: { drone: nome } });
    } catch (e) {
        logger.warn(`[Drone] Collegamento fermo non controllato: ${e.message}`);
    } finally {
        inControllo.delete(prima.id);
    }
}

async function chiudiDiretta(chiave) {
    try {
        for (const p of await pilotiInOnda()) {
            if (p.chiave === chiave) await stacca(p);
        }
    } catch (e) {
        logger.warn(`[Drone] Diretta non interrotta: ${e.message}`);
    }
}

// Alla chiusura dell'emergenza le chiavi smettono di valere da sole, le fisse fino alla prossima; qui si stacca chi sta
// ancora trasmettendo, perché MediaMTX chiede a ORION solo all'inizio del collegamento.
export async function chiudiDiretteEmergenza(emergencyId) {
    if (!droneConfigurato()) return;
    const { rows } = await pool.query('SELECT chiave_cifrata FROM chiavi_drone WHERE (emergency_id = $1 OR emergency_id IS NULL) AND revocata_il IS NULL', [emergencyId]);
    for (const r of rows) await chiudiDiretta(decifraTesto(r.chiave_cifrata));
    avvisaClienti('reload_drone');
}

export async function eliminaRegistrazioniDrone(emergencyId) {
    await fs.promises.rm(path.join(CARTELLA, String(Number(emergencyId))), { recursive: true, force: true });
}

// Un file è finito quando MediaMTX non ci scrive più da un po': la diretta in corso aggiorna il suo ogni secondo.
export async function raccogliRegistrazioni() {
    if (!droneConfigurato()) return 0;
    const pieno = await spazioLibero() < SPAZIO_MINIMO;
    if (!cifraturaPronta() && !pieno) return 0;
    const { registrazioni } = impostazione();
    let raccolte = 0;
    // In drone/ registrava MediaMTX prima di drone-converti.sh: un'istanza non ancora riattivata scrive ancora lì.
    for (const sotto of ['sala', 'drone']) raccolte += await raccogliDa(path.join(registrazioni, sotto), pieno);
    if (raccolte) avvisaClienti('reload_drone');
    return raccolte;
}

// La chiave fissa non dice di che emergenza è il volo: lo dice l'ora, e il server la accetta solo a emergenza aperta.
// Il minuto di tolleranza copre l'orologio di MediaMTX, che mette l'ora nel nome del file.
async function emergenzaDel(inizio) {
    const { rows } = await pool.query(
        `SELECT id FROM emergencies WHERE start_time <= $1::timestamptz + interval '1 minute'
            AND (end_time IS NULL OR end_time >= $1::timestamptz - interval '1 minute') ORDER BY start_time DESC LIMIT 1`, [inizio]);
    return rows[0]?.id ?? null;
}

async function scarta(origine, info, motivo, drone) {
    await fs.promises.rm(origine, { force: true });
    // Il nome della cartella è la chiave di trasmissione: nel registro va solo un pezzo della sua impronta.
    logger.warn(`[Drone] Registrazione ${path.basename(origine)} scartata (${motivo}, drone ${drone}, ${info.size} byte).`);
    registraAudit(null, 'drone.registrazione_scartata', { dettagli: { file: path.basename(origine), motivo, drone, byte: info.size } });
}

async function raccogliDa(radice, pieno) {
    const { riposoMs } = impostazione();
    let cartelle;
    try { cartelle = await fs.promises.readdir(radice, { withFileTypes: true }); } catch { return 0; }
    let raccolte = 0;
    for (const c of cartelle) {
        if (!c.isDirectory() || !/^[A-Za-z0-9_-]{24,64}$/.test(c.name)) continue;
        const chiave = (await pool.query('SELECT id, emergency_id, nome FROM chiavi_drone WHERE impronta = $1', [impronta(c.name)])).rows[0];
        const dir = path.join(radice, c.name);
        for (const nome of await fs.promises.readdir(dir)) {
            if (!nome.endsWith('.mp4')) continue;
            const origine = path.join(dir, nome);
            try {
                const info = await fs.promises.stat(origine);
                if (Date.now() - info.mtimeMs < riposoMs) continue;
                // Una chiave che ORION non conosce più (emergenza eliminata): la registrazione non ha dove andare.
                if (!chiave) { await scarta(origine, info, 'chiave sconosciuta', impronta(c.name).slice(0, 12)); continue; }
                if (pieno) { await scarta(origine, info, 'spazio sul server finito', chiave.nome); continue; }
                const m = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})/.exec(nome);
                const inizio = m ? new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`) : new Date(info.birthtimeMs || info.mtimeMs);
                const emergenza = chiave.emergency_id ?? await emergenzaDel(inizio);
                // Una chiave fissa che ha registrato in un'emergenza poi eliminata: come sopra.
                if (!emergenza) { await scarta(origine, info, 'nessuna emergenza a quell\'ora', chiave.nome); continue; }
                const destDir = path.join(CARTELLA, String(emergenza));
                await fs.promises.mkdir(destDir, { recursive: true });
                const destinazione = path.join(destDir, `${crypto.randomUUID()}.mp4`);
                await pipeline(fs.createReadStream(origine), flussoCifrato(), fs.createWriteStream(`${destinazione}.tmp`));
                await fs.promises.rename(`${destinazione}.tmp`, destinazione);
                const { rows } = await pool.query(
                    `INSERT INTO registrazioni_drone (emergency_id, chiave_id, nome_drone, iniziata_il, finita_il, dimensione, file)
                     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
                    [emergenza, chiave.id, chiave.nome, inizio, new Date(info.mtimeMs), info.size, path.relative(CARTELLA, destinazione)]);
                await fs.promises.rm(origine, { force: true });
                registraAudit(null, 'drone.registrazione_raccolta', { tipo: 'emergenza', id: emergenza, dettagli: { registrazione: rows[0].id, drone: chiave.nome, byte: info.size } });
                raccolte++;
            } catch (e) {
                logger.error(`[Drone] Registrazione ${nome} della chiave ${chiave?.id ?? 'sconosciuta'} non raccolta:`, e);
            }
        }
    }
    return raccolte;
}

let ultimeInCorso = '';
// Dalla fine di una diretta MediaMTX non avvisa: le postazioni lo sanno da questo giro.
export async function controllaDirette() {
    if (!activeEmergency || !(await moduloAcceso().catch(() => false))) return;
    try {
        const adesso = [...(await diretteInCorso())].map(([imp, d]) => `${imp}${d.sala ? '+' : ''}`).sort().join(',');
        if (adesso !== ultimeInCorso) { ultimeInCorso = adesso; avvisaClienti('reload_drone'); }
    } catch { /* MediaMTX giù: lo dice il pannello quando lo si apre */ }
}

// MediaMTX chiede qui chi può trasmettere e guardare: sta prima dell'accesso, con il suo segreto nell'indirizzo.
export function registraRotteDronePubbliche(app) {
    app.post('/api/drone/autorizza', express.json({ limit: '8kb' }), async (req, res) => {
        const { segreto } = impostazione();
        if (!droneConfigurato() || !uguali(req.query.s || '', segreto)) return res.status(403).end();
        const { action, path: percorso, protocol, user, password, ip, query } = req.body || {};
        const esito = (codice, perche) => {
            // In RTSP il client chiede prima senza credenziali e ripete con quelle dopo il 401: il primo no non è un rifiuto.
            if (protocol === 'rtsp' && !user && codice !== 200) return res.status(codice).end();
            debugModulo('drone', `MediaMTX chiede ${action || '?'} in ${protocol || '?'} su ${percorso || '?'} da ${ip || '?'}${user ? ` come ${user}` : ''}: ${codice === 200 ? 'sì' : 'no'}${perche ? `, ${perche}` : ''}.`);
            return res.status(codice).end();
        };
        try {
            if (action === 'read') return uguali(user || '', 'orion') && uguali(password || '', segreto) ? esito(200) : esito(401, 'solo ORION guarda');
            if (action !== 'publish') return esito(401, 'azione non ammessa');
            // In sala/ scrive solo drone-converti.sh, dall'RTSP interno al container e con il segreto dell'istanza.
            const sala = PERCORSO_SALA.exec(percorso || '');
            if (sala) {
                if (protocol !== 'rtsp' || !uguali(user || '', 'orion') || !uguali(password || '', segreto)) return esito(401, 'in sala/ scrive solo drone-converti.sh');
                const q = new URLSearchParams(String(query || ''));
                conversioni.set(impronta(sala[1]), { modo: q.get('modo') === 'copia' ? 'copia' : 'conversione', da: String(q.get('da') || '').replace(/[^a-z0-9]/gi, '').slice(0, 20) || null });
                setTimeout(() => avvisaClienti('reload_drone'), 1500);
                return esito(200, `video ${q.get('modo') || '?'} da ${q.get('da') || '?'}`);
            }
            if (!['rtmp', 'srt'].includes(protocol)) return esito(401, 'si trasmette solo in RTMP o SRT');
            const m = PERCORSO.exec(percorso || '');
            if (!m) return esito(401, 'percorso diverso da drone/<chiave>');
            const k = (await pool.query('SELECT id, nome, emergency_id, revocata_il FROM chiavi_drone WHERE impronta = $1', [impronta(m[1])])).rows[0];
            if (!k) {
                logger.warn(`[Drone] Trasmissione rifiutata da ${ip || '?'}: chiave sconosciuta.`);
                const prima = ultimoSconosciuto;
                ultimoSconosciuto = { il: new Date().toISOString(), ip: ip || null };
                if (!prima || Date.now() - Date.parse(prima.il) > 30000) avvisaClienti('reload_drone');
                return esito(401, 'chiave sconosciuta');
            }
            const respingi = async (motivo, messaggio) => {
                logger.warn(`[Drone] ${k.nome}: ${messaggio} (da ${ip || '?'}).`);
                await segnaTentativo(k, motivo, ip);
                return esito(401, messaggio);
            };
            if (k.revocata_il) return respingi('revocata', 'chiave tolta, trasmissione rifiutata');
            if (!activeEmergency) return respingi('nessuna_emergenza', 'nessuna emergenza aperta, trasmissione rifiutata');
            if (k.emergency_id !== null && k.emergency_id !== activeEmergency.id) return respingi('altra_emergenza', 'chiave di un\'emergenza chiusa, trasmissione rifiutata');
            if (!(await moduloAcceso())) return respingi('spento', 'modulo drone spento, trasmissione rifiutata');
            // Non diretteInCorso(): /v3/paths/list passa dal ciclo che sta aspettando questa risposta, e si resterebbe
            // fermi fino a rinunciare (8 s), con il client SRT che si arrende dopo 3.
            const piloti = await pilotiInOnda().catch(() => null);
            const giaInOnda = piloti?.find(p => p.chiave === m[1]);
            if (giaInOnda) {
                staccaSeFermo(giaInOnda, k.nome);
                registraAudit({ ip }, 'drone.doppione_respinto', { tipo: 'emergenza', id: activeEmergency.id, dettagli: { drone: k.nome, chiave: k.id } });
                return respingi('doppione', 'un secondo collegamento con la chiave già in onda, respinto');
            }
            const massimo = await maxDirette();
            // Se MediaMTX non dice chi è in onda si lascia passare: il limite protegge la banda, non l'accesso.
            const altre = new Set((piloti || []).map(p => p.chiave)).size;
            if (altre >= massimo) {
                ultimoRespinto = { emergenza: activeEmergency.id, nome: k.nome, il: new Date().toISOString(), massimo };
                registraAudit({ ip }, 'drone.respinto', { tipo: 'emergenza', id: activeEmergency.id, dettagli: { drone: k.nome, chiave: k.id, massimo } });
                return respingi('massimo', `respinto, già ${altre} droni in onda e il massimo è ${massimo}`);
            }
            await pool.query('UPDATE chiavi_drone SET ultima_diretta_il = now() WHERE id = $1', [k.id]);
            await segnaTentativo(k, 'in_onda', ip);
            registraAudit({ ip }, 'drone.in_onda', { tipo: 'emergenza', id: activeEmergency.id, dettagli: { drone: k.nome, chiave: k.id } });
            setTimeout(() => avvisaClienti('reload_drone'), 2000);
            esito(200, `${k.nome} in onda`);
        } catch (e) {
            logger.error('[Drone] Autorizzazione non riuscita:', e);
            res.status(500).end();
        }
    });
}

// DJI riprova ogni pochi secondi: le postazioni si ricaricano solo quando l'esito cambia, o ogni mezzo minuto.
const avvisatoTentativo = new Map(); // id -> { esito, il }
async function segnaTentativo(k, esito, ip) {
    await pool.query('UPDATE chiavi_drone SET ultimo_tentativo_il = now(), ultimo_tentativo_esito = $2, ultimo_tentativo_ip = $3 WHERE id = $1',
        [k.id, esito, ip ? String(ip).slice(0, 64) : null]);
    const prima = avvisatoTentativo.get(k.id);
    if (prima?.esito === esito && Date.now() - prima.il < 30000) return;
    avvisatoTentativo.set(k.id, { esito, il: Date.now() });
    if (avvisatoTentativo.size > 1000) avvisatoTentativo.clear();
    avvisaClienti('reload_drone');
}

// Il file è cifrato in un flusso solo: per servire un tratto si decifra dall'inizio e si scarta il resto.
// Basta per pezzi da un minuto, e permette al lettore di saltare avanti e indietro.
function trattoChiesto(intestazione, dimensione) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(intestazione || '').trim());
    if (!m || !Number.isFinite(dimensione) || dimensione <= 0) return undefined;
    let da, a;
    if (m[1] === '') { da = Math.max(0, dimensione - Number(m[2])); a = dimensione - 1; } else { da = Number(m[1]); a = m[2] === '' ? dimensione - 1 : Math.min(Number(m[2]), dimensione - 1); }
    if (!(da <= a) || da >= dimensione) return null;
    return { da, a };
}
function ritaglio(da, a) {
    let posizione = 0;
    return new Transform({
        transform(pezzo, _, fatto) {
            const inizio = posizione, fine = posizione + pezzo.length;
            posizione = fine;
            if (fine <= da || inizio > a) return fatto();
            fatto(null, pezzo.subarray(Math.max(0, da - inizio), Math.min(pezzo.length, a - inizio + 1)));
        }
    });
}
// Rivedere un volo sono decine di richieste di pezzi: nel registro una voce per persona e drone ogni mezz'ora.
const ultimaVista = new Map();
function visteDiRecente(utente, chiave) {
    const voce = `${utente}:${chiave}`, ora = Date.now();
    const recente = ora - (ultimaVista.get(voce) || 0) < 30 * 60000;
    if (!recente) ultimaVista.set(voce, ora);
    if (ultimaVista.size > 10000) ultimaVista.clear();
    return recente;
}

function indirizzi(chiave) {
    const { host, porta, portaSrt } = impostazione();
    return {
        indirizzo: `rtmp://${host}${porta === 1935 ? '' : `:${porta}`}/drone/${chiave}`,
        server: `rtmp://${host}${porta === 1935 ? '' : `:${porta}`}/drone`,
        indirizzo_srt: portaSrt ? `srt://${host}:${portaSrt}?streamid=publish:drone/${chiave}` : null,
        chiave
    };
}

export function registraRotteDrone(app, { soloAdmin }) {
    const sessioni = new Map();

    // Il video in HLS arriva a pezzi da un secondo: la decisione su chi guarda si tiene qualche secondo, non si rifà a ogni pezzo.
    const visibilita = new Map();
    async function chiavePerGuardare(req, res, id) {
        const memoria = `${req.user.id}:${id}:${dallApp(req)}`;
        const tenuta = visibilita.get(memoria);
        if (tenuta && tenuta.scade > Date.now() && tenuta.emergenza === activeEmergency?.id) return tenuta.chiave;
        const riga = (await pool.query(`${CHIAVI_EMERGENZA} AND k.id = $2 AND k.revocata_il IS NULL`, [activeEmergency?.id ?? null, id])).rows[0];
        if (!riga) { res.status(404).json({ message: 'Questo drone non trasmette per l\'emergenza in corso.' }); return null; }
        const k = conSquadraEPilota(riga);
        if (dallApp(req) && !vedeDallApp(await chiVedeDallApp(req), k)) {
            res.status(403).json({ message: 'Questo drone lo vedono la sua squadra, la sala e i caposquadra.' });
            return null;
        }
        const segreto = decifraTesto((await pool.query('SELECT chiave_cifrata FROM chiavi_drone WHERE id = $1', [id])).rows[0].chiave_cifrata);
        const chiave = { id: k.id, nome: k.nome, segreto };
        visibilita.set(memoria, { chiave, scade: Date.now() + 10000, emergenza: activeEmergency?.id });
        if (visibilita.size > 5000) visibilita.clear();
        return chiave;
    }

    const prontoPerLaSala = async (req, res) => {
        if (esterno(req)) { res.status(403).json({ message: 'Le riprese del drone le vede la sala.' }); return false; }
        if (!(await moduloAcceso())) { res.status(404).json({ message: 'Il drone non è attivo: si accende dalle Impostazioni, con MediaMTX configurato sul server.', spento: true }); return false; }
        return true;
    };

    app.get('/api/drone/stato', async (req, res) => {
        try {
            const { porta, portaWebrtc, portaSrt } = impostazione();
            res.json({
                configurato: droneConfigurato(), attivo: !esterno(req) && await moduloAcceso(), puo_creare: haPermesso(req, 'emergenze.apertura'),
                ...(esterno(req) ? {} : { porte: { rtmp: porta, webrtc: portaWebrtc, srt: portaSrt }, max_dirette: await maxDirette() })
            });
        } catch (e) {
            logger.error('Errore GET /api/drone/stato:', e);
            res.status(500).json({ message: 'Errore interno.' });
        }
    });

    app.get('/api/drone/dirette', async (req, res) => {
        if (!(await prontoPerLaSala(req, res))) return;
        if (!activeEmergency) return res.json({ chiavi: [], mediamtx: true, max_dirette: await maxDirette() });
        try {
            const { rows } = await pool.query(`${CHIAVI_EMERGENZA} ORDER BY k.revocata_il IS NOT NULL, k.creata_il`, [activeEmergency.id]);
            let inCorso = new Map(), mediamtx = true;
            try { inCorso = await diretteInCorso(); } catch (e) { mediamtx = false; logger.warn(`[Drone] MediaMTX non risponde: ${e.message}`); }
            const respinto = ultimoRespinto?.emergenza === activeEmergency.id && Date.now() - Date.parse(ultimoRespinto.il) < 10 * 60000 ? ultimoRespinto : null;
            const sconosciuto = ultimoSconosciuto && Date.now() - Date.parse(ultimoSconosciuto.il) < 10 * 60000 ? ultimoSconosciuto : null;
            const libero = await spazioLibero();
            res.json({
                mediamtx,
                spazio: libero < SPAZIO_DA_DIRE ? { libero_gb: Math.round(libero / 107374182.4) / 10, riprese_sospese: libero < SPAZIO_MINIMO } : null,
                max_dirette: await maxDirette(),
                respinto: respinto && { nome: respinto.nome, il: respinto.il, massimo: respinto.massimo },
                sconosciuto,
                chiusura: await ultimaChiusuraSenzaDiretta(),
                chiavi: rows.map(({ impronta: imp, ...k }) => {
                    const onda = k.revocata_il ? null : inCorso.get(imp);
                    return { ...conSquadraEPilota(k), in_onda: !!onda, in_onda_da: onda?.da || null, video: videoInArrivo(imp, onda) };
                })
            });
        } catch (e) {
            logger.error('Errore GET /api/drone/dirette:', e);
            res.status(500).json({ message: 'Errore nel leggere le dirette.' });
        }
    });

    // La chiave si vede una volta sola, qui: dopo resta solo per costruire la diretta, mai nelle risposte.
    app.post('/api/drone/chiavi', async (req, res) => {
        if (!(await prontoPerLaSala(req, res))) return;
        if (!haPermesso(req, 'emergenze.apertura')) return res.status(403).json({ message: 'Le chiavi del drone le dà chi apre le emergenze.' });
        if (!activeEmergency) return res.status(409).json({ message: "Le chiavi del drone valgono per un'emergenza o una simulazione aperta." });
        const nome = String(req.body?.nome || '').trim().slice(0, 80);
        if (!nome) return res.status(400).json({ message: 'Scrivi un nome per il drone o il pilota, per esempio "Matrice 4E – Marco".' });
        try {
            const legame = await leggiPilotaESquadra(req.body);
            if (legame.errore) return res.status(400).json({ message: legame.errore });
            const chiave = nuovaChiave();
            const { rows } = await pool.query(
                `INSERT INTO chiavi_drone (emergency_id, nome, impronta, chiave_cifrata, creata_da, pilota_id, squadra_id)
                 VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, nome, creata_il`,
                [activeEmergency.id, nome, impronta(chiave), cifraTesto(chiave), req.user.id, legame.pilota, legame.squadra]);
            registraAudit(req, 'drone.chiave_creata', { tipo: 'emergenza', id: activeEmergency.id, dettagli: { chiave: rows[0].id, nome } });
            avvisaClienti('reload_drone');
            res.status(201).json({ ...rows[0], ...indirizzi(chiave) });
        } catch (e) {
            logger.error('Errore POST /api/drone/chiavi:', e);
            res.status(500).json({ message: 'Errore nel creare la chiave.' });
        }
    });

    app.patch('/api/drone/chiavi/:id', async (req, res) => {
        if (!(await prontoPerLaSala(req, res))) return;
        if (!haPermesso(req, 'emergenze.apertura')) return res.status(403).json({ message: 'Pilota e squadra del drone li sceglie chi apre le emergenze.' });
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id)) return res.status(400).json({ message: 'Chiave non valida.' });
        try {
            const legame = await leggiPilotaESquadra(req.body);
            if (legame.errore) return res.status(400).json({ message: legame.errore });
            const { rows } = await pool.query(
                `UPDATE chiavi_drone SET pilota_id = $3, squadra_id = $4 WHERE id = $1 AND (emergency_id = $2 OR emergency_id IS NULL) AND revocata_il IS NULL RETURNING nome`,
                [id, activeEmergency?.id ?? null, legame.pilota, legame.squadra]);
            if (!rows.length) return res.status(404).json({ message: 'Questa chiave non vale per l\'emergenza in corso.' });
            visibilita.clear();
            registraAudit(req, 'drone.chiave_modificata', { tipo: 'emergenza', id: activeEmergency?.id ?? null, dettagli: { chiave: id, pilota: legame.pilota, squadra: legame.squadra } });
            avvisaClienti('reload_drone');
            res.json({ id, ...legame });
        } catch (e) {
            logger.error('Errore PATCH /api/drone/chiavi:', e);
            res.status(500).json({ message: 'Errore nel cambiare pilota o squadra.' });
        }
    });

    app.delete('/api/drone/chiavi/:id', async (req, res) => {
        if (!(await prontoPerLaSala(req, res))) return;
        if (!haPermesso(req, 'emergenze.apertura')) return res.status(403).json({ message: 'Le chiavi del drone le toglie chi apre le emergenze.' });
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id)) return res.status(400).json({ message: 'Chiave non valida.' });
        try {
            const { rows } = await pool.query(
                'UPDATE chiavi_drone SET revocata_il = now() WHERE id = $1 AND revocata_il IS NULL RETURNING id, nome, chiave_cifrata, emergency_id', [id]);
            if (!rows.length) return res.status(404).json({ message: 'Chiave non trovata o già tolta.' });
            await chiudiDiretta(decifraTesto(rows[0].chiave_cifrata));
            registraAudit(req, 'drone.chiave_revocata', { tipo: 'emergenza', id: rows[0].emergency_id ?? activeEmergency?.id ?? null,
                dettagli: { chiave: id, nome: rows[0].nome, ...(rows[0].emergency_id === null ? { fissa: true } : {}) } });
            avvisaClienti('reload_drone');
            res.json({ message: `La chiave di ${rows[0].nome} non vale più.` });
        } catch (e) {
            logger.error('Errore DELETE /api/drone/chiavi:', e);
            res.status(500).json({ message: 'Errore nel togliere la chiave.' });
        }
    });

    // Le chiavi fisse dei droni dell'associazione: le dà l'amministratore, una volta, e valgono in ogni emergenza aperta.
    app.get('/api/drone/chiavi-fisse', soloAdmin, async (req, res) => {
        try {
            const { rows } = await pool.query(
                `SELECT k.id, k.nome, k.creata_il, k.ultima_diretta_il, k.ultimo_tentativo_il, k.ultimo_tentativo_esito, k.ultimo_tentativo_ip
                   FROM chiavi_drone k WHERE k.emergency_id IS NULL AND k.revocata_il IS NULL ORDER BY k.creata_il`);
            res.json({ configurato: droneConfigurato(), chiavi: rows });
        } catch (e) {
            logger.error('Errore GET /api/drone/chiavi-fisse:', e);
            res.status(500).json({ message: 'Errore nel leggere le chiavi fisse.' });
        }
    });

    async function nuovaChiaveFissa(client, req, nome, pilota = null, squadra = null) {
        const chiave = nuovaChiave();
        const { rows } = await client.query(
            `INSERT INTO chiavi_drone (emergency_id, nome, impronta, chiave_cifrata, creata_da, pilota_id, squadra_id)
             VALUES (NULL, $1, $2, $3, $4, $5, $6) RETURNING id, nome, creata_il`,
            [nome, impronta(chiave), cifraTesto(chiave), req.user.id, pilota, squadra]);
        return { ...rows[0], ...indirizzi(chiave) };
    }

    app.post('/api/drone/chiavi-fisse', soloAdmin, async (req, res) => {
        if (!droneConfigurato()) return res.status(409).json({ message: 'Prima va installato il drone su questo server.' });
        const nome = String(req.body?.nome || '').trim().slice(0, 80);
        if (!nome) return res.status(400).json({ message: 'Scrivi un nome per il drone, per esempio "Matrice 4E dell\'associazione".' });
        try {
            const k = await nuovaChiaveFissa(pool, req, nome);
            registraAudit(req, 'drone.chiave_creata', { tipo: 'emergenza', id: null, dettagli: { chiave: k.id, nome, fissa: true } });
            avvisaClienti('reload_drone');
            res.status(201).json(k);
        } catch (e) {
            logger.error('Errore POST /api/drone/chiavi-fisse:', e);
            res.status(500).json({ message: 'Errore nel creare la chiave.' });
        }
    });

    // Rigenerare è togliere la vecchia e darne una nuova con lo stesso drone, pilota e squadra: la vecchia riga resta,
    // perché le registrazioni ancora da raccogliere la cercano per impronta.
    app.post('/api/drone/chiavi-fisse/:id/rigenera', soloAdmin, async (req, res) => {
        if (!droneConfigurato()) return res.status(409).json({ message: 'Prima va installato il drone su questo server.' });
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id)) return res.status(400).json({ message: 'Chiave non valida.' });
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            const { rows } = await client.query(
                `UPDATE chiavi_drone SET revocata_il = now() WHERE id = $1 AND emergency_id IS NULL AND revocata_il IS NULL
                 RETURNING nome, chiave_cifrata, pilota_id, squadra_id`, [id]);
            if (!rows.length) { await client.query('ROLLBACK'); return res.status(404).json({ message: 'Chiave fissa non trovata o già tolta.' }); }
            const k = await nuovaChiaveFissa(client, req, rows[0].nome, rows[0].pilota_id, rows[0].squadra_id);
            await client.query('COMMIT');
            await chiudiDiretta(decifraTesto(rows[0].chiave_cifrata));
            registraAudit(req, 'drone.chiave_rigenerata', { tipo: 'emergenza', id: activeEmergency?.id ?? null, dettagli: { chiave: id, nuova: k.id, nome: k.nome, fissa: true } });
            visibilita.clear();
            avvisaClienti('reload_drone');
            res.status(201).json(k);
        } catch (e) {
            await client.query('ROLLBACK').catch(() => {});
            logger.error('Errore POST /api/drone/chiavi-fisse/:id/rigenera:', e);
            res.status(500).json({ message: 'Errore nel rigenerare la chiave.' });
        } finally {
            client.release();
        }
    });

    app.delete('/api/drone/chiavi-fisse/:id', soloAdmin, async (req, res) => {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id)) return res.status(400).json({ message: 'Chiave non valida.' });
        try {
            const { rows } = await pool.query(
                'UPDATE chiavi_drone SET revocata_il = now() WHERE id = $1 AND emergency_id IS NULL AND revocata_il IS NULL RETURNING nome, chiave_cifrata', [id]);
            if (!rows.length) return res.status(404).json({ message: 'Chiave fissa non trovata o già tolta.' });
            await chiudiDiretta(decifraTesto(rows[0].chiave_cifrata));
            registraAudit(req, 'drone.chiave_revocata', { tipo: 'emergenza', id: activeEmergency?.id ?? null, dettagli: { chiave: id, nome: rows[0].nome, fissa: true } });
            visibilita.clear();
            avvisaClienti('reload_drone');
            res.json({ message: `La chiave di ${rows[0].nome} non vale più.` });
        } catch (e) {
            logger.error('Errore DELETE /api/drone/chiavi-fisse:', e);
            res.status(500).json({ message: 'Errore nel togliere la chiave.' });
        }
    });

    // WHEP passando da ORION: chi guarda è una sessione della sala, e la chiave non esce mai dal server.
    app.post('/api/drone/dirette/:id/whep', express.text({ type: 'application/sdp', limit: '64kb' }), async (req, res) => {
        if (!(await prontoPerLaSala(req, res))) return;
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || typeof req.body !== 'string' || !req.body.startsWith('v=0')) return res.status(400).json({ message: 'Richiesta non valida.' });
        try {
            const k = await chiavePerGuardare(req, res, id);
            if (!k) return;
            const percorso = await percorsoDaGuardare(k.segreto, { attendiSala: true });
            if (!percorso) return res.status(425).set('Retry-After', '2').json({ message: `Il video di ${k.nome} si sta preparando.`, in_preparazione: true });
            const r = await fetch(`${impostazione().webrtc}/${percorso}/whep`, {
                method: 'POST', body: req.body, headers: { 'Content-Type': 'application/sdp', Authorization: basic() }
            });
            if (r.status === 404) return res.status(404).json({ message: `${k.nome} non sta trasmettendo.` });
            if (!r.ok) return res.status(502).json({ message: `MediaMTX ha risposto ${r.status}.` });
            const sessione = crypto.randomUUID();
            sessioni.set(sessione, { remota: new URL(r.headers.get('location') || '', impostazione().webrtc).toString(), userId: req.user.id, creata: Date.now() });
            for (const [s, v] of sessioni) if (Date.now() - v.creata > 12 * 3600000) sessioni.delete(s);
            res.status(201).set({ 'Content-Type': 'application/sdp', Location: `/api/drone/sessioni/${sessione}` }).send(await r.text());
        } catch (e) {
            logger.error('Errore WHEP drone:', e);
            res.status(502).json({ message: 'MediaMTX non risponde.' });
        }
    });

    // I droni che chi usa l'app può guardare, in onda o pronti: il video si apre solo quando la persona lo chiede.
    app.get('/api/app/drone', async (req, res) => {
        try {
            if (esterno(req) || !activeEmergency || !(await moduloAcceso())) return res.json({ attivo: false, mediamtx: true, dirette: [] });
            const chi = await chiVedeDallApp(req);
            const { rows } = await pool.query(`${CHIAVI_EMERGENZA} AND k.revocata_il IS NULL ORDER BY k.creata_il`, [activeEmergency.id]);
            let inCorso = new Map(), mediamtx = true;
            try { inCorso = await diretteInCorso(); } catch (e) { mediamtx = false; logger.warn(`[Drone] MediaMTX non risponde: ${e.message}`); }
            const dirette = rows.map(r => ({ ...conSquadraEPilota(r), onda: inCorso.get(r.impronta) })).filter(k => vedeDallApp(chi, k))
                .map(k => ({ id: k.id, nome: k.nome, in_onda: !!k.onda, in_onda_da: k.onda?.da || null, ultima_diretta_il: k.ultima_diretta_il, registrazioni: k.registrazioni, squadra: k.squadra, pilota: k.pilota }));
            res.json({ attivo: true, mediamtx, dirette });
        } catch (e) {
            logger.error('Errore GET /api/app/drone:', e);
            res.status(500).json({ message: 'Errore nel leggere i droni.' });
        }
    });

    // Playlist e pezzi di una stessa visione devono venire dallo stesso percorso: drone/ e sala/ hanno pezzi diversi.
    const percorsiHls = new Map(); // utente:drone -> { percorso, visto }
    async function percorsoHls(req, id, segreto) {
        const voce = `${req.user.id}:${id}`, tenuto = percorsiHls.get(voce);
        if (tenuto && Date.now() - tenuto.visto < 20000 && tenuto.percorso.endsWith(`/${segreto}`)) {
            tenuto.visto = Date.now();
            return tenuto.percorso;
        }
        const percorso = await percorsoDaGuardare(segreto);
        percorsiHls.set(voce, { percorso, visto: Date.now() });
        if (percorsiHls.size > 5000) percorsiHls.clear();
        return percorso;
    }

    // HLS passando da ORION, per l'app: solo la porta 443 e la sessione di chi guarda, nessun indirizzo di MediaMTX fuori.
    const FILE_HLS = /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,120}$/;
    app.get('/api/drone/dirette/:id/hls/:file', async (req, res) => {
        if (!(await prontoPerLaSala(req, res))) return;
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || !FILE_HLS.test(req.params.file) || req.params.file.includes('..')) return res.status(400).json({ message: 'Richiesta non valida.' });
        const ferma = new AbortController();
        res.on('close', () => ferma.abort());
        try {
            const k = await chiavePerGuardare(req, res, id);
            if (!k) return;
            // Passano solo le domande di LL-HLS e la sessione, che MediaMTX dalla 1.18 pretende su ogni pezzo: dalla query legge anche credenziali e token.
            const domanda = new URLSearchParams();
            for (const [k, v] of new URL(req.originalUrl, 'http://orion').searchParams) {
                if ((/^_HLS_(msn|part|skip)$/.test(k) && /^[A-Za-z0-9]{1,12}$/.test(v)) || (k === 'session' && /^[0-9a-f-]{36}$/.test(v))) domanda.append(k, v);
            }
            const query = domanda.size ? `?${domanda}` : '';
            const r = await fetch(`${impostazione().hls}/${await percorsoHls(req, id, k.segreto)}/${req.params.file}${query}`, { headers: { Authorization: basic() }, signal: ferma.signal });
            if (r.status === 404) return res.status(404).json({ message: `${k.nome} non sta trasmettendo.` });
            if (!r.ok || !r.body) return res.status(502).json({ message: `MediaMTX ha risposto ${r.status}.` });
            res.status(200).set({ 'Content-Type': r.headers.get('content-type') || 'application/octet-stream', 'Cache-Control': 'no-store' });
            await pipeline(Readable.fromWeb(r.body), res);
        } catch (e) {
            if (ferma.signal.aborted) return;
            logger.warn(`[Drone] HLS non riuscito: ${e.message}`);
            if (!res.headersSent) res.status(502).json({ message: 'MediaMTX non risponde.' });
            else res.destroy();
        }
    });

    const inoltra = (metodo) => async (req, res) => {
        const s = sessioni.get(req.params.sessione);
        if (!s || s.userId !== req.user.id) return res.status(404).end();
        try {
            const r = await fetch(s.remota, {
                method: metodo, headers: { Authorization: basic(), ...(metodo === 'PATCH' ? { 'Content-Type': 'application/trickle-ice-sdpfrag' } : {}) },
                body: metodo === 'PATCH' ? req.body : undefined
            });
            if (metodo === 'DELETE') sessioni.delete(req.params.sessione);
            res.status(r.status).end();
        } catch {
            res.status(502).end();
        }
    };
    app.patch('/api/drone/sessioni/:sessione', express.text({ type: 'application/trickle-ice-sdpfrag', limit: '16kb' }), inoltra('PATCH'));
    app.delete('/api/drone/sessioni/:sessione', inoltra('DELETE'));

    // I pezzi del volo di un drone dell'emergenza in corso, anche a chiave tolta: dall'app con la regola di chi lo vede.
    async function droneDaRivedere(req, res, emergenza, chiaveId) {
        const riga = (await pool.query(`${CHIAVI_EMERGENZA} AND k.id = $2`, [emergenza, chiaveId])).rows[0];
        if (!riga) { res.status(404).json({ message: 'Questo drone non c\'è in questa emergenza.' }); return false; }
        if (dallApp(req) && !vedeDallApp(await chiVedeDallApp(req), conSquadraEPilota(riga))) {
            res.status(403).json({ message: 'Questo drone lo vedono la sua squadra, la sala e i caposquadra.' });
            return false;
        }
        return true;
    }

    app.get('/api/drone/dirette/:id/registrazioni', async (req, res) => {
        if (!(await prontoPerLaSala(req, res))) return;
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id)) return res.status(400).json({ message: 'Drone non valido.' });
        if (!activeEmergency) return res.status(404).json({ message: 'Non c\'è un\'emergenza aperta.' });
        try {
            if (!(await droneDaRivedere(req, res, activeEmergency.id, id))) return;
            const { rows } = await pool.query(
                `SELECT id, iniziata_il, finita_il, dimensione::float8 AS dimensione FROM registrazioni_drone
                  WHERE chiave_id = $1 AND emergency_id = $2 ORDER BY iniziata_il`, [id, activeEmergency.id]);
            res.json(rows);
        } catch (e) {
            logger.error('Errore GET /api/drone/dirette/:id/registrazioni:', e);
            res.status(500).json({ message: 'Errore nel leggere le riprese.' });
        }
    });

    app.get('/api/drone/registrazioni', async (req, res) => {
        const emergenza = parseInt(req.query.emergenza, 10);
        if (!Number.isInteger(emergenza)) return res.status(400).json({ message: 'Indica l\'emergenza.' });
        if (esterno(req) || !puoVedereEmergenza(req, emergenza)) return res.status(403).json({ message: 'Non puoi vedere le riprese di questa emergenza.' });
        try {
            const { rows } = await pool.query(
                `SELECT id, chiave_id, nome_drone, iniziata_il, finita_il, dimensione::float8 AS dimensione FROM registrazioni_drone WHERE emergency_id = $1 ORDER BY chiave_id, iniziata_il`, [emergenza]);
            res.json(rows);
        } catch (e) {
            logger.error('Errore GET /api/drone/registrazioni:', e);
            res.status(500).json({ message: 'Errore nel leggere le riprese.' });
        }
    });

    app.get('/api/drone/registrazioni/:id/file', async (req, res) => {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id)) return res.status(400).json({ message: 'Ripresa non valida.' });
        try {
            const r = (await pool.query('SELECT emergency_id, chiave_id, nome_drone, iniziata_il, file, dimensione::float8 AS dimensione FROM registrazioni_drone WHERE id = $1', [id])).rows[0];
            if (!r) return res.status(404).json({ message: 'Ripresa non trovata.' });
            if (esterno(req) || !puoVedereEmergenza(req, r.emergency_id)) return res.status(403).json({ message: 'Non puoi vedere le riprese di questa emergenza.' });
            if (dallApp(req) && !(await droneDaRivedere(req, res, r.emergency_id, r.chiave_id))) return;
            const percorso = path.join(CARTELLA, r.file);
            if (!percorso.startsWith(CARTELLA + path.sep)) return res.status(400).json({ message: 'Ripresa non valida.' });
            // Troppo grande da decifrare tutto prima: un file alterato si interrompe a metà invece di non partire.
            const flusso = await apriFile(percorso);
            const nome = `drone-${String(r.nome_drone).replace(/[^A-Za-z0-9_-]+/g, '_')}-${new Date(r.iniziata_il).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.mp4`;
            res.set({
                'Content-Type': 'video/mp4', 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes',
                'Content-Security-Policy': "default-src 'none'; sandbox",
                'Content-Disposition': `${req.query.scarica ? 'attachment' : 'inline'}; filename="${nome}"`
            });
            if (req.query.scarica || !visteDiRecente(req.user.id, r.chiave_id)) {
                registraAudit(req, 'drone.ripresa_vista', { tipo: 'emergenza', id: r.emergency_id, dettagli: { registrazione: id, drone: r.nome_drone, scaricata: !!req.query.scarica } });
            }
            const tratto = trattoChiesto(req.get('range'), r.dimensione);
            if (tratto === null) {
                flusso.destroy();
                return res.status(416).set('Content-Range', `bytes */${r.dimensione}`).end();
            }
            if (tratto) {
                res.status(206).set({ 'Content-Range': `bytes ${tratto.da}-${tratto.a}/${r.dimensione}`, 'Content-Length': String(tratto.a - tratto.da + 1) });
                await pipeline(flusso, ritaglio(tratto.da, tratto.a), res);
            } else {
                res.set('Content-Length', String(r.dimensione));
                await pipeline(flusso, res);
            }
        } catch (e) {
            if (e.code === 'ENOENT') return res.status(404).json({ message: 'Il file della ripresa non c\'è più.' });
            if (!res.headersSent) res.status(500).json({ message: 'La ripresa non si legge.' });
            else logger.error('[Drone] Ripresa interrotta:', e);
        }
    });
}
