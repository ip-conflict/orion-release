// Le strade del territorio per i percorsi: geometria e formato del file, calcolo in sala, poi territorio, scarico da un Overpass
// finto, file per i telefoni, permessi, caricamento a mano e percorso della squadra. Il server va avviato,
// senza strade già scaricate, come fa tests/batteria.mjs
// (ORION_STRADE_URL=http://127.0.0.1:3096/ e ORION_AGGIORNAMENTI_RETE_LOCALE=true).
//   ORION_URL=http://localhost:3010 ORION_ADMIN_PASSWORD=... node tests/percorsi.mjs

import 'dotenv/config';
import http from 'http';
import zlib from 'zlib';
import pg from 'pg';
import { accediConFetch } from './accesso-prova.mjs';
import { creaRaccolta, leggi, riassunto, scrivi } from '../src/formatoStrade.js';
import { apriStrade, CalcoloPercorso } from '../public/js/percorso-calcolo.js';
import { distanzaKm, riquadri, territorioCompleto, territorioValido } from '../src/territorio.js';

const BASE = (process.env.ORION_URL || 'http://localhost:3000').replace(/\/$/, '');
const CENTRO = [12.3, 46.1];
let falliti = 0;
const verifica = (descr, ok, dettaglio = '') => {
    console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${descr}${ok ? '' : ` -> ${typeof dettaglio === 'string' ? dettaglio : JSON.stringify(dettaglio)}`}`);
    if (!ok) falliti++;
};
const aspetta = (ms) => new Promise(r => setTimeout(r, ms));
const messaggioDi = (f) => { try { f(); return ''; } catch (e) { return e.message; } };
const poligono = (anello) => ({ tipo: 'poligono', geometria: { type: 'Polygon', coordinates: [anello] } });
const QUADRATO = [[12.2, 46], [12.4, 46], [12.4, 46.2], [12.2, 46.2], [12.2, 46]];

console.log('\nTerritorio');
verifica('senza scelta vale il cerchio di 30 km', territorioCompleto(null, CENTRO).raggio_km === 30);
verifica('senza centro non c\'è cerchio', territorioCompleto(null, null) === null);
verifica('il cerchio di 40 km va bene, di 41 no', !!territorioValido({ tipo: 'cerchio', raggio_km: 40 }).valore && !!territorioValido({ tipo: 'cerchio', raggio_km: 41 }).errore);
verifica('un quadrato va bene', !!territorioValido(poligono(QUADRATO)).valore);
verifica('i lati che si incrociano no', /incrociano/.test(territorioValido(poligono([[12, 46], [12.2, 46.2], [12.2, 46], [12, 46.2]])).errore));
verifica('un poligono troppo grande no', /grande/.test(territorioValido(poligono([[11, 45], [13, 45], [13, 47], [11, 47]])).errore));
const storti = [null, {}, { tipo: 'cerchio', raggio_km: '30' }, poligono('x'), poligono([[0, 0], null, [1, 1]]), poligono([[12, 46], [12.1, 46]])];
verifica('le forme storte sono rifiutate senza errori', storti.every(s => territorioValido(s).errore));
const quadrato = territorioCompleto(territorioValido(poligono(QUADRATO)).valore, null);
verifica('dentro la distanza è zero, fuori è in km', distanzaKm(quadrato, 12.3, 46.1) === 0 && Math.abs(distanzaKm(quadrato, 12.3, 45.9) - 11.13) < 0.05);
verifica('i riquadri coprono il cerchio', riquadri(territorioCompleto(null, CENTRO)).length > 20);

console.log('\nFormato del file');
const raccolta = creaRaccolta(quadrato);
const nodo = (id, lon, lat, tags) => ({ type: 'node', id, lon, lat, ...(tags ? { tags } : {}) });
const via = (id, nodes, tags) => ({ type: 'way', id, nodes, tags });
raccolta.aggiungi([
    nodo(1, 12.3, 46.1), nodo(2, 12.301, 46.1), nodo(3, 12.301, 46.101, { barrier: 'bollard' }), nodo(4, 12.3, 46.101), nodo(5, 13, 47), nodo(6, 13.1, 47),
    via(10, [1, 2], { highway: 'residential', name: 'Via Àncora', maxspeed: '50' }),
    via(11, [2, 3], { highway: 'primary', oneway: '-1' }),
    via(12, [3, 4], { highway: 'service', access: 'private' }),
    via(13, [4, 1], { highway: 'service', access: 'no' }),
    via(14, [4, 1], { highway: 'footway' }),
    via(15, [5, 6], { highway: 'primary' }),
    { type: 'relation', id: 20, tags: { type: 'restriction', restriction: 'no_left_turn' },
        members: [{ type: 'way', ref: 10, role: 'from' }, { type: 'node', ref: 2, role: 'via' }, { type: 'way', ref: 11, role: 'to' }] }
]);
const piccolo = scrivi(raccolta.strade(), { territorio: quadrato, generatoIl: new Date('2027-01-01T00:00:00Z') });
const letto = leggi(piccolo);
verifica('restano solo le strade per auto dentro il territorio', letto.vie.length === 3, letto.vie);
verifica('nome, velocità e data tornano', letto.nomi[letto.vie[0].nome] === 'Via Àncora' && letto.vie[0].velocita === 50 && letto.generatoIl.toISOString().startsWith('2027-01-01'));
const [da, a] = letto.vie[1].nodi.map(n => letto.nodi[n]);
verifica('il senso unico contrario è girato', letto.vie[1].segni === 1 && da[1] > a[1], letto.vie[1]);
verifica('la strada privata è segnata, il dissuasore pure', letto.vie[2].segni === 4 && letto.sbarrati.length === 1);
verifica('il divieto di svolta c\'è', letto.divieti.length === 1 && letto.divieti[0].solo === false);
verifica('il riassunto conta le strade', riassunto(letto).strade === 3 && riassunto(letto).collegate === 1);
verifica('un file qualunque è rifiutato', /non è un file/.test(messaggioDi(() => leggi(Buffer.from('ciao a tutti')))));
verifica('un file tagliato è rifiutato', /rovinato/.test(messaggioDi(() => leggi(piccolo.subarray(0, piccolo.length - 20)))));
const aperto = zlib.gunzipSync(piccolo.subarray(5));
verifica('un file accorciato e richiuso è rifiutato', !!messaggioDi(() => leggi(Buffer.concat([piccolo.subarray(0, 5), zlib.gzipSync(aperto.subarray(0, aperto.length - 3))]))));

console.log('\nCalcolo in sala');
const quartiere = creaRaccolta(quadrato);
const incrocio = (x, y) => y * 10 + x + 1;
const elementiQuartiere = [];
for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
    elementiQuartiere.push(nodo(incrocio(x, y), 12.3 + x * 0.005, 46.1 + y * 0.004));
    if (x) elementiQuartiere.push(via(1000 + incrocio(x, y), [incrocio(x - 1, y), incrocio(x, y)], { highway: 'residential' }));
    if (y) elementiQuartiere.push(via(2000 + incrocio(x, y), [incrocio(x, y - 1), incrocio(x, y)], { highway: 'residential' }));
}
quartiere.aggiungi(elementiQuartiere);
const inSala = new CalcoloPercorso(await apriStrade(new Uint8Array(scrivi(quartiere.strade(), { territorio: quadrato, generatoIl: new Date() }))));
const rettangolo = (id, tipo, o, s1, e, n) => ({ id, tipo, geometria: { type: 'Polygon', coordinates: [[[o, s1], [e, s1], [e, n], [o, n], [o, s1]]] } });
const OVEST = [46.108, 12.3], EST = [46.108, 12.32];
const percorsoCon = (...zone) => inSala.calcola(OVEST, EST, zone);
const chiusa = { id: 1, tipo: 'strada_chiusa', geometria: { type: 'LineString', coordinates: [[12.305, 46.108], [12.31, 46.108]] } };
const muro = rettangolo(2, 'zona_interdetta', 12.311, 46.09, 12.314, 46.13);
const dritto = percorsoCon(), giro = percorsoCon(chiusa);
verifica('senza chiusure va dritto', dritto.esito === 'trovato' && Math.abs(dritto.metri - 1544) < 5 && !dritto.evita.length && !dritto.diretta.length, dritto.metri);
verifica('la strada chiusa si aggira e resta la diretta da confrontare', giro.metri > dritto.metri + 800 && giro.evita[0]?.id === 1 && giro.diretta.length === dritto.punti.length, giro);
verifica('se la zona interdetta taglia tutto lo dice', percorsoCon(muro).esito === 'nessuna_strada' && percorsoCon(muro).bloccano[0]?.id === 2);
verifica('il pericolo senza alternativa si attraversa con avviso', percorsoCon({ ...muro, tipo: 'pericolo_frana' }).attraversa?.[0]?.id === 2);
verifica('il pericolo con alternativa si evita', percorsoCon(rettangolo(3, 'pericolo_alluvione', 12.311, 46.106, 12.314, 46.11)).evita?.[0]?.id === 3);
verifica('arrivare dentro una zona interdetta si può, ma si dice', percorsoCon(rettangolo(4, 'zona_interdetta', 12.318, 46.106, 12.322, 46.11)).attraversa?.[0]?.id === 4);
verifica('lontano dalle strade non inventa', inSala.calcola([46.3, 12.6], EST, []).esito === 'senza_strade_vicine');
verifica('un file rovinato non si apre', await apriStrade(new Uint8Array(piccolo.subarray(0, piccolo.length - 20))).then(() => false, () => true));

let risposte = 'griglia';
let chieste = 0;
const overpass = http.createServer((req, res) => {
    let corpo = '';
    req.on('data', d => { corpo += d; });
    req.on('end', () => {
        chieste++;
        if (risposte === 'vuoto') return res.end(JSON.stringify({ elements: [] }));
        const [sud, ovest, nord, est] = new URLSearchParams(corpo).get('data').match(/bbox:([^\]]+)/)[1].split(',').map(Number);
        const id = (y, x) => y * 100000 + x;
        const elements = [];
        for (let y = Math.floor(sud * 100); y <= Math.ceil(nord * 100); y++) {
            for (let x = Math.floor(ovest * 100); x <= Math.ceil(est * 100); x++) {
                elements.push(nodo(id(y, x), x / 100, y / 100));
                if (y > Math.floor(sud * 100)) elements.push(via(1e10 + id(y, x), [id(y - 1, x), id(y, x)], { highway: 'residential', name: 'Via Prova' }));
                if (x > Math.floor(ovest * 100)) elements.push(via(2e10 + id(y, x), [id(y, x - 1), id(y, x)], { highway: 'tertiary' }));
            }
        }
        res.setHeader('Content-Encoding', 'gzip');
        res.end(zlib.gzipSync(JSON.stringify({ elements })));
    });
});
await new Promise(r => overpass.listen(3096, '127.0.0.1', r));

console.log('\nServer');
const pool = new pg.Pool({
    host: process.env.DB_HOST, port: process.env.DB_PORT, user: process.env.DB_USER,
    password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE
});
const CHIAVI = ['percorsi_enabled', 'guida_enabled', 'percorsi_territorio', 'map_center_lat', 'map_center_lon'];
const salvate = (await pool.query('SELECT setting_key, setting_value FROM branding_settings WHERE setting_key = ANY($1)', [CHIAVI])).rows;
const admin = (await accediConFetch(BASE, process.env.ORION_ADMIN_USER || 'admin', process.env.ORION_ADMIN_PASSWORD)).token;
const chiama = async (percorso, { method = 'GET', body, grezzo } = {}) => {
    const r = await fetch(BASE + percorso, {
        method, body: grezzo ?? (body ? JSON.stringify(body) : undefined),
        headers: { Authorization: `Bearer ${admin}`, ...(grezzo ? { 'Content-Type': 'application/octet-stream' } : body ? { 'Content-Type': 'application/json' } : {}) }
    });
    return { stato: r.status, corpo: await r.json().catch(() => null) };
};
const imposta = (body) => chiama('/api/branding/settings', { method: 'PUT', body });
async function finito() {
    for (let i = 0; i < 120; i++) {
        const { corpo } = await chiama('/api/mappa/strade');
        if (!corpo.in_corso) return corpo;
        await aspetta(500);
    }
    throw new Error('Lo scarico non finisce.');
}

let emergenzaAperta = null;
let squadra = null;
try {
    await imposta({ percorsi_enabled: false, guida_enabled: true, map_center_lat: CENTRO[1], map_center_lon: CENTRO[0] });
    verifica('a modulo spento non si aggiorna', (await chiama('/api/mappa/strade/aggiorna', { method: 'POST' })).stato === 409);
    const capacita = async () => (await chiama('/api/app/contesto')).corpo.capacita;
    verifica('senza i percorsi la guida non si offre', !(await capacita()).includes('guida'));
    verifica('l\'interruttore si salva', (await imposta({ percorsi_enabled: true })).stato === 200);
    verifica('il contesto dell\'app ha la capacità', (await capacita()).includes('percorsi'));
    verifica('con i percorsi accesi la guida si offre', (await capacita()).includes('guida'));
    await imposta({ guida_enabled: false });
    verifica('la guida si spegne da sola', !(await capacita()).includes('guida') && (await capacita()).includes('percorsi'));
    verifica('un territorio troppo grande è rifiutato', (await chiama('/api/mappa/strade/territorio', { method: 'PUT', body: { tipo: 'cerchio', raggio_km: 60 } })).stato === 400);
    await chiama('/api/mappa/strade/territorio', { method: 'PUT', body: { tipo: 'cerchio', raggio_km: 10 } });
    const primo = await finito();
    verifica('salvato il territorio, le strade arrivano', primo.presente && primo.strade > 0 && !primo.da_aggiornare && chieste > 0, primo);

    const auth = { Authorization: `Bearer ${admin}` };
    const intero = await fetch(`${BASE}/api/mappa/strade/file`, { headers: auth });
    const byte = Buffer.from(await intero.arrayBuffer());
    verifica('il file si scarica e si apre', byte.length === primo.byte && leggi(byte).vie.length === primo.strade);
    verifica('l\'ETag è l\'impronta', intero.headers.get('etag') === `"${primo.sha256}"`);
    const resto = await fetch(`${BASE}/api/mappa/strade/file`, { headers: { ...auth, Range: 'bytes=10-', 'If-Range': `"${primo.sha256}"` } });
    verifica('lo scarico si riprende da metà', resto.status === 206 && Buffer.from(await resto.arrayBuffer()).equals(byte.subarray(10)));
    const altra = await fetch(`${BASE}/api/mappa/strade/file`, { headers: { ...auth, Range: 'bytes=10-', 'If-Range': '"altra"' } });
    verifica('se il file è cambiato riparte da capo', altra.status === 200);
    await altra.body?.cancel();
    verifica('senza accesso niente file', (await fetch(`${BASE}/api/mappa/strade/file`)).status === 401);

    risposte = 'vuoto';
    await chiama('/api/mappa/strade/aggiorna', { method: 'POST' });
    const dopo = await finito();
    verifica('uno scarico vuoto non toglie le strade di prima', dopo.sha256 === primo.sha256 && !!dopo.errore, dopo);

    verifica('un file rovinato caricato a mano è rifiutato', (await chiama('/api/mappa/strade/file', { method: 'POST', grezzo: Buffer.from('non sono strade') })).stato === 400);
    const caricato = await chiama('/api/mappa/strade/file', { method: 'POST', grezzo: piccolo });
    verifica('un file buono caricato a mano si pubblica', caricato.stato === 200 && caricato.corpo.origine === 'caricato' && caricato.corpo.strade === 3, caricato);
    verifica('e non viene subito riscaricato sopra', caricato.corpo.da_aggiornare === false);

    console.log('\nPercorso della squadra');
    await imposta({ percorsi_enabled: true });
    const iosono = (await chiama('/api/app/contesto')).corpo.utente.username;
    if (!(await chiama('/api/emergencies/status')).corpo.active) {
        emergenzaAperta = (await chiama('/api/emergencies/open', { method: 'POST', body: { external_code: 'PERCORSI-PROVA' } })).corpo.emergency.id;
    }
    for (const nome_radio of ['Zulu', 'Yankee', 'X-ray', 'Whiskey']) {
        const r = await chiama('/api/squadre', { method: 'POST', body: { nome_radio, nome: 'Percorsi', membri: [{ username: iosono }] } });
        if (r.stato === 201) { squadra = r.corpo.squadraId; break; }
    }
    const segnalazione = async (title) => (await chiama('/api/reports', { method: 'POST', body: { title, latitude: 46.11, longitude: 12.31 } })).corpo.id;
    const prima = await segnalazione('Percorsi: prima');
    const assegna = (id) => chiama(`/api/reports/${id}/teams`, { method: 'POST', body: { teamId: squadra } });
    const manda = (inPiu = {}) => chiama(`/api/squadre/${squadra}/percorso`, {
        method: 'PUT', body: { segnalazione_id: prima, linea: [[12.3, 46.1], [12.3051234567, 46.105], [12.31, 46.11]], metri: 1500, secondi: 180, navigatore: 'google', ...inPiu }
    });
    const visto = async () => (await chiama(`/api/squadre/${squadra}/percorso`)).corpo.percorso;
    const righe = async () => (await pool.query('SELECT count(*)::int AS n FROM percorsi_squadre')).rows[0].n;
    verifica('senza assegnazione il percorso è rifiutato', (await manda()).stato === 409);
    await assegna(prima);
    verifica('chi è nella squadra lo manda', (await manda()).stato === 200);
    const arrivato = await visto();
    verifica('la sala lo legge, arrotondato al metro', arrivato?.metri === 1500 && arrivato.linea[1][0] === 12.30512 && !!arrivato.scelto_da, arrivato);
    await manda({ metri: 9, eta_ms: 600000 });
    verifica('uno più vecchio non copre quello nuovo', (await visto()).metri === 1500);
    const storti = [{ linea: [[12, 46]] }, { linea: 'x' }, { linea: [[12, 46], [200, 46]] }, { linea: [[12, 46], ['a', 1]] }, { metri: -1 }, { navigatore: 'altro' }, { evita: ['1; DROP'] },
        { linea: Array.from({ length: 1501 }, () => [12, 46]) }];
    verifica('i percorsi storti sono rifiutati', (await Promise.all(storti.map(manda))).every(r => r.stato === 400));
    await chiama(`/api/reports/${prima}/coordinates`, { method: 'PUT', body: { latitude: 46.12, longitude: 12.32 } });
    verifica('se la segnalazione si sposta il percorso si cancella', await righe() === 0);
    await manda();
    await chiama(`/api/reports/${prima}/teams/${squadra}/stato`, { method: 'POST', body: { stato: 'sul_posto' } });
    verifica('arrivata sul posto, il percorso si cancella', await righe() === 0);
    verifica('e non se ne accettano altri', (await manda()).stato === 409);
    await chiama(`/api/reports/${prima}/teams/${squadra}/stato`, { method: 'POST', body: { stato: 'partita' } });
    await manda();
    await chiama(`/api/reports/${prima}/teams/${squadra}`, { method: 'DELETE' });
    verifica('tolta la squadra, il percorso si cancella', await righe() === 0);
    await assegna(prima);
    await manda();
    await chiama(`/api/reports/${prima}`, { method: 'PUT', body: { status: 'Closed' } });
    verifica('chiusa la segnalazione, il percorso si cancella', await righe() === 0);
    if (emergenzaAperta) {
        const seconda = await segnalazione('Percorsi: seconda');
        await assegna(seconda);
        await manda({ segnalazione_id: seconda });
        const cera = await righe() === 1;
        await chiama('/api/emergencies/close', { method: 'POST', body: {} });
        emergenzaAperta = null;
        verifica('chiusa l\'emergenza, il percorso si cancella', cera && await righe() === 0);
    }
} finally {
    if (emergenzaAperta) await chiama('/api/emergencies/close', { method: 'POST', body: {} });
    if (squadra) await chiama(`/api/squadre/${squadra}`, { method: 'DELETE' });
    await pool.query('DELETE FROM branding_settings WHERE setting_key = ANY($1)', [CHIAVI]);
    for (const { setting_key, setting_value } of salvate) {
        await pool.query('INSERT INTO branding_settings (setting_key, setting_value, updated_at) VALUES ($1, $2, NOW())', [setting_key, setting_value]);
    }
    await pool.end();
    overpass.close();
}

console.log(falliti === 0 ? '\nPercorsi: tutto a posto\n' : `\nPercorsi: ${falliti} verifiche fallite\n`);
process.exit(falliti === 0 ? 0 : 1);
