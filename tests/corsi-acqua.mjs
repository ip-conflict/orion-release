// Livello dei fiumi: lettura degli XML di ARPAV, stazioni scelte, soglie, avvisi, diario di sala. Apre e chiude un'emergenza sua.
//   ORION_FIUMI_URL=http://127.0.0.1:3093 node src/server.js
//   ORION_URL=http://localhost:3010 ORION_ADMIN_PASSWORD=... node tests/corsi-acqua.mjs

import 'dotenv/config';
import { accediConFetch } from './accesso-prova.mjs';
import { PIENA, fileElenco, fileStazione, ogniDieciMinuti, servi } from './arpav-finto.mjs';
import { fiumeDi, istanteArpav, leggiElenco, leggiStazione } from '../src/idrometriArpav.js';
import { calibra, perOra } from '../src/previsioneMonte.js';
import { novita, valuta } from '../src/statoCorsi.js';

const BASE = (process.env.ORION_URL || 'http://localhost:3000').replace(/\/$/, '');
const PORTA = Number(new URL(process.env.ORION_FIUMI_URL || 'http://127.0.0.1:3093').port);

let falliti = 0;
const verifica = (descr, ok, dettaglio = '') => {
    console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${descr}${ok ? '' : ` -> ${typeof dettaglio === 'string' ? dettaglio : JSON.stringify(dettaglio)}`}`);
    if (!ok) falliti++;
};
const chiama = async (percorso, { method = 'GET', body, token } = {}) => {
    const r = await fetch(BASE + percorso, {
        method, body: body ? JSON.stringify(body) : undefined,
        headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }
    });
    return { stato: r.status, corpo: await r.json().catch(() => null) };
};

console.log("\nCorsi d'acqua: lettura dei file");
verifica("gli orari di ARPAV sono in ora solare anche d'estate", istanteArpav('202607011200').toISOString() === '2026-07-01T11:00:00.000Z');
verifica('la mezzanotte è del giorno giusto', istanteArpav('202701010000').toISOString() === '2026-12-31T23:00:00.000Z');
verifica('un istante storto non è una data', istanteArpav('2026') === null && istanteArpav(null) === null);
const elenco = leggiElenco(fileElenco().toString('latin1'));
verifica("dall'elenco si leggono nome, quota e coordinate", elenco.length === 10 && elenco.find(s => s.codice === '277')?.quota === 363, elenco[0]);
verifica('il fiume si ricava dal nome', fiumeDi('Cordevole ad Agordo') === 'Cordevole' && fiumeDi('Cordevole di Visdende a Cima Canale') === 'Cordevole di Visdende');
const adesso = Date.now();
const t = (minutiFa) => Math.floor(adesso / 600000) * 600000 - minutiFa * 60000;
const buco = leggiStazione(fileStazione(287, { livelli: [[t(20), 5.1], [t(10), null], [t(0), 5.6]] }).toString('latin1'), '287');
verifica('una misura mancante non diventa zero', buco.misure.length === 2 && buco.misure.every(m => m.livello > 5), buco.misure);
verifica('le soglie di ARPAV dal file', buco.soglie.livello?.join() === '5.5,6.5,7', buco.soglie);
verifica('le soglie della Regione in portata', leggiStazione(fileStazione(271, { livelli: [[t(0), 1]] }).toString('latin1'), '271').soglie.portata?.[0] === 1000);
const rifiutato = (f) => { try { f(); return false; } catch { return true; } };
verifica("una pagina d'errore al posto dell'XML è rifiutata", rifiutato(() => leggiElenco('<html>')) && rifiutato(() => leggiStazione('<html>', '277')));
verifica("il file di un'altra stazione è rifiutato", rifiutato(() => leggiStazione(fileStazione(277, {}).toString('latin1'), '634')));

console.log("\nCorsi d'acqua: stato e avvisi");
const base = { attenzione: 1.8, allarme: 2.5, salita_cm: null, soglie_fonte: {}, ogni_minuti: 10, avvisato: {} };
const misure = (coppie) => coppie.map(([q, livello, portata = null]) => ({ istante: new Date(q), livello, portata }));
const prova = (coppie, st = {}) => { const s = { ...base, ...st }; const v = valuta(misure(coppie), s, adesso); return { v, ...novita(v, s, adesso) }; };
let e = prova([[t(20), 1.7], [t(10), 1.75], [t(0), 1.85]]);
verifica('una sola misura sopra colora ma non avvisa', e.v.stato === 'attenzione' && e.fatti.length === 0, e);
e = prova([[t(20), 1.7], [t(10), 1.85], [t(0), 1.9]]);
verifica('due misure di seguito avvisano', e.fatti.join() === 'attenzione' && e.avvisato.grado === 1, e);
verifica('lo stesso superamento non si ripete', prova([[t(10), 1.9], [t(0), 1.95]], { avvisato: e.avvisato }).fatti.length === 0);
verifica('dalla attenzione si passa a allarme', prova([[t(10), 2.6], [t(0), 2.7]], { avvisato: e.avvisato }).fatti.join() === 'allarme');
verifica('un centimetro sotto non è ancora un rientro', prova([[t(10), 1.8], [t(0), 1.79]], { avvisato: e.avvisato }).avvisato.grado === 1);
verifica('scesa davvero, è rientrata', prova([[t(10), 1.7], [t(0), 1.7]], { avvisato: e.avvisato }).fatti.join() === 'rientro');
e = prova([[t(200), 1.9], [t(190), 2.0]]);
verifica('i dati fermi non avvisano e si dicono fermi', e.v.stato === 'ferma' && e.fatti.length === 0, e);
verifica('senza soglie non è mai "sotto soglia"', prova([[t(10), 1], [t(0), 1]], { attenzione: null, allarme: null }).v.stato === 'senza_soglia');
verifica('sotto lo zero della stazione si legge lo stesso', prova([[t(10), -0.4], [t(0), -0.38]], { attenzione: -0.39, allarme: null }).v.stato === 'attenzione');
e = prova([[t(60), 1, 500], [t(10), 1, 1010], [t(0), 1, 1020]], { attenzione: null, allarme: null, soglie_fonte: { portata: [1000, 1500, 2000] } });
verifica('la soglia ufficiale in portata avvisa', e.fatti.join() === 'attenzione', e);
verifica('se poi la portata manca non è un rientro', prova([[t(10), 1], [t(0), 1]], { attenzione: null, allarme: null, soglie_fonte: { portata: [1000, 1500, 2000] }, avvisato: e.avvisato }).fatti.length === 0);
verifica('senza portata quella soglia non vale', prova([[t(10), 1], [t(0), 1]], { attenzione: null, allarme: null, soglie_fonte: { portata: [1000, 1500, 2000] } }).v.stato === 'senza_soglia');
e = prova(ogniDieciMinuti(PIENA[277].slice(0, 17)), { salita_cm: 50 });
verifica('la salita rapida della piena del 20 dicembre', e.fatti.join() === 'salita' && e.v.salita_cm >= 50, e);
verifica('e non si ripete a ogni misura', prova(ogniDieciMinuti(PIENA[277].slice(0, 17)), { salita_cm: 50, avvisato: e.avvisato }).fatti.length === 0);
verifica('una piena vera non è presa per un salto', PIENA[277].every((_, i) => i < 1 || prova(ogniDieciMinuti(PIENA[277].slice(0, i + 1))).v.salto_il === null));
e = prova(PIENA[66].map((v, i) => [t(60 * (PIENA[66].length - 1 - i)), v]), { attenzione: null, allarme: null, ogni_minuti: 60 });
verifica('il salto del Sonna è un dato da verificare', e.fatti.join() === 'salto', e);
e = prova([[t(20), 0.5], [t(10), 2.9], [t(0), 2.95]]);
verifica("un salto in su oltre l'allarme si dice, non si tace", e.fatti.includes('allarme') && !!e.v.salto_il, e);

const stime = (coppie, st) => prova(coppie, st).v.stime;
let s = stime([[t(60), 1.0], [t(10), 1.35], [t(0), 1.4]]);
verifica('a questo ritmo la soglia è a un\'ora', s.length === 1 && s[0].quale === 'attenzione' && Math.abs(s[0].alle - t(-60)) < 1000, s);
verifica('la stima non avvisa nessuno', prova([[t(60), 1.0], [t(10), 1.35], [t(0), 1.4]]).fatti.length === 0);
const due = (giorniPrima, ultime) => [...Array.from({ length: 44 }, (_, i) => [t(60 * (48 - i)), giorniPrima]), ...ultime];
const SALE = [[t(60), 1.0], [t(10), 1.35], [t(0), 1.4]];
verifica('chi supera il massimo di due giorni ha più probabilità di un livello già visto', stime(due(0.9, SALE))[0].probabilita === 65 && stime(due(1.6, SALE))[0].probabilita === 30 && stime(SALE)[0].probabilita === 45);
verifica('oltre due ore non si stima', stime([[t(60), 1.0], [t(0), 1.1]]).length === 0);
verifica('se è stabile, scende, è fermo o ha fatto un salto non si stima', [[[t(60), 1.78], [t(0), 1.79]], [[t(60), 1.7], [t(0), 1.5]], [[t(260), 1.0], [t(200), 1.4]], [[t(60), 0.2], [t(10), 0.3], [t(0), 1.6]]].every(c => stime(c).length === 0));
s = stime([[t(60), 1.5], [t(10), 1.85], [t(0), 1.9]]);
verifica("passata l'attenzione si stima l'allarme", s.length === 1 && s[0].quale === 'allarme', s);

console.log("\nCorsi d'acqua: previsione da monte");
// Quattro piene finte; la valle le ripete due ore dopo, più basse, e sale e scende anche per conto suo.
const ORA0 = Math.floor(adesso / 3600000) - 400;
const onda = (h, centro, alta) => alta * Math.exp(-(((h - centro) / 4) ** 2));
const PIENE = [[60, 1.2], [140, 2], [230, 0.8], [320, 1.6]];
const serieMonte = new Map(Array.from({ length: 400 }, (_, h) => [ORA0 + h, PIENE.reduce((s, [c, a]) => s + onda(h, c, a), 0)]));
const serieValle = new Map(Array.from({ length: 400 }, (_, h) => [ORA0 + h, 0.8 * PIENE.reduce((s, [c, a]) => s + onda(h, c + 2, a), 0) + 0.01 * Math.sin(h)]));
const imparato = calibra(serieValle, serieMonte);
verifica('da quattro piene impara che il monte anticipa la valle', imparato.piene === 4 && imparato.guadagno > 0.5 && imparato.modello.ore[1].monte > 0, imparato);
verifica('con una piena sola non si fida', calibra(new Map([...serieValle].slice(0, 100)), new Map([...serieMonte].slice(0, 100))).modello === null);
const aCaso = new Map([...serieMonte].map(([h], i) => [h, 0.3 * Math.sin(i * 1.7) + 0.2 * Math.cos(i * 0.9)]));
verifica("una stazione che non c'entra non si usa", calibra(serieValle, aCaso).modello === null);
verifica("da misure ogni dieci minuti si prende quella dell'ora intera", perOra(misure([[3600000, 1], [3600000 + 600000, 2], [7200000 - 600000, 3]])).get(1) === 1);
const conMonte = (ultimeMonte) => ({ monte: { codice: '1', modello: { ore: [{ ritardo: 1, sua: 0, monte: 1 }, { ritardo: 2, sua: 0, monte: 1 }], rapporti: [0.5, 0.85, 1, 1.2] }, misure: misure(ultimeMonte) } });
e = prova([[t(120), 1.4], [t(60), 1.4], [t(0), 1.4]], conMonte([[t(120), 1], [t(60), 1.1], [t(0), 1.8]]));
verifica('vede arrivare la piena anche se a valle il fiume è ancora fermo', e.v.stime[0]?.quale === 'attenzione' && e.v.stime[0].probabilita === 90 && e.fatti.length === 0, e);
e = prova([[t(120), 1.4], [t(60), 1.4], [t(0), 1.4]], conMonte([[t(120), 1], [t(60), 1], [t(0), 1.5]]));
verifica('la probabilità conta quanto spesso la salita vera è bastata', e.v.stime[0]?.probabilita === 75, e.v.stime);
e = prova([[t(60), 1.0], [t(10), 1.35], [t(0), 1.4]], conMonte([[t(300), 1], [t(240), 1]]));
verifica('se a monte mancano le misure resta la sola salita', e.v.previsione === null && e.v.stime[0].probabilita === 45, e.v);

console.log("\nCorsi d'acqua: server");
const fonte = await servi(PORTA);
const admin = (await accediConFetch(BASE, process.env.ORION_ADMIN_USER || 'admin', process.env.ORION_ADMIN_PASSWORD)).token;
const acceso = (v) => chiama('/api/branding/settings', { method: 'PUT', token: admin, body: { corsi_enabled: v } });
const salva = (stazioni, origine = 'piano comunale') => chiama('/api/corsi-acqua/stazioni', { method: 'PUT', token: admin, body: { stazioni, soglie_origine: origine } });
const leggi = () => chiama('/api/corsi-acqua', { token: admin });
const controlla = () => chiama('/api/corsi-acqua/controlla', { method: 'POST', token: admin });
const avvisi = async () => { const c = (await chiama('/api/notifiche', { token: admin })).corpo; return (c?.notifiche || c || []).filter(n => n.tipo === 'corsi_acqua'); };
const stazione = (codice, altro = {}) => ({ codice, nome: '', attenzione: null, allarme: null, salita_cm: null, avvisi: 'sempre', ...altro });
const MAS = stazione('277', { nome: 'Cordevole, Ponte Mas', attenzione: 1.8, allarme: 2.5 });
const MUSS = stazione('634', { nome: 'Cordevole, Sass Muss', attenzione: 1.7, allarme: 2.2 });
const prima = (await chiama('/api/corsi-acqua/impostazioni', { token: admin })).corpo;
let aperta = false;
try {
    if ((await chiama('/api/emergencies/status', { token: admin })).corpo?.active) throw new Error("c'è un'emergenza in corso, la prova ne apre una sua");
    await acceso('false');
    verifica('spento non dice niente', JSON.stringify((await leggi()).corpo) === '{"attivo":false}');
    fonte.stato.richieste.length = 0;
    await controlla();
    verifica('spento non chiede niente ad ARPAV', fonte.stato.richieste.length === 0, fonte.stato.richieste);
    await acceso('true');
    await salva([]);

    let r = await chiama('/api/corsi-acqua/catalogo', { token: admin });
    verifica('il catalogo per scegliere', r.corpo?.stazioni?.length === 10, r);
    verifica('senza accesso niente', (await chiama('/api/corsi-acqua')).stato === 401 || (await chiama('/api/corsi-acqua')).stato === 403);
    for (const [descr, s] of [
        ['una stazione inventata', [stazione('99999')]], ['un codice che non è testo', [stazione({ a: 1 })]], ['allarme sotto attenzione', [stazione('277', { attenzione: 2, allarme: 1 })]],
        ['una soglia che non è un numero', [stazione('277', { attenzione: '1; DROP' })]], ['un avviso inventato', [stazione('277', { avvisi: 'forse' })]],
        ['una salita di un centimetro', [stazione('277', { salita_cm: 1 })]], ['la stessa stazione due volte', [MAS, MAS]], ['un nome troppo lungo', [stazione('277', { nome: 'x'.repeat(61) })]], ['una voce vuota', [null]]
    ]) {
        r = await salva(s);
        verifica(`rifiuta ${descr}`, r.stato === 400, r);
    }
    verifica("rifiuta un'origine troppo lunga", (await salva([], 'x'.repeat(201))).stato === 400);

    const quanti = (await avvisi()).length;
    fonte.stato.richieste.length = 0;
    r = await salva([MAS, MUSS, stazione('686', { attenzione: 1.2, avvisi: 'mai' }), stazione('649', { avvisi: 'emergenza', attenzione: 0.4 }), stazione('271')]);
    verifica('le stazioni si salvano e si leggono subito', r.stato === 200 && r.corpo.scelte.length === 5 && !r.corpo.stato.errore, r);
    verifica('ad ARPAV si chiedono le stazioni scelte e quelle a monte', fonte.stato.richieste.length === 11 && ['0277', '0684', '0651'].every(c => fonte.stato.richieste.includes(`/${c}.xml`)), fonte.stato.richieste);
    verifica('una a monte che non risponde non è un errore', !r.corpo.stato.errore && r.corpo.scelte.find(s => s.codice === '277').a_monte.join() === '649,684' && r.corpo.scelte.find(s => s.codice === '277').previsione_da === null);
    r = await leggi();
    const di = (nome) => r.corpo.stazioni.find(s => s.nome === nome);
    verifica('Ponte Mas sopra attenzione, in salita', di('Cordevole, Ponte Mas')?.stato === 'attenzione' && di('Cordevole, Ponte Mas').livello === 2.09 && di('Cordevole, Ponte Mas').tendenza === 'su', r.corpo.stazioni[0]);
    verifica('Mis sotto soglia e Belluno con le soglie ufficiali', di('Mis a Gena (Sospirolo)')?.stato === 'sotto' && di('Piave a Belluno Ponte Vittoria')?.stato === 'sotto' && di('Piave a Belluno Ponte Vittoria').portata === 293);
    verifica("l'origine delle soglie", r.corpo.soglie_origine === 'piano comunale');
    const nuovi = (await avvisi()).slice(0, (await avvisi()).length - quanti);
    verifica('un avviso solo per le due stazioni dello stesso fiume', nuovi.length === 1 && nuovi[0].titolo === 'Cordevole sopra attenzione in 2 stazioni' && /soglia vostra 1,80 m/.test(nuovi[0].testo), nuovi);
    verifica('quella "solo in emergenza" resta zitta', di('Cordevole ad Agordo')?.stato === 'attenzione' && di('Cordevole ad Agordo').da_avvisare === null);
    await controlla();
    verifica('a misure uguali non si ripete', (await avvisi()).length === quanti + 1);
    r = await chiama(`/api/corsi-acqua/stazioni/${di('Cordevole, Ponte Mas').id}/misure`, { token: admin });
    verifica('le misure per il grafico', r.corpo?.misure?.length === 133 && r.corpo.misure.at(-1).livello === 2.09, r.corpo?.misure?.length);
    verifica('un id storto è rifiutato', (await chiama('/api/corsi-acqua/stazioni/1%20OR%201/misure', { token: admin })).stato === 400);

    r = await chiama('/api/emergencies/open', { method: 'POST', token: admin, body: { external_code: `FIUMI-${Date.now().toString().slice(-6)}`, name: 'Prova fiumi' } });
    aperta = r.stato === 201;
    const emergenza = r.corpo?.emergency?.id;
    const diario = async () => ((await chiama(`/api/emergencies/${emergenza}/eventi`, { token: admin })).corpo || []).filter(x => x.tipo === 'sala' && /^Corsi d'acqua/.test(x.testo)).map(x => x.testo);
    await new Promise(f => setTimeout(f, 1500));
    let voci = await diario();
    verifica("all'apertura il diario ha i fiumi già alti", voci.some(v => /Cordevole sopra attenzione in 2 stazioni/.test(v)), voci);
    verifica('e in emergenza parla anche la stazione che prima taceva', voci.some(v => /Agordo/.test(v)) && (await avvisi()).some(n => /Agordo/.test(n.titolo)), voci);
    fonte.pubblica(277, { livelli: ogniDieciMinuti([2.0, 2.3, 2.6, 2.8]) });
    await controlla();
    voci = await diario();
    verifica("il passaggio in allarme va nel diario e avvisa", voci.some(v => /Ponte Mas: in allarme/.test(v)) && (await avvisi()).some(n => /Ponte Mas: in allarme/.test(n.titolo)), voci);
    fonte.pubblica(277, { livelli: ogniDieciMinuti([1.9, 1.5, 1.2]) });
    await controlla();
    verifica('il rientro resta nel diario senza avvisi', (await diario()).some(v => /rientrato/.test(v)) && !(await avvisi()).some(n => /rientrato/.test(n.titolo)));

    fonte.stato.guasto = true;
    r = await controlla();
    verifica('ARPAV che non risponde si dice', /503/.test(r.corpo?.errore || ''), r);
    r = await salva([MAS, MUSS]);
    verifica('le già scelte si modificano anche allora, e quelle tolte spariscono', r.stato === 200 && r.corpo.scelte.length === 2 && (await leggi()).corpo.stazioni.length === 2, r);
    fonte.stato.guasto = false;
    fonte.pubblica(287, { livelli: ogniDieciMinuti([...Array(21).fill(4.5), 4.6, 4.8]) });
    fonte.pubblica(595, { livelli: ogniDieciMinuti([...Array(21).fill(6), 6.3, 6.8]) });
    r = await salva([stazione('287', { attenzione: 5.1 })]);
    verifica('Bovolenta parte già con quello imparato a dicembre', r.corpo?.scelte?.[0]?.previsione_da === '595', r);
    const bovolenta = (await leggi()).corpo.stazioni;
    verifica('la previsione conta la piena in arrivo da monte', bovolenta.length === 1 && bovolenta[0].previsione?.fra_due_ore > 5.1 && bovolenta[0].stime[0]?.quale === 'attenzione', bovolenta[0]);
    r = await fetch(`${BASE}/api/corsi-acqua/storico.csv`, { headers: { Authorization: `Bearer ${admin}` } });
    const righe = (await r.text()).trim().split('\r\n');
    verifica('lo storico si scarica, con le stazioni a monte e quelle tolte', r.status === 200 && righe[0] === 'codice;istante;livello_m;portata_m3s' && ['277', '287', '595'].every(c => righe.some(x => x.startsWith(`${c};`))), righe.slice(0, 3));
} catch (errore) {
    verifica('prova completata', false, errore.stack);
} finally {
    if (aperta) await chiama('/api/emergencies/close', { method: 'POST', token: admin, body: {} });
    await salva((prima?.scelte || []).map(({ soglie_fonte: _s, salto_il: _i, ...s }) => s), prima?.soglie_origine || '');
    await acceso(prima?.attivo ? 'true' : 'false');
    fonte.chiudi();
}

console.log(falliti ? `\n${falliti} prove fallite.` : '\nTutte le prove superate.');
process.exit(falliti ? 1 : 0);
