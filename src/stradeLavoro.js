// Gira in un thread a parte: leggere un milione di punti fermerebbe il server per secondi.

import fs from 'fs';
import crypto from 'crypto';
import zlib from 'zlib';
import { promisify } from 'util';
import { parentPort, workerData } from 'worker_threads';
import { fetchEsterno } from './indirizziEsterni.js';
import { riquadri } from './territorio.js';
import { CLASSI, creaRaccolta, leggi, riassunto, scrivi } from './formatoStrade.js';

const gunzip = promisify(zlib.gunzip);
const aspetta = (ms) => new Promise(r => setTimeout(r, ms));
const RISPOSTA_MASSIMA = 200 * 1024 * 1024;
const TENTATIVI = 5;
const COLLEGATE_MINIME = 0.6;

// Il server pubblico di Overpass chiede di farsi riconoscere, ma l'associazione non si nomina.
const INTESTAZIONI = { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept-Encoding': 'gzip', 'User-Agent': 'ORION-strade/1' };

const richiesta = (r) => `[out:json][timeout:90][bbox:${r.join(',')}];
way["highway"~"^(${CLASSI.join('|')})$"]->.v;
.v out body qt;
node(w.v)->.n;
.n out skel qt;
node.n["barrier"];
out body qt;
rel(bw.v)["type"="restriction"];
out body qt;`;

async function corpo(risposta) {
    const pezzi = [];
    let letti = 0;
    for await (const p of risposta.body) {
        letti += p.length;
        if (letti > RISPOSTA_MASSIMA) throw new Error('risposta troppo grande');
        pezzi.push(p);
    }
    const byte = Buffer.concat(pezzi);
    return risposta.headers.get('content-encoding') === 'gzip' ? gunzip(byte, { maxOutputLength: RISPOSTA_MASSIMA }) : byte;
}

async function scaricaRiquadro(r, { indirizzo, pausaMs }) {
    let motivo;
    for (let t = 1; t <= TENTATIVI; t++) {
        try {
            const risposta = await fetchEsterno(indirizzo, {
                method: 'POST', headers: INTESTAZIONI, body: new URLSearchParams({ data: richiesta(r) }).toString(), attesaMs: 120000
            });
            if (risposta.ok) {
                const dati = JSON.parse((await corpo(risposta)).toString('utf8'));
                // Overpass risponde 200 anche quando si interrompe a metà: lo dice solo qui.
                if (dati.remark || !Array.isArray(dati.elements)) throw new Error('risposta incompleta');
                return dati.elements;
            }
            await risposta.body?.cancel();
            motivo = `risponde ${risposta.status}`;
        } catch (e) {
            motivo = e.code || e.message;
        }
        if (t < TENTATIVI) await aspetta(pausaMs * 6 * t);
    }
    throw new Error(`Il servizio di OpenStreetMap non ha dato le strade (${motivo}).`);
}

function controlla(strade, prima) {
    const r = riassunto(strade);
    if (!r.strade) throw new Error('Nel territorio non ci sono strade.');
    if (r.collegate < COLLEGATE_MINIME) throw new Error('Le strade non sono collegate tra loro: mancano dei pezzi.');
    if (prima && r.km < prima.km * 0.7) throw new Error(`Le strade sono molte meno della volta prima (${r.km} km invece di ${prima.km}).`);
    return r;
}

async function scarica({ territorio, file, prima, indirizzo, pausaMs }) {
    const raccolta = creaRaccolta(territorio);
    const elenco = riquadri(territorio);
    for (const [i, r] of elenco.entries()) {
        if (i) await aspetta(pausaMs);
        raccolta.aggiungi(await scaricaRiquadro(r, { indirizzo, pausaMs }));
        parentPort.postMessage({ avanzamento: Math.round((i + 1) / elenco.length * 100) });
    }
    const strade = raccolta.strade();
    controlla(strade, prima);
    const byte = scrivi(strade, { territorio, generatoIl: new Date() });
    fs.writeFileSync(file, byte);
    return byte;
}

async function esegui() {
    const byte = workerData.lavoro === 'scarica' ? await scarica(workerData) : fs.readFileSync(workerData.file);
    // Si rilegge anche il file appena scritto: ai telefoni va solo ciò che si apre davvero.
    const letto = leggi(byte);
    const { collegate, ...numeri } = controlla(letto, workerData.prima);
    parentPort.postMessage({ fatto: {
        ...numeri, byte: byte.length, sha256: crypto.createHash('sha256').update(byte).digest('hex'),
        territorio: letto.territorio, generata_il: letto.generatoIl.toISOString()
    } });
}

// Il controllo dell'immagine importa ogni modulo fuori da un thread: lì non c'è nessun lavoro da fare.
if (parentPort) await esegui();
