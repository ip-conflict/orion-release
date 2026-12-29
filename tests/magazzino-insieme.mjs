// Magazzino con più richieste nello stesso momento, e rientri e movimenti ripetuti con la stessa Idempotency-Key.
// Accende il magazzino e lo rimette com'era; crea due volontari e dei beni di prova: va lanciata su un'istanza di collaudo.
//   ORION_URL=http://localhost:3010 ORION_ADMIN_PASSWORD=... node tests/magazzino-insieme.mjs

import 'dotenv/config';
import { accediConFetch } from './accesso-prova.mjs';

const BASE = (process.env.ORION_URL || 'http://localhost:3000').replace(/\/$/, '');
let falliti = 0;
const verifica = (descr, ok, dettaglio = '') => {
    console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${descr}${ok ? '' : ` -> ${typeof dettaglio === 'string' ? dettaglio : JSON.stringify(dettaglio)}`}`);
    if (!ok) falliti++;
};
const chiama = async (percorso, { method = 'GET', body, token, chiave } = {}) => {
    const r = await fetch(BASE + percorso, {
        method, body: body ? JSON.stringify(body) : undefined,
        headers: {
            ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(chiave ? { 'Idempotency-Key': chiave } : {})
        }
    });
    return { stato: r.status, ripetuta: r.headers.get('idempotent-replayed') === 'true', corpo: await r.json().catch(() => null) };
};

console.log('\nMagazzino: richieste insieme e ripetute');
const token = (await accediConFetch(BASE, process.env.ORION_ADMIN_USER || 'admin', process.env.ORION_ADMIN_PASSWORD)).token;
const suffisso = Date.now().toString().slice(-6);
const magazzinoPrima = (await chiama('/api/branding/settings/full', { token })).corpo?.magazzino_enabled ?? 'false';
const persone = [];
const beni = [];
const nuovoBene = async (nome, quantita) => {
    const r = await chiama('/api/magazzino/beni', { method: 'POST', token, body: {
        tipo: 'dpi', gestione: 'quantita', denominazione: `${nome} ${suffisso}`, taglia: 'M', unita_misura: 'pz', quantita_totale: quantita } });
    beni.push(r.corpo.id);
    return r.corpo.id;
};
const giacenza = async (id) => Number((await chiama(`/api/magazzino/beni/${id}`, { token })).corpo?.in_magazzino);
const consegna = (persona, righe, chiave) => chiama('/api/magazzino/consegna', { method: 'POST', token, chiave, body: { destinatario: { tipo: 'persona', id: persona }, righe } });
const rientro = (persona, righe, chiave) => chiama('/api/magazzino/rientro', { method: 'POST', token, chiave, body: { da: { tipo: 'persona', id: persona }, righe } });
const riusciti = (esiti) => esiti.filter(e => e.stato === 201).length;

try {
    await chiama('/api/branding/settings', { method: 'PUT', token, body: { magazzino_enabled: 'true' } });
    for (const nome of ['Gino', 'Pina']) persone.push((await chiama('/api/users', { method: 'POST', token, body: { nome, cognome: `Insieme${suffisso}`, role: 'volontario' } })).corpo.id);
    const [gino, pina] = persone;

    const guanti = await nuovoBene('Guanti', 3);
    const consegne = await Promise.all(Array.from({ length: 8 }, (_, i) => consegna(i % 2 ? gino : pina, [{ bene_id: guanti, quantita: 1 }])));
    verifica('otto consegne insieme di tre pezzi: ne passano tre, le altre si rifiutano', riusciti(consegne) === 3 && consegne.every(e => [201, 400].includes(e.stato)), consegne.map(e => e.stato));
    verifica('e la giacenza resta a zero, mai sotto', await giacenza(guanti) === 0, await giacenza(guanti));

    const torce = await nuovoBene('Torce', 2);
    await consegna(gino, [{ bene_id: torce, quantita: 2 }]);
    const rientri = await Promise.all(Array.from({ length: 5 }, () => rientro(gino, [{ bene_id: torce, quantita: 2 }])));
    verifica('cinque rientri insieme delle stesse due torce: ne vale uno', riusciti(rientri) === 1 && await giacenza(torce) === 2, { stati: rientri.map(e => e.stato), giacenza: await giacenza(torce) });

    const corde = await nuovoBene('Corde', 20);
    const incrociate = await Promise.all(Array.from({ length: 10 }, (_, i) => {
        const righe = [{ bene_id: torce, quantita: 1 }, { bene_id: corde, quantita: 1 }];
        return consegna(i % 2 ? gino : pina, i % 2 ? righe : righe.reverse());
    }));
    verifica('le stesse cose in ordine opposto non si bloccano a vicenda', riusciti(incrociate) === 2 && incrociate.every(e => e.stato !== 500), incrociate.map(e => e.stato));
    verifica('e chi non passa non lascia mezza consegna', await giacenza(torce) === 0 && await giacenza(corde) === 18, [await giacenza(torce), await giacenza(corde)]);

    const caschi = await nuovoBene('Caschi', 5);
    await consegna(gino, [{ bene_id: caschi, quantita: 4 }]);
    const chiave = `rientro-${suffisso}`;
    const primo = await rientro(gino, [{ bene_id: caschi, quantita: 1, resto: 'in_carico' }], chiave);
    const secondo = await rientro(gino, [{ bene_id: caschi, quantita: 1, resto: 'in_carico' }], chiave);
    verifica('un rientro rimandato con la stessa chiave dà la stessa risposta', primo.stato === 201 && secondo.stato === 201 && secondo.ripetuta && secondo.corpo?.registrati?.[0]?.movimento_id === primo.corpo?.registrati?.[0]?.movimento_id, { primo, secondo });
    verifica('e conta una volta', await giacenza(caschi) === 2, await giacenza(caschi));
    verifica('la stessa chiave per un rientro diverso -> 422', (await rientro(gino, [{ bene_id: caschi, quantita: 2, resto: 'in_carico' }], chiave)).stato === 422);
    const insieme = await Promise.all([1, 2, 3].map(() => rientro(gino, [{ bene_id: caschi, quantita: 1, resto: 'in_carico' }], `insieme-${suffisso}`)));
    verifica('mandato tre volte nello stesso momento conta una volta', riusciti(insieme) === 3 && await giacenza(caschi) === 3, { stati: insieme.map(e => e.stato), giacenza: await giacenza(caschi) });
    const carico = () => chiama('/api/magazzino/movimenti', { method: 'POST', token, chiave: `carico-${suffisso}`, body: { bene_id: caschi, tipo: 'carico', quantita: 1, note: 'prova' } });
    const caricati = [await carico(), await carico()];
    verifica('anche un movimento ripetuto conta una volta', caricati[1].ripetuta && await giacenza(caschi) === 4, caricati);
} catch (e) {
    verifica('prova completata', false, e.stack);
} finally {
    for (const id of persone) await chiama(`/api/users/${id}`, { method: 'DELETE', token, body: { beni: beni.map(bene_id => ({ bene_id, decisione: 'rientrata' })) } });
    for (const id of beni) {
        const quantita = await giacenza(id);
        if (quantita > 0) await chiama('/api/magazzino/movimenti', { method: 'POST', token, body: { bene_id: id, tipo: 'dismissione', quantita, note: 'pulizia del collaudo' } });
    }
    await chiama('/api/branding/settings', { method: 'PUT', token, body: { magazzino_enabled: magazzinoPrima } });
}

console.log(falliti ? `\n${falliti} prove fallite.` : '\nTutte le prove superate.');
process.exit(falliti ? 1 : 0);
