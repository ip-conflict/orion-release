// In un worker: aprire le strade di un territorio e cercare un percorso fermerebbero la mappa per qualche secondo.
import { apriStrade, CalcoloPercorso } from './percorso-calcolo.js';

let strade = { sha256: null, calcolo: null };

function calcoloCon({ sha256, url }) {
    if (strade.sha256 !== sha256) {
        const calcolo = scarica(url);
        strade = { sha256, calcolo };
        calcolo.catch(() => { if (strade.calcolo === calcolo) strade = { sha256: null, calcolo: null }; });
    }
    return strade.calcolo;
}

async function scarica(url) {
    const r = await fetch(url, { credentials: 'same-origin' });
    if (!r.ok) throw new Error(`Strade non scaricate (${r.status})`);
    return new CalcoloPercorso(await apriStrade(new Uint8Array(await r.arrayBuffer())));
}

self.addEventListener('message', async ({ data: { id, strade: quali, da, a, elementi } }) => {
    try {
        const { archi, ...esito } = (await calcoloCon(quali)).calcola(da, a, elementi);
        self.postMessage({ id, esito });
    } catch (e) {
        self.postMessage({ id, errore: e.message });
    }
});
