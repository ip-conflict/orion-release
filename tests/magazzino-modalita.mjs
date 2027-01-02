// Magazzino: modalità semplice o avanzata, scorta minima, matricole doppie, rientri dall'officina e materiale fuori da tempo.
// Accende il magazzino e lo rimette com'era; crea persone e beni di prova: va lanciata su un'istanza di collaudo.
//   ORION_URL=http://localhost:3010 ORION_ADMIN_PASSWORD=... node tests/magazzino-modalita.mjs

import 'dotenv/config';
import { accediConFetch } from './accesso-prova.mjs';

const BASE = (process.env.ORION_URL || 'http://localhost:3000').replace(/\/$/, '');
let falliti = 0;
const verifica = (descr, ok, dettaglio = '') => {
    console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${descr}${ok ? '' : ` -> ${typeof dettaglio === 'string' ? dettaglio : JSON.stringify(dettaglio)}`}`);
    if (!ok) falliti++;
};
const token = (await accediConFetch(BASE, process.env.ORION_ADMIN_USER || 'admin', process.env.ORION_ADMIN_PASSWORD)).token;
const chiama = async (percorso, method = 'GET', body) => {
    const r = await fetch(BASE + percorso, {
        method, body: body ? JSON.stringify(body) : undefined,
        headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }
    });
    return { stato: r.status, corpo: await r.json().catch(() => null) };
};

console.log('\nMagazzino: modalità, scorte e difetti corretti');
const suffisso = Date.now().toString().slice(-6);
const magazzinoPrima = (await chiama('/api/branding/settings/full')).corpo?.magazzino_enabled ?? 'false';
await chiama('/api/branding/settings', 'PUT', { magazzino_enabled: 'true' });
const configPrima = (await chiama('/api/magazzino/config')).corpo;
const persone = [];
const beni = [];
let modello = null;
const bene = async (dati) => {
    const r = await chiama('/api/magazzino/beni', 'POST', { tipo: 'attrezzatura', gestione: 'quantita', ...dati, denominazione: `${dati.denominazione} ${suffisso}` });
    if (r.corpo?.id) beni.push(r.corpo.id);
    return r;
};
const muovi = (bene_id, tipo, altro = {}) => chiama('/api/magazzino/movimenti', 'POST', { bene_id, tipo, note: 'prova', ...altro });
const consegna = (persona, bene_id, quantita = 1) => chiama('/api/magazzino/consegna', 'POST', { destinatario: { tipo: 'persona', id: persona }, righe: [{ bene_id, quantita }] });
const di = async (percorso, id) => (await chiama(percorso)).corpo.filter(r => r.bene_id === id);
const chiFuori = async (id) => (await di('/api/magazzino/da-recuperare', id)).map(r => `${r.destinatario_user_id}:${Number(r.quantita)}`).sort();
const scheda = async (id) => (await chiama(`/api/magazzino/beni/${id}`)).corpo;

try {
    for (const nome of ['Marta', 'Luca']) persone.push((await chiama('/api/users', 'POST', { nome, cognome: `Modalita${suffisso}`, role: 'volontario' })).corpo.id);
    const [marta, luca] = persone;

    const semplice = await chiama('/api/magazzino/config', 'PUT', { modalita: 'semplice' });
    verifica('si passa alla semplice senza toccare le altre impostazioni',
        semplice.corpo?.modalita === 'semplice' && semplice.corpo.giorni_avviso_recupero === configPrima.giorni_avviso_recupero && semplice.corpo.conferma_dpi === configPrima.conferma_dpi, semplice);
    verifica("l'app lo sa", (await chiama('/api/app/contesto')).corpo?.magazzino?.semplice === true);
    verifica('chi salva le impostazioni senza nominarla (le app vecchie) non la cambia',
        (await chiama('/api/magazzino/config', 'PUT', { giorni_avviso_recupero: configPrima.giorni_avviso_recupero })).corpo?.modalita === 'semplice');
    verifica('una modalità inventata -> 400', (await chiama('/api/magazzino/config', 'PUT', { modalita: 'media' })).stato === 400);

    const sacchi = (await bene({ denominazione: 'Sacchi', unita_misura: 'sacchi', quantita_totale: 50, scorta_minima: 30 })).corpo.id;
    await consegna(marta, sacchi, 15);
    await consegna(luca, sacchi, 5);
    verifica('fuori da tempo: ci sono tutti quelli che hanno del materiale', JSON.stringify(await chiFuori(sacchi)) === JSON.stringify([`${marta}:15`, `${luca}:5`].sort()), await chiFuori(sacchi));
    verifica('trenta su trenta: non sta ancora finendo', !(await di('/api/magazzino/sotto-scorta', sacchi)).length);
    await consegna(luca, sacchi, 1);
    verifica('sotto il minimo compare', Number((await di('/api/magazzino/sotto-scorta', sacchi))[0]?.in_magazzino) === 29);
    await muovi(sacchi, 'carico', { quantita: 10 });
    verifica('dopo un carico chi ha il materiale resta in elenco', (await chiFuori(sacchi)).length === 2, await chiFuori(sacchi));
    verifica('e la scorta è di nuovo a posto', !(await di('/api/magazzino/sotto-scorta', sacchi)).length);

    const aggiorna = (altro) => chiama(`/api/magazzino/beni/${sacchi}`, 'PUT', { denominazione: `Sacchi ${suffisso}`, unita_misura: 'sacchi', ...altro });
    await aggiorna({});
    verifica('chi salva la scheda senza la scorta (le app vecchie) non la cancella', Number((await scheda(sacchi)).scorta_minima) === 30);
    verifica('una scorta negativa -> 400', (await aggiorna({ scorta_minima: -1 })).stato === 400);
    await aggiorna({ scorta_minima: null });
    verifica('vuota si toglie', (await scheda(sacchi)).scorta_minima === null);

    const radio = (await bene({ gestione: 'singolo', denominazione: 'Radio', matricola: `R-${suffisso}` })).corpo.id;
    const doppia = await bene({ gestione: 'singolo', denominazione: 'Radio due', matricola: ` r-${suffisso} ` });
    verifica('la stessa matricola -> 409 che dice di chi è', doppia.stato === 409 && doppia.corpo.matricola_doppia && doppia.corpo.message.includes('Radio'), doppia);
    const voluta = await bene({ gestione: 'singolo', denominazione: 'Radio due', matricola: `R-${suffisso}`, matricola_ripetuta: true });
    verifica('confermata si salva', voluta.stato === 201, voluta);
    verifica('e poi la scheda si modifica senza altre domande',
        (await chiama(`/api/magazzino/beni/${voluta.corpo.id}`, 'PUT', { denominazione: `Radio tre ${suffisso}`, matricola: `R-${suffisso}` })).stato === 200);

    await consegna(marta, radio);
    const carico = await muovi(radio, 'carico');
    verifica('"Carica" su un pezzo in mano a qualcuno -> rifiutato, col nome', carico.stato === 400 && carico.corpo.message.includes('Marta'), carico);
    verifica('e il pezzo resta a chi lo ha', (await scheda(radio)).destinatario_user_id === marta);
    await chiama('/api/magazzino/rientro', 'POST', { da: { tipo: 'persona', id: marta }, righe: [{ bene_id: radio }] });
    verifica('un pezzo già in magazzino non si carica', (await muovi(radio, 'carico')).stato === 400);
    await muovi(radio, 'manutenzione');
    verifica("dall'officina torna con un carico", (await muovi(radio, 'carico')).stato === 201 && (await scheda(radio)).disponibile);
    await muovi(radio, 'smarrimento');
    verifica('e uno smarrito si può ritrovare', (await muovi(radio, 'carico')).stato === 201 && (await scheda(radio)).disponibile);

    const acqua = (await bene({ denominazione: 'Acqua', quantita_totale: 10 })).corpo.id;
    await consegna(luca, acqua, 10);
    await chiama('/api/magazzino/rientro', 'POST', { da: { tipo: 'persona', id: luca }, righe: [{ bene_id: acqua, quantita: 0, resto: 'consumo' }] });
    verifica('il materiale tutto usato non è più fuori', !(await chiFuori(acqua)).length && Number((await scheda(acqua)).fuori) === 0);

    const dpi = await chiama('/api/magazzino/modelli', 'POST', { nome: `Guanti ${suffisso}`, taglie: ['9', '10'], quantita: { 9: 8, 10: 2 }, scorta_minima: 5 });
    modello = dpi.corpo;
    const [nove, dieci] = ['9', '10'].map(t => modello.varianti.find(v => v.taglia === t).bene_id);
    verifica('la scorta di un DPI vale per ogni taglia', !(await di('/api/magazzino/sotto-scorta', nove)).length && (await di('/api/magazzino/sotto-scorta', dieci)).length === 1);
    await chiama(`/api/magazzino/beni/${dieci}`, 'PUT', { denominazione: `Guanti ${suffisso}`, taglia: '10', scorta_minima: 0 });
    verifica('ma una taglia può avere la sua', !(await di('/api/magazzino/sotto-scorta', dieci)).length);
    await chiama(`/api/magazzino/modelli/${modello.id}`, 'PUT', { nascosto: false });
    verifica('chi modifica il DPI senza nominarla non la cancella', Number((await chiama('/api/magazzino/modelli')).corpo.find(m => m.id === modello.id)?.scorta_minima) === 5);

    await chiama(`/api/users/${luca}`, 'DELETE', { beni: [{ bene_id: sacchi, decisione: 'rientrata' }] });
    const nomi = async (percorso) => (await di(percorso, sacchi)).map(r => r.destinatario_nome);
    verifica('cancellato chi aveva già reso tutto, non risulta avere ancora niente',
        (await chiFuori(sacchi)).length === 1 && !(await nomi('/api/magazzino/chi-ha-cosa')).some(n => n.startsWith('Luca')), await nomi('/api/magazzino/chi-ha-cosa'));
} catch (e) {
    verifica('prova completata', false, e.stack);
} finally {
    for (const id of persone) await chiama(`/api/users/${id}`, 'DELETE', { beni: beni.map(bene_id => ({ bene_id, decisione: 'rientrata' })) });
    for (const id of [...beni, ...(modello?.varianti || []).map(v => v.bene_id)]) {
        const b = await scheda(id);
        const quantita = b.gestione === 'singolo' ? 1 : Number(b.in_magazzino);
        if (quantita > 0 && !b.dismesso_il) await muovi(id, 'dismissione', { quantita });
    }
    if (modello) await chiama(`/api/magazzino/modelli/${modello.id}`, 'DELETE');
    await chiama('/api/magazzino/config', 'PUT', configPrima);
    await chiama('/api/branding/settings', 'PUT', { magazzino_enabled: magazzinoPrima });
}

console.log(falliti ? `\n${falliti} prove fallite.` : '\nTutte le prove superate.');
process.exit(falliti ? 1 : 0);
