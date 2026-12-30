// Il primo scarico delle strade può essere lungo: intanto si mostra il ripiego, e al giro dopo il calcolo è pronto.
const ATTESA_MASSIMA_MS = 20000;

let lavoratore = null;
let ultimo = 0;
const inCorso = new Map();

function avvia() {
    const w = new Worker('/js/percorso-lavoro.js', { type: 'module' });
    w.addEventListener('message', ({ data: { id, esito, errore } }) => {
        if (errore) console.warn('[Percorsi]', errore);
        inCorso.get(id)?.(esito ?? null);
    });
    w.addEventListener('error', () => {
        w.terminate();
        if (lavoratore === w) lavoratore = null;
        inCorso.forEach(risolvi => risolvi(null));
    });
    return w;
}

// null se la sala non può calcolare: percorsi spenti, strade che mancano o non si aprono.
export async function percorsoConLeChiusure(da, a, elementi) {
    try {
        const { attivo, presente, sha256, url } = await fetchApi('/api/mappa/strade');
        if (!attivo || !presente || !window.Worker || !window.DecompressionStream) return null;
        lavoratore ??= avvia();
        const id = ++ultimo;
        return await new Promise(risolvi => {
            const fine = (esito) => { clearTimeout(scadenza); inCorso.delete(id); risolvi(esito); };
            const scadenza = setTimeout(() => fine(null), ATTESA_MASSIMA_MS);
            inCorso.set(id, fine);
            lavoratore.postMessage({ id, strade: { sha256, url }, da: [da.lat, da.lng], a: [a.lat, a.lng], elementi });
        });
    } catch (e) {
        console.warn('[Percorsi]', e.message);
        return null;
    }
}
