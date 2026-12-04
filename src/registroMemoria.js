// Le ultime righe del registro, tenute in memoria per la pagina Sistema. Senza dipendenze: lo importa il logger.
import winston from 'winston';

export const RIGHE_TENUTE = 3000;
export const MODULI_DEBUG = { drone: 'Drone', posta: 'Posta', drive: 'Google Drive', telegram: 'Telegram' };

export const righe = [];
let ultimoNumero = 0;
export const ultimaRiga = () => ultimoNumero;

// Una chiave del drone o un token non devono uscire dalla pagina, nemmeno se un giorno finissero in un messaggio.
export function maschera(testo) {
    return String(testo)
        .replace(/\b(drone|sala)\/([A-Za-z0-9_-]{4})[A-Za-z0-9_-]{20,60}\b/g, '$1/$2…')
        .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, '$1 …')
        .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '…')
        .replace(/([?&](?:s|token|segreto|secret|password|pass|key|chiave|passphrase|code)=)[^&\s"']+/gi, '$1…')
        .replace(/\/\/([^/\s:@]+):[^@\s/]+@/g, '//$1:…@')
        .replace(/\b[A-Za-z0-9_-]{40,}\b/g, (m) => `${m.slice(0, 4)}…`);
}

function aggiungi(livello, modulo, testo) {
    righe.push({ n: ++ultimoNumero, il: new Date().toISOString(), livello, modulo, testo: maschera(testo).slice(0, 2000) });
    if (righe.length > RIGHE_TENUTE) righe.splice(0, righe.length - RIGHE_TENUTE);
}

const ETICHETTA = /^\[([^\]]{1,40})\]\s*/;
class TrasportoInMemoria extends winston.Transport {
    log(info, fatto) {
        const grezzo = typeof info.message === 'string' ? info.message : JSON.stringify(info.message);
        const m = ETICHETTA.exec(grezzo);
        const dettaglio = info.stack || info.error?.message || (info[Symbol.for('splat')] || []).map(x => x?.message || (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' ');
        // Le righe di debug di tutto il programma (ogni richiesta, ogni query) non servono qui: solo quelle di debugModulo.
        if (info.level !== 'debug') aggiungi(info.level, m ? m[1] : 'ORION', `${m ? grezzo.slice(m[0].length) : grezzo}${dettaglio ? ` ${dettaglio}` : ''}`);
        fatto();
    }
}
export const trasportoRegistro = () => new TrasportoInMemoria({ level: 'info' });


let debugAttivi = {}; // modulo -> scadenza in ms
export const impostaDebug = (scadenze) => { debugAttivi = scadenze; };
export const scadenzaDebug = (modulo) => debugAttivi[modulo] || 0;
export const debugAcceso = (modulo) => scadenzaDebug(modulo) > Date.now();

// I dettagli finiscono solo qui, non nei file del server: è un'indagine di qualche ora, non un archivio.
export function debugModulo(modulo, testo) {
    if (debugAcceso(modulo)) aggiungi('debug', MODULI_DEBUG[modulo] || modulo, testo);
}
