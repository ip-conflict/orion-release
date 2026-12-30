// I canali permanenti di Orion Voice: modulo spento e acceso, inviti accettati e rifiutati, chi esce non
// rientra da solo, nessuno fuori dal canale sente o legge (amministratore compreso), non disturbare e
// assente, la precedenza dell'emergenza, i messaggi cancellati alla fine della durata del canale.
// Crea ed elimina persone, una squadra e un canale; apre e chiude un'emergenza sua: niente emergenze in corso.
//
// Il server va avviato con la pulizia dei canali frequente:
//   ORION_CANALI_PULIZIA_MS=2000
// e poi
//   ORION_URL=http://localhost:3010 ORION_ADMIN_PASSWORD=... node tests/canali-permanenti.mjs

import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import pg from 'pg';
import WebSocket from 'ws';
import { accediConFetch, prendiVisione, PASSWORD_PROVA } from './accesso-prova.mjs';
import { RADICE_DATI } from '../src/percorsi.js';

const BASE = (process.env.ORION_URL || 'http://localhost:3000').replace(/\/$/, '');
const pool = new pg.Pool({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 5432), user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE });
let falliti = 0;
const verifica = (descr, ok, dettaglio = '') => {
    console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${descr}${ok ? '' : ` -> ${typeof dettaglio === 'string' ? dettaglio : JSON.stringify(dettaglio)}`}`);
    if (!ok) falliti++;
};
const attesa = ms => new Promise(r => setTimeout(r, ms));
const chiama = async (percorso, { method = 'GET', body, token } = {}) => {
    const r = await fetch(BASE + percorso, { method, body: body ? JSON.stringify(body) : undefined,
        headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
    const tipo = r.headers.get('content-type') || '';
    return { stato: r.status, corpo: tipo.includes('json') ? await r.json().catch(() => null) : null };
};
const pacchetto = () => Buffer.concat([Buffer.from([11 << 3]), crypto.randomBytes(110)]);

function collega(token) {
    const ws = new WebSocket(BASE.replace(/^http/, 'ws') + '/voce', { headers: { Authorization: `Voce ${token}` } });
    const ricevuti = [];
    const p = {
        ws, ricevuti, chiuso: null,
        manda: (c) => ws.send(JSON.stringify(c)),
        aspetta: async (f, ms = 6000) => { const fine = Date.now() + ms; while (Date.now() < fine) { const m = ricevuti.find(f); if (m) return m; await attesa(80); } return null; }
    };
    ws.on('message', (d, b) => { if (!b) ricevuti.push(JSON.parse(d.toString())); });
    ws.on('close', (codice) => { p.chiuso = codice; });
    return new Promise((ok, no) => { ws.on('open', () => ok(p)); ws.on('error', no); });
}
async function parla(chi, canale, n = 12) {
    const uuid = crypto.randomUUID();
    chi.manda({ t: 'parla', uuid, canale });
    const r = await chi.aspetta(m => m.uuid === uuid && ['parla_ok', 'occupato', 'negato'].includes(m.t));
    if (r?.t !== 'parla_ok') return { uuid, risposta: r };
    for (let i = 0; i < n; i++) chi.ws.send(Buffer.concat([Buffer.from([i >> 8, i & 255]), pacchetto()]));
    chi.manda({ t: 'fine', uuid, pacchetti: n });
    await chi.aspetta(m => m.uuid === uuid && m.t === 'salvato');
    return { uuid, risposta: r, id: r.id };
}

const admin = (await accediConFetch(BASE, process.env.ORION_ADMIN_USER || 'admin', process.env.ORION_ADMIN_PASSWORD)).token;
if ((await chiama('/api/emergencies/status', { token: admin })).corpo?.active) {
    console.log('Serve un\'istanza senza emergenze in corso.');
    process.exit(2);
}
const impostazioni = (await chiama('/api/branding/settings')).corpo || {};
const suffisso = Date.now().toString().slice(-5);
const persone = [];
async function nuovo(nome, ruoli = ['volontario']) {
    const n = (await chiama('/api/users', { method: 'POST', token: admin, body: { nome, cognome: `Canali${suffisso}`, ruoli } })).corpo;
    const q = new URL(n.magicLink).searchParams;
    await chiama('/api/auth/reset-password', { method: 'POST', body: { token: q.get('token'), id: Number(q.get('id')), newPassword: PASSWORD_PROVA } });
    const token = (await accediConFetch(BASE, n.username, PASSWORD_PROVA)).token;
    await prendiVisione(BASE, token);
    const p = { id: n.id, username: n.username, token };
    persone.push(p);
    return p;
}
const tokenVoce = async (p) => chiama('/api/voce/token', { method: 'POST', token: p.token, body: { dispositivo: 'collaudo' } });

console.log('\nCanali permanenti');
let canaleId = null, squadraId = null, emergenzaAperta = false;
const aperti = [];
try {
    await chiama('/api/branding/settings', { method: 'PUT', token: admin, body: { voce_enabled: 'true', voce_canali_enabled: 'false' } });
    const gestore = await nuovo('Gestore', ['coordinatore']);
    const anna = await nuovo('Anna');
    const bruno = await nuovo('Bruno');
    const carlo = await nuovo('Carlo');

    verifica('a modulo spento i canali non ci sono', (await chiama('/api/voce/canali-permanenti', { token: gestore.token })).stato === 404);
    verifica('e senza emergenza la voce non si accende', (await tokenVoce(anna)).stato === 409);
    await chiama('/api/branding/settings', { method: 'PUT', token: admin, body: { voce_canali_enabled: 'true' } });

    verifica('un volontario non crea canali', (await chiama('/api/voce/canali-permanenti', { method: 'POST', token: anna.token, body: { nome: 'Miei' } })).stato === 403);
    verifica('la durata va da 7 a 90 giorni', (await chiama('/api/voce/canali-permanenti', { method: 'POST', token: gestore.token, body: { nome: 'Corto', conservazione_giorni: 3 } })).stato === 400);
    const creato = await chiama('/api/voce/canali-permanenti', { method: 'POST', token: gestore.token, body: { nome: `Cinofili ${suffisso}`, conservazione_giorni: 7 } });
    canaleId = creato.corpo?.id;
    const canale = `permanente:${canaleId}`;
    verifica('chi ha voce.canali crea il canale', creato.stato === 201 && Number.isInteger(canaleId), creato);

    verifica('un volontario non invita', (await chiama(`/api/voce/canali-permanenti/${canaleId}/inviti`, { method: 'POST', token: carlo.token, body: { user_id: anna.id } })).stato === 403);
    const invitoAnna = await chiama(`/api/voce/canali-permanenti/${canaleId}/inviti`, { method: 'POST', token: gestore.token, body: { user_id: anna.id } });
    const invitoBruno = await chiama(`/api/voce/canali-permanenti/${canaleId}/inviti`, { method: 'POST', token: gestore.token, body: { user_id: bruno.id } });
    verifica('l\'invito arriva come notifica', invitoAnna.stato === 201 && (await pool.query("SELECT 1 FROM notifiche WHERE user_id = $1 AND tipo = 'invito_canale'", [anna.id])).rowCount === 1);
    verifica('un secondo invito alla stessa persona aspetta la risposta', (await chiama(`/api/voce/canali-permanenti/${canaleId}/inviti`, { method: 'POST', token: gestore.token, body: { user_id: anna.id } })).stato === 409);
    const mieiInviti = (await chiama('/api/voce/canali-permanenti', { token: anna.token })).corpo?.inviti || [];
    verifica('chi è invitato lo vede e prima di accettare non è nel canale', mieiInviti.some(i => i.canale_id === canaleId)
        && (await chiama('/api/voce/canali-permanenti', { token: anna.token })).corpo?.canali?.length === 0);
    verifica('un altro non risponde al posto suo', (await chiama(`/api/voce/inviti/${invitoAnna.corpo.id}/risposta`, { method: 'POST', token: carlo.token, body: { accetta: true } })).stato === 404);
    verifica('si entra accettando', (await chiama(`/api/voce/inviti/${invitoAnna.corpo.id}/risposta`, { method: 'POST', token: anna.token, body: { accetta: true } })).stato === 200);
    await chiama(`/api/voce/inviti/${invitoBruno.corpo.id}/risposta`, { method: 'POST', token: bruno.token, body: { accetta: false } });
    verifica('chi rifiuta non entra, e l\'invito non vale più', !(await pool.query('SELECT 1 FROM voce_canali_membri WHERE canale_id = $1 AND user_id = $2', [canaleId, bruno.id])).rowCount
        && (await chiama(`/api/voce/inviti/${invitoBruno.corpo.id}/risposta`, { method: 'POST', token: bruno.token, body: { accetta: true } })).stato === 404);

    const contesto = (await chiama('/api/app/contesto', { token: anna.token })).corpo;
    verifica('l\'app di chi è in un canale ha la voce anche senza emergenza', contesto?.capacita?.includes('voce') && contesto.capacita.includes('voce.permanente'), contesto?.capacita);
    verifica('chi non è in nessun canale no', !(await chiama('/api/app/contesto', { token: carlo.token })).corpo?.capacita?.includes('voce'));
    const tAnna = await tokenVoce(anna);
    verifica('il token della voce si dà per la persona, senza emergenza', tAnna.stato === 201 && tAnna.corpo?.emergenza_id === null, tAnna);
    const A = await collega(tAnna.corpo.voce);
    aperti.push(A);
    const statoA = await A.aspetta(m => m.t === 'stato');
    verifica('collegata, ha il suo canale come casa', statoA?.canali?.some(c => c.id === canale && c.parla && c.primo_piano) && statoA.emergenza === null, statoA);

    await chiama(`/api/voce/canali-permanenti/${canaleId}/membri/${anna.id}`, { method: 'PUT', token: gestore.token, body: { responsabile: true } });
    const nuovoInvito = await chiama(`/api/voce/canali-permanenti/${canaleId}/inviti`, { method: 'POST', token: anna.token, body: { user_id: bruno.id } });
    verifica('il responsabile nominato invita nel suo canale', nuovoInvito.stato === 201, nuovoInvito);
    verifica('dalla notifica si risponde anche indicando il canale', (await chiama(`/api/voce/canali-permanenti/${canaleId}/rispondi`, { method: 'POST', token: bruno.token, body: { accetta: true } })).stato === 200);
    const B = await collega((await tokenVoce(bruno)).corpo.voce);
    aperti.push(B);
    await B.aspetta(m => m.t === 'stato');

    A.manda({ t: 'chi_ascolta', canale });
    const chi = await A.aspetta(m => m.t === 'chi_ascolta');
    verifica('un membro vede chi riceve in diretta, senza sé stesso', chi?.persone?.some(p => p.id === bruno.id && p.stato === 'riceve')
        && !chi.persone.some(p => p.id === anna.id), chi);
    A.ricevuti.length = 0;
    A.manda({ t: 'chi_ascolta', canale: 'squadra:999999' });
    await attesa(500);
    verifica('su un canale che non è suo non risponde', !A.ricevuti.some(m => m.t === 'chi_ascolta'));

    // Il telefono conferma il primo pacchetto di ogni messaggio in diretta: così si misurano i tempi.
    const confermati = new Set();
    B.ws.on('message', (d, binario) => {
        if (!binario || d.length < 7) return;
        const id = d.readUInt32BE(0);
        if (confermati.has(id)) return;
        confermati.add(id);
        B.manda({ t: 'arrivato', id, seq: d.readUInt16BE(4) });
    });
    const mt = await parla(A, canale);
    const tempiA = await A.aspetta(m => m.t === 'tempi' && m.messaggi.some(x => x.id === mt.id && x.arrivati === 1));
    const mioA = tempiA?.messaggi.find(x => x.id === mt.id);
    verifica('chi parla sa a quanti è arrivato e in quanto', mioA?.mio === true && Number.isInteger(mioA.ms) && Number.isInteger(mioA.mittente_ms), tempiA);
    const tempiB = await B.aspetta(m => m.t === 'tempi' && m.messaggi.some(x => x.id === mt.id));
    const mioB = tempiB?.messaggi.find(x => x.id === mt.id);
    verifica('chi ascolta sa in quanto gli è arrivato, diviso nei due tratti', Number.isInteger(mioB?.mio_ms) && mioB.ms === mioB.mittente_ms + mioB.mio_ms
        && mioB.mio !== true && mioB.arrivati === undefined, tempiB);
    B.manda({ t: 'ascoltato', id: mt.id, in_diretta: true });
    await attesa(400);
    A.manda({ t: 'tempi_dettaglio', id: mt.id });
    const dettaglio = await A.aspetta(m => m.t === 'tempi_dettaglio' && m.id === mt.id);
    const brunoNelDettaglio = dettaglio?.persone?.find(p => p.id === bruno.id);
    verifica('chi parla vede chi l\'ha ricevuto e chi l\'ha sentito', Number.isInteger(brunoNelDettaglio?.destinatario_ms) && !!brunoNelDettaglio.ascoltato_il
        && !dettaglio.persone.some(p => p.id === anna.id), dettaglio);
    B.ricevuti.length = 0;
    B.manda({ t: 'tempi_dettaglio', id: mt.id });
    B.manda({ t: 'tempi', ids: [mt.id, 2147483000] });
    await attesa(500);
    verifica('chi ascolta non vede l\'elenco di un messaggio non suo', !B.ricevuti.some(m => m.t === 'tempi_dettaglio'));
    verifica('e dei tempi solo quelli del messaggio arrivato a lui', B.ricevuti.filter(m => m.t === 'tempi').every(m => m.messaggi.every(x => x.id === mt.id)));
    A.ricevuti.length = 0;
    A.manda({ t: 'chi_ascolta', canale });
    const conMedia = await A.aspetta(m => m.t === 'chi_ascolta');
    verifica('nell\'elenco del canale c\'è il tempo solito di ognuno', Number.isInteger(conMedia?.persone?.find(p => p.id === bruno.id)?.solito_ms), conMedia);

    const m1 = await parla(A, canale);
    verifica('nel canale si parla e l\'altro membro sente in diretta', !!(await B.aspetta(m => m.t === 'inizio' && m.messaggio.id === m1.id)), m1.risposta);
    const riga = (await pool.query('SELECT emergency_id, canale_permanente_id, file FROM voce_messaggi WHERE id = $1', [m1.id])).rows[0];
    verifica('il messaggio è del canale, non di un\'emergenza', riga?.emergency_id === null && riga.canale_permanente_id === canaleId, riga);
    const storico = async (p) => (await chiama(`/api/voce/messaggi?canale=${canale}`, { token: p.token })).corpo?.messaggi || [];
    verifica('i membri ne leggono lo storico', (await storico(bruno)).some(m => m.id === m1.id));
    verifica('chi non è membro no', (await storico(carlo)).length === 0);
    verifica('nemmeno l\'amministratore o chi gestisce i canali', (await storico({ token: admin })).length === 0 && (await storico(gestore)).length === 0);
    const audio = async (p) => (await fetch(`${BASE}/api/voce/messaggi/${m1.id}/audio`, { headers: { Authorization: `Bearer ${p.token}` } })).status;
    verifica('l\'audio lo apre solo chi è membro: amministratore e gestore 403, anche con il permesso dell\'archivio',
        await audio(bruno) === 200 && await audio({ token: admin }) === 403 && await audio(gestore) === 403 && await audio(carlo) === 403);
    const elenco = (await chiama('/api/voce/canali-permanenti', { token: admin })).corpo?.canali?.find(c => c.id === canaleId);
    // "trascrizione" c'è come interruttore del canale (true/false), mai come testo di un messaggio.
    verifica('chi gestisce vede chi c\'è, non i messaggi', elenco?.membri?.length === 2 && elenco.sono_membro === false && !/"trascrizione":"/.test(JSON.stringify(elenco)));

    await pool.query("UPDATE voce_messaggi SET trascrizione = 'prova di testo', trascrizione_stato = 'fatta' WHERE id = $1", [m1.id]);
    const trascrizione = (p, attiva) => chiama(`/api/voce/canali-permanenti/${canaleId}/trascrizione`, { method: 'PUT', token: p.token, body: { attiva } });
    verifica('la trascrizione del canale non la spegne chi non lo gestisce', (await trascrizione(carlo, false)).stato === 403);
    B.ricevuti.length = 0;
    verifica('la spegne il responsabile', (await trascrizione(anna, false)).stato === 200);
    const spento = (await pool.query('SELECT trascrizione, trascrizione_stato FROM voce_messaggi WHERE id = $1', [m1.id])).rows[0];
    verifica('spenta, i testi già fatti si cancellano e l\'audio resta', spento.trascrizione === null && spento.trascrizione_stato === 'spenta'
        && (await audio(bruno)) === 200, spento);
    verifica('chi ha il canale aperto lo sa e toglie i testi dallo schermo', !!(await B.aspetta(m => m.t === 'trascrizioni_spente' && m.canale === canale)));
    verifica('nello storico non c\'è più il testo', !(await storico(bruno)).some(m => m.trascrizione));
    verifica('l\'elenco dice che è spenta', (await chiama('/api/voce/canali-permanenti', { token: anna.token })).corpo?.canali?.find(c => c.id === canaleId)?.trascrizione === false);
    verifica('la riaccende chi gestisce i canali', (await trascrizione(gestore, true)).stato === 200
        && (await pool.query('SELECT trascrizione FROM voce_canali WHERE id = $1', [canaleId])).rows[0].trascrizione === true);

    const salaGestore = await chiama('/api/voce/sala', { token: gestore.token });
    verifica('senza emergenza la sala radio si apre a chi coordina, solo con i canali di cui fa parte', salaGestore.stato === 200
        && salaGestore.corpo?.emergenza === false && salaGestore.corpo.permanenti?.length === 0 && salaGestore.corpo.gestisce_canali === true, salaGestore.corpo);
    verifica('a un volontario membro del canale no', (await chiama('/api/voce/sala', { token: anna.token })).stato === 403);
    verifica('il non disturbare dura al massimo una settimana', (await chiama('/api/voce/mio-stato', { method: 'PUT', token: bruno.token, body: { stato: 'non_disturbare', fino: new Date(Date.now() + 30 * 86400000).toISOString() } })).stato === 400);
    await chiama('/api/voce/mio-stato', { method: 'PUT', token: bruno.token, body: { stato: 'non_disturbare', fino: new Date(Date.now() + 3600000).toISOString() } });
    verifica('il telefono sa che è in non disturbare', !!(await B.aspetta(m => m.t === 'mio_stato' && m.stato === 'non_disturbare')));
    B.ricevuti.length = 0;
    const m2 = await parla(A, canale);
    await attesa(800);
    verifica('in non disturbare non arriva niente in diretta, e il messaggio resta da ascoltare', !B.ricevuti.some(m => m.t === 'inizio') && (await storico(bruno)).some(m => m.id === m2.id));
    await chiama('/api/voce/mio-stato', { method: 'PUT', token: bruno.token, body: { stato: 'non_disturbare', fino: new Date(Date.now() + 2500).toISOString() } });
    verifica('allo scadere si torna in ascolto da soli', !!(await B.aspetta(m => m.t === 'mio_stato' && m.stato === 'in_ascolto', 9000))
        && (await pool.query('SELECT voce_stato FROM users WHERE id = $1', [bruno.id])).rows[0].voce_stato === 'in_ascolto');
    B.manda({ t: 'ciao', ultimo: m1.id });
    verifica('e chiede i messaggi tenuti da parte', (await B.aspetta(m => m.t === 'persi'))?.messaggi?.some(m => m.id === m2.id));
    await chiama('/api/voce/mio-stato', { method: 'PUT', token: bruno.token, body: { stato: 'assente' } });
    B.ricevuti.length = 0;
    await parla(A, canale);
    await attesa(600);
    verifica('assente non riceve niente', !B.ricevuti.some(m => m.t === 'inizio'));
    await chiama('/api/voce/mio-stato', { method: 'PUT', token: bruno.token, body: { stato: 'in_ascolto' } });

    const sq = await chiama('/api/squadre', { method: 'POST', token: admin, body: { nome_radio: ['Kilo', 'Lima', 'Mike', 'Oscar', 'Papa'][Number(suffisso) % 5], nome: 'Prova canali', caposquadra: bruno.username, membri: [{ username: bruno.username }] } });
    squadraId = sq.corpo?.squadraId;
    emergenzaAperta = (await chiama('/api/emergencies/open', { method: 'POST', token: admin, body: { external_code: `CP-${suffisso}`, telegram: false } })).stato === 201;
    const inEmergenza = await B.aspetta(m => m.t === 'stato' && m.emergenza, 8000);
    verifica('aprendo un\'emergenza il collegamento resta, con i canali dell\'emergenza davanti', !!inEmergenza && B.chiuso === null
        && inEmergenza.canali.some(c => c.tipo === 'squadra' && c.primo_piano) && inEmergenza.canali.some(c => c.id === canale && c.in_pausa), inEmergenza);
    B.ricevuti.length = 0;
    const m4 = await parla(A, canale);
    await attesa(800);
    verifica('chi è in squadra ha il canale permanente in pausa: non suona, resta da ascoltare', !B.ricevuti.some(m => m.t === 'inizio') && (await storico(bruno)).some(m => m.id === m4.id));
    await chiama('/api/emergencies/close', { method: 'POST', token: admin, body: {} });
    emergenzaAperta = false;
    verifica('chiusa l\'emergenza tutto torna com\'era', !!(await B.aspetta(m => m.t === 'stato' && m.emergenza === null && m.canali.some(c => c.id === canale && !c.in_pausa), 8000)) && B.chiuso === null);

    const file = path.join(RADICE_DATI, 'protected_uploads', 'voce', riga.file);
    const c0 = await chiama(`/api/voce/canali-permanenti/${canaleId}/membri/${bruno.id}`, { method: 'DELETE', token: bruno.token });
    verifica('si esce con un tocco, e il telefono senza altri canali si spegne', c0.stato === 200 && !!(await B.aspetta(m => m.t === 'chiuso', 6000)));
    verifica('chi esce non rientra da solo', (await chiama(`/api/voce/inviti/${nuovoInvito.corpo.id}/risposta`, { method: 'POST', token: bruno.token, body: { accetta: true } })).stato === 404
        && !(await pool.query('SELECT 1 FROM voce_canali_membri WHERE canale_id = $1 AND user_id = $2', [canaleId, bruno.id])).rowCount);

    verifica('l\'audio è sul disco', fs.existsSync(file), file);
    await pool.query("UPDATE voce_messaggi SET registrato_il = NOW() - INTERVAL '8 days' WHERE id = $1", [m1.id]);
    let sparito = false;
    for (let i = 0; i < 40 && !sparito; i++) { await attesa(250); sparito = !(await pool.query('SELECT 1 FROM voce_messaggi WHERE id = $1', [m1.id])).rowCount; }
    verifica('oltre la durata del canale il messaggio sparisce, audio compreso', sparito && !fs.existsSync(file));

    const registro = (await pool.query("SELECT action FROM audit_log WHERE action LIKE 'voce.canale%' AND entity_id = $1", [String(canaleId)])).rows.map(r => r.action);
    verifica('inviti, ingressi, uscite, nomine e trascrizione nel registro delle operazioni', ['voce.canale_creato', 'voce.canale_invito', 'voce.canale_ingresso', 'voce.canale_invito_rifiutato', 'voce.canale_responsabile_nominato', 'voce.canale_uscita', 'voce.canale_trascrizione_spenta', 'voce.canale_trascrizione_accesa']
        .every(a => registro.includes(a)), registro);

    await chiama(`/api/voce/canali-permanenti/${canaleId}/chiudi`, { method: 'POST', token: gestore.token });
    verifica('chiuso il canale, chi c\'era resta senza e la voce si spegne', !!(await A.aspetta(m => m.t === 'chiuso', 6000)));
} finally {
    for (const p of aperti) p.ws.close();
    if (emergenzaAperta) await chiama('/api/emergencies/close', { method: 'POST', token: admin, body: {} });
    if (squadraId) await chiama(`/api/squadre/${squadraId}`, { method: 'DELETE', token: admin });
    if (canaleId) await pool.query('DELETE FROM voce_canali WHERE id = $1', [canaleId]);
    for (const p of persone) await chiama(`/api/users/${p.id}`, { method: 'DELETE', token: admin });
    await chiama('/api/branding/settings', { method: 'PUT', token: admin, body: { voce_enabled: impostazioni.voce_enabled ?? 'false', voce_canali_enabled: impostazioni.voce_canali_enabled ?? 'false' } });
    await pool.end();
}

console.log(falliti ? `\n${falliti} verifiche fallite.` : '\nTutte le verifiche superate.');
process.exit(falliti ? 1 : 0);
