// I dispositivi radio: QR e codice a mano monouso, rientro con la chiave, sole rotte della radio, assegnazione a squadra,
// volontario o esterno, riascolto di 24 ore, scollegamento. Apre e chiude un'emergenza sua.
//   ORION_URL=http://localhost:3010 ORION_ADMIN_PASSWORD=... node tests/dispositivi-radio.mjs

import 'dotenv/config';
import crypto from 'crypto';
import pg from 'pg';
import WebSocket from 'ws';
import { accediConFetch, prendiVisione, PASSWORD_PROVA } from './accesso-prova.mjs';

const BASE = (process.env.ORION_URL || 'http://localhost:3000').replace(/\/$/, '');
const pool = new pg.Pool({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 5432), user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE });
let falliti = 0;
const verifica = (descr, ok, dettaglio = '') => {
    console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${descr}${ok ? '' : ` -> ${typeof dettaglio === 'string' ? dettaglio : JSON.stringify(dettaglio)}`}`);
    if (!ok) falliti++;
};
const attesa = ms => new Promise(r => setTimeout(r, ms));
const chiama = async (percorso, { method = 'GET', body, token } = {}) => {
    const r = await fetch(BASE + percorso, { method, redirect: 'manual', body: body ? JSON.stringify(body) : undefined,
        headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
    return { stato: r.status, corpo: await r.json().catch(() => null) };
};
const pacchetto = () => Buffer.concat([Buffer.from([11 << 3]), crypto.randomBytes(110)]);

function collega(token, { percorso = '/voce', tipo = 'Voce' } = {}) {
    const ws = new WebSocket(BASE.replace(/^http/, 'ws') + percorso, { headers: { Authorization: `${tipo} ${token}`, 'X-Orion-Client': 'app' } });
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
async function parla(chi, canale, priorita) {
    const uuid = crypto.randomUUID();
    chi.manda({ t: 'parla', uuid, canale, priorita });
    const r = await chi.aspetta(m => m.uuid === uuid && ['parla_ok', 'occupato', 'negato'].includes(m.t));
    if (r?.t !== 'parla_ok') return { risposta: r };
    for (let i = 0; i < 12; i++) chi.ws.send(Buffer.concat([Buffer.from([i >> 8, i & 255]), pacchetto()]));
    chi.manda({ t: 'fine', uuid, pacchetti: 12 });
    await chi.aspetta(m => m.uuid === uuid && m.t === 'salvato');
    return { risposta: r, id: r.id };
}

function telefono() {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const chiave = publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
    const firma = (testo) => crypto.sign('sha256', Buffer.from(testo), privateKey).toString('base64');
    return {
        chiave, firma,
        collega: (codice) => chiama('/api/dispositivo/collega', { method: 'POST', body: { codice, chiave, firma: firma(`orion-dispositivo-collega:${codice}:${chiave}`), modello: 'Telefono di prova' } }),
        async rientra(id, sfida) {
            const s = sfida || (await chiama('/api/dispositivo/sfida', { method: 'POST', body: {} })).corpo.sfida;
            return chiama('/api/dispositivo/accesso', { method: 'POST', body: { dispositivo: id, sfida: s, firma: firma(`orion-dispositivo-accesso:${id}:${s}`) } });
        }
    };
}
const codiceDi = (r) => new URL(r.corpo.link).hash.slice(3);

const admin = (await accediConFetch(BASE, process.env.ORION_ADMIN_USER || 'admin', process.env.ORION_ADMIN_PASSWORD)).token;
if ((await chiama('/api/emergencies/status', { token: admin })).corpo?.active) {
    console.log('Serve un\'istanza senza emergenze in corso.');
    process.exit(2);
}
const impostazioni = (await chiama('/api/branding/settings')).corpo || {};
const suffisso = Date.now().toString().slice(-5);
const persone = [];
async function nuovo(nome, ruoli = ['volontario']) {
    const n = (await chiama('/api/users', { method: 'POST', token: admin, body: { nome, cognome: `Radio${suffisso}`, ruoli } })).corpo;
    const q = new URL(n.magicLink).searchParams;
    await chiama('/api/auth/reset-password', { method: 'POST', body: { token: q.get('token'), id: Number(q.get('id')), newPassword: PASSWORD_PROVA } });
    const token = (await accediConFetch(BASE, n.username, PASSWORD_PROVA)).token;
    await prendiVisione(BASE, token);
    const p = { id: n.id, username: n.username, token };
    persone.push(p);
    return p;
}

console.log('\nDispositivi radio');
let canaleId = null, squadraId = null, mezzo = null, emergenzaAperta = false;
const aperti = [];
try {
    await chiama('/api/branding/settings', { method: 'PUT', token: admin, body: { voce_enabled: 'true', voce_canali_enabled: 'true' } });
    const capo = await nuovo('Coordina', ['coordinatore']);
    const anna = await nuovo('Anna');
    const bruno = await nuovo('Bruno');
    const ester = await nuovo('Ester', ['esterno']);
    canaleId = (await chiama('/api/voce/canali-permanenti', { method: 'POST', token: capo.token, body: { nome: `Mezzi ${suffisso}`, conservazione_giorni: 7 } })).corpo.id;
    const canale = `permanente:${canaleId}`;

    verifica('un volontario non vede i dispositivi', (await chiama('/api/dispositivi-radio', { token: anna.token })).stato === 403);
    verifica('chi coordina li vede ma non li crea', (await chiama('/api/dispositivi-radio', { token: capo.token })).corpo?.gestisce === false
        && (await chiama('/api/dispositivi-radio', { method: 'POST', token: capo.token, body: { nome: 'Abusivo' } })).stato === 403);
    const creato = await chiama('/api/dispositivi-radio', { method: 'POST', token: admin, body: { nome: `Mezzo ${suffisso}`, canali: [canaleId] } });
    mezzo = creato.corpo?.id;
    verifica('l\'amministratore lo crea e riceve il QR', creato.stato === 201 && /\/app\.html#d=[A-Za-z0-9_-]{20,}$/.test(creato.corpo.link), creato);

    const t1 = telefono();
    verifica('con un codice inventato non si entra', (await t1.collega(crypto.randomBytes(24).toString('base64url'))).stato === 401);
    const codice = codiceDi(creato);
    const altra = telefono();
    verifica('la firma deve essere della chiave mandata', (await chiama('/api/dispositivo/collega', { method: 'POST', body: { codice, chiave: t1.chiave, firma: altra.firma(`orion-dispositivo-collega:${codice}:${t1.chiave}`) } })).stato === 400);
    const entrato = await t1.collega(codice);
    verifica('con il QR si entra senza password', entrato.stato === 200 && entrato.corpo.dispositivo === mezzo && !!entrato.corpo.token, entrato);
    verifica('il QR vale una volta sola', (await altra.collega(codice)).stato === 401);
    const scaduto = codiceDi(await chiama(`/api/dispositivi-radio/${mezzo}/codice`, { method: 'POST', token: admin, body: {} }));
    await pool.query("UPDATE dispositivi_radio SET codice_scade_il = NOW() - INTERVAL '1 second' WHERE user_id = $1", [mezzo]);
    verifica('e per dieci minuti', (await altra.collega(scaduto)).stato === 401);

    const conCodice = await chiama(`/api/dispositivi-radio/${mezzo}/codice`, { method: 'POST', token: admin, body: {} });
    const aMano = conCodice.corpo.codice;
    const salvato = (await pool.query('SELECT codice_a_mano_impronta AS i FROM dispositivi_radio WHERE user_id = $1', [mezzo])).rows[0].i;
    verifica('c\'è anche un codice da scrivere a mano, e nel database non si ricava', /^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/.test(aMano) && !!conCodice.corpo.indirizzo
        && salvato !== crypto.createHash('sha256').update(aMano.replace('-', '')).digest('hex'), conCodice);
    verifica('un codice a mano sbagliato non entra', (await altra.collega('ZZZZZZZZ')).stato === 401);
    verifica('quello giusto sì, al posto del QR', (await t1.collega(aMano.replace('-', ''))).stato === 200);
    verifica('usato il codice, non valgono più né lui né il QR', (await altra.collega(aMano.replace('-', ''))).stato === 401 && (await altra.collega(codiceDi(conCodice))).stato === 401);

    const rientro = await t1.rientra(mezzo);
    verifica('rientra da solo firmando la sfida', rientro.stato === 200 && !!rientro.corpo.token, rientro);
    verifica('un\'altra chiave no', (await altra.rientra(mezzo)).corpo?.scollegato === true);
    const { sfida } = (await chiama('/api/dispositivo/sfida', { method: 'POST', body: {} })).corpo;
    verifica('la stessa sfida non vale due volte', (await t1.rientra(mezzo, sfida)).stato === 200 && (await t1.rientra(mezzo, sfida)).corpo?.sfida_scaduta === true);
    verifica('una sfida inventata non vale', (await t1.rientra(mezzo, `${Date.now() + 60000}.abc.def`)).stato === 409);
    const token = rientro.corpo.token;

    const contesto = await chiama('/api/app/contesto', { token });
    verifica('entra senza accettare le condizioni d\'uso, e l\'app sa che è una radio', contesto.stato === 200 && contesto.corpo.utente.dispositivo === true
        && contesto.corpo.capacita.join() === 'voce,voce.permanente', contesto);
    verifica('il contesto non dice altro: né emergenza, né squadra, né moduli', Object.keys(contesto.corpo).sort().join() === 'capacita,contratto,moduli,server,utente'
        && Object.keys(contesto.corpo.moduli).join() === 'voce', contesto.corpo);
    const vietate = ['/api/users/me', '/api/reports', '/api/location', '/api/squadre', '/api/documenti', '/api/voce/sala', '/api/voce/canali-permanenti', '/api/dispositivi-radio',
        '/api/sos', '/api/notifiche', '/api/emergencies/status', '/centro-operativo.html', '/API/voce/stato/', '/api/voce/messaggi/1/audio/../../../../reports'];
    const passate = [];
    for (const p of vietate) if (![403, 404].includes((await chiama(p, { token })).stato)) passate.push(p);
    verifica('fuori dalla radio il server gli rifiuta tutto', passate.length === 0, passate);
    const scritture = [['POST', '/api/sos'], ['POST', '/api/app/avvisi'], ['POST', '/api/app/rinnovo'], ['PUT', '/api/voce/mio-stato'], ['POST', '/api/location'], ['PUT', '/api/users/me/password']];
    const scritte = [];
    for (const [method, p] of scritture) if ((await chiama(p, { method, token, body: { stato: 'assente' } })).stato !== 403) scritte.push(p);
    verifica('anche SOS, avvisi, impronta e posizione', scritte.length === 0, scritte);
    verifica('il collegamento della sala gli è chiuso', await collega(token, { percorso: '/', tipo: 'Bearer' }).then(() => false, () => true));

    const elenchi = await Promise.all(['/api/users', '/api/admin/users'].map(p => chiama(p, { token: admin })));
    const invitabili = (await chiama(`/api/voce/persone-invitabili?canale=${canaleId}`, { token: capo.token })).corpo.persone;
    verifica('non compare fra gli utenti né fra le persone da invitare', elenchi.every(r => Array.isArray(r.corpo) && !r.corpo.some(u => u.id === mezzo)) && !invitabili.some(u => u.id === mezzo));
    verifica('dalla pagina Utenti non lo si tocca', (await chiama(`/api/admin/users/${mezzo}/reset-password`, { method: 'POST', token: admin, body: {} })).stato === 404
        && (await chiama(`/api/users/${mezzo}`, { method: 'DELETE', token: admin })).stato === 404
        && (await chiama(`/api/admin/users/${mezzo}/permessi`, { method: 'PUT', token: admin, body: { in_piu: ['voce.sala'] } })).stato === 404);

    const voce = await chiama('/api/voce/token', { method: 'POST', token, body: { dispositivo: 'mezzo' } });
    let M = await collega(voce.corpo.voce);
    aperti.push(M);
    const inizio = await M.aspetta(m => m.t === 'stato');
    verifica('ha il canale scelto dall\'amministratore, senza invito', inizio?.canali.length === 1 && inizio.canali[0].id === canale && inizio.canali[0].parla, inizio);
    const detto = await parla(M, canale);
    verifica('sul canale parla col suo nome', detto.id && (await pool.query('SELECT autore_nome FROM voce_messaggi WHERE id = $1', [detto.id])).rows[0].autore_nome === `Mezzo ${suffisso}`, detto);
    const storico = async () => (await chiama(`/api/voce/messaggi?canale=${canale}`, { token })).corpo?.messaggi || [];
    const audio = async () => (await fetch(`${BASE}/api/voce/messaggi/${detto.id}/audio`, { headers: { Authorization: `Bearer ${token}` } })).status;
    const recente = (await storico()).some(m => m.id === detto.id) && await audio() === 200;
    await pool.query("UPDATE voce_canali_membri SET entrato_il = NOW() - INTERVAL '3 days' WHERE user_id = $1", [mezzo]);
    await pool.query("UPDATE voce_messaggi SET registrato_il = NOW() - INTERVAL '25 hours' WHERE id = $1", [detto.id]);
    M.manda({ t: 'ciao', ultimo: 0 });
    verifica('riascolta le ultime 24 ore, non di più', recente && !(await storico()).some(m => m.id === detto.id) && await audio() === 403
        && (await M.aspetta(m => m.t === 'persi'))?.messaggi.length === 0);

    await chiama(`/api/dispositivi-radio/${mezzo}`, { method: 'PUT', token: admin, body: { nome: `Mezzo ${suffisso}`, canali: [] } });
    verifica('senza canali resta collegato, in attesa', !!(await M.aspetta(m => m.t === 'canali' && m.canali.length === 0)) && (await attesa(3500), M.chiuso === null));

    const libera = ['Kilo', 'Lima', 'Mike', 'Oscar', 'Papa'][Number(suffisso) % 5];
    squadraId = (await chiama('/api/squadre', { method: 'POST', token: admin, body: { nome_radio: libera, nome: 'Prova mezzi', caposquadra: anna.username, membri: [{ username: anna.username }] } })).corpo?.squadraId;
    const assegna = (body, chi = capo) => chiama(`/api/dispositivi-radio/${mezzo}/assegnazione`, { method: 'PUT', token: chi.token, body });
    verifica('un volontario non lo assegna', (await assegna({ tipo: 'squadra', id: squadraId }, anna)).stato === 403);
    verifica('chi coordina lo assegna a una squadra', (await assegna({ tipo: 'squadra', id: squadraId })).corpo?.assegnazione?.nome === libera);
    emergenzaAperta = (await chiama('/api/emergencies/open', { method: 'POST', token: admin, body: { external_code: `DR-${suffisso}`, telegram: false } })).stato === 201;
    const aperta = await M.aspetta(m => m.t === 'stato' && m.emergenza, 8000);
    const canali = (m) => (m?.canali || []).map(c => `${c.id}${c.parla ? '+' : ''}`).sort().join(' ');
    verifica('aperta l\'emergenza ha il canale della squadra, generale e avvisi in ascolto', canali(aperta) === `avvisi generale squadra:${squadraId}+`, aperta);
    verifica('non manda SOS né messaggi prioritari', (await parla(M, `squadra:${squadraId}`, 'emergenza')).risposta?.t === 'negato'
        && (await parla(M, `squadra:${squadraId}`, 'alta')).risposta?.t === 'negato' && !(await pool.query('SELECT 1 FROM voce_sos WHERE autore_id = $1', [mezzo])).rowCount);
    verifica('parla sul canale della squadra', !!(await parla(M, `squadra:${squadraId}`)).id);
    verifica('dell\'emergenza sa solo che c\'è', Object.keys(aperta.emergenza).join() === 'id' && Object.keys((await chiama('/api/voce/stato', { token })).corpo.emergenza).join() === 'id'
        && !JSON.stringify((await chiama('/api/app/contesto', { token })).corpo).includes(`DR-${suffisso}`), aperta.emergenza);
    const A = await collega((await chiama('/api/voce/token', { method: 'POST', token: anna.token, body: {} })).corpo.voce);
    aperti.push(A);
    await A.aspetta(m => m.t === 'stato');
    M.ricevuti.length = 0;
    const uuidAiuto = crypto.randomUUID();
    A.manda({ t: 'parla', uuid: uuidAiuto, canale: `squadra:${squadraId}`, priorita: 'emergenza', posizione: { lat: 41.9, lon: 12.5 } });
    await A.aspetta(m => m.t === 'parla_ok');
    for (let i = 0; i < 12; i++) A.ws.send(Buffer.concat([Buffer.from([i >> 8, i & 255]), pacchetto()]));
    A.manda({ t: 'fine', uuid: uuidAiuto, pacchetti: 12 });
    const aiuto = (await A.aspetta(m => m.t === 'salvato'))?.id;
    const sentito = await M.aspetta(m => m.messaggio?.id === aiuto);
    const riletto = (await chiama(`/api/voce/messaggi?canale=squadra:${squadraId}`, { token })).corpo.messaggi.find(m => m.id === aiuto);
    const diAnna = (await chiama(`/api/voce/messaggi?canale=squadra:${squadraId}`, { token: anna.token })).corpo.messaggi.find(m => m.id === aiuto);
    verifica('sente l\'SOS di un altro ma non riceve dove si trova', !!diAnna?.posizione && sentito?.messaggio.posizione === null && riletto?.posizione === null && riletto.report_id === null,
        { diAnna: diAnna?.posizione, sentito, riletto });
    verifica('non è fra i membri della squadra', !(await pool.query('SELECT 1 FROM squadra_membri sm JOIN users u ON u.username = sm.username WHERE u.id = $1', [mezzo])).rowCount);
    const sala = (await chiama('/api/voce/sala', { token: capo.token })).corpo;
    verifica('la sala lo vede a parte, con la squadra, e non fra le persone', sala.dispositivi.some(d => d.id === mezzo && d.squadra_id === squadraId && d.collegato === 'app')
        && !sala.rubrica.some(p => p.id === mezzo) && sala.squadre.find(s => s.id === squadraId).membri.length === 1, sala.dispositivi);
    verifica('la sala non gli apre un canale diretto', (await chiama('/api/voce/diretti', { method: 'POST', token: capo.token, body: { user_id: mezzo } })).stato === 404);

    M.ricevuti.length = 0;
    await assegna({ tipo: 'persona', id: bruno.id });
    verifica('assegnato a chi non è in squadra, in emergenza tace', canali(await M.aspetta(m => m.t === 'canali')) === '' && M.chiuso === null);
    M.ricevuti.length = 0;
    await chiama(`/api/squadre/${squadraId}`, { method: 'PUT', token: admin, body: { nome_radio: libera, nome: 'Prova mezzi', caposquadra: anna.username, membri: [{ username: anna.username }, { username: bruno.username }] } });
    verifica('messo in squadra il volontario, la radio lo segue', canali(await M.aspetta(m => m.t === 'canali' && m.canali.length)) === `avvisi generale squadra:${squadraId}+`, M.ricevuti);
    M.ricevuti.length = 0;
    await assegna({ tipo: 'persona', id: anna.id });
    await attesa(3500);
    verifica('assegnato al caposquadra non ne prende la parola sul generale', (await parla(M, 'generale')).risposta?.t === 'negato');

    await pool.query('UPDATE users SET voce_parla = false WHERE id = $1', [ester.id]);
    await chiama(`/api/squadre/${squadraId}`, { method: 'PUT', token: admin, body: { nome_radio: libera, nome: 'Prova mezzi', caposquadra: anna.username, membri: [{ username: anna.username }, { username: ester.username }] } });
    await assegna({ tipo: 'persona', id: ester.id });
    await attesa(500);
    verifica('assegnato a un esterno che ascolta soltanto, ascolta soltanto', (await parla(M, `squadra:${squadraId}`)).risposta?.t === 'negato');
    const temporaneo = (await chiama('/api/esterni-temporanei', { method: 'POST', token: capo.token, body: { nome: 'Tina Temporanea', squadra_id: squadraId } })).corpo;
    M.ricevuti.length = 0;
    verifica('si assegna anche a un esterno temporaneo', (await assegna({ tipo: 'persona', id: temporaneo.id })).stato === 200 && !!(await parla(M, `squadra:${squadraId}`)).id);
    const coc = (await pool.query('SELECT id FROM squadre WHERE coc')).rows[0];
    if (coc) verifica('non si assegna alla Sala operativa', (await assegna({ tipo: 'squadra', id: coc.id })).stato === 400);
    verifica('né a un altro dispositivo, né a un tipo inventato', (await assegna({ tipo: 'persona', id: mezzo })).stato === 404 && (await assegna({ tipo: 'drone', id: 1 })).stato === 400);

    await chiama('/api/emergencies/close', { method: 'POST', token: admin, body: {} });
    emergenzaAperta = false;
    verifica('finita l\'emergenza l\'assegnazione al temporaneo cade', (await pool.query('SELECT persona_id FROM dispositivi_radio WHERE user_id = $1', [mezzo])).rows[0].persona_id === null);
    await attesa(3500);
    verifica('e la radio resta collegata', M.chiuso === null);

    const t2 = telefono();
    const secondo = await t2.collega(codiceDi(await chiama(`/api/dispositivi-radio/${mezzo}/codice`, { method: 'POST', token: admin, body: {} })));
    await attesa(3500);
    verifica('collegando un altro telefono il primo si spegne', secondo.stato === 200 && M.chiuso === 4003 && (await t1.rientra(mezzo)).corpo?.scollegato === true
        && (await chiama('/api/app/contesto', { token })).stato === 401, M.chiuso);
    M = await collega((await chiama('/api/voce/token', { method: 'POST', token: secondo.corpo.token, body: {} })).corpo.voce);
    aperti.push(M);
    await M.aspetta(m => m.t === 'stato');
    await chiama(`/api/dispositivi-radio/${mezzo}/scollega`, { method: 'POST', token: admin, body: {} });
    await attesa(3500);
    verifica('scollegato, la radio si chiude in pochi secondi e non rientra', M.chiuso === 4003 && (await t2.rientra(mezzo)).corpo?.scollegato === true, M.chiuso);

    let limitato = false;
    for (let i = 0; i < 25 && !limitato; i++) limitato = (await altra.collega('YYYYYYYY')).stato === 429;
    verifica('dopo una ventina di codici sbagliati la rete si ferma', limitato);

    const registro = (await pool.query("SELECT action, details FROM audit_log WHERE entity_type = 'dispositivo_radio' AND entity_id = $1", [String(mezzo)])).rows;
    verifica('tutto è nel registro delle operazioni, senza il codice', ['creato', 'collegato', 'nuovo_qr', 'modificato', 'assegnato', 'scollegato'].every(a => registro.some(r => r.action === `dispositivo_radio.${a}`))
        && !JSON.stringify(registro).includes(codice) && !JSON.stringify(registro).includes(aMano), registro.map(r => r.action));
    verifica('eliminato, sparisce dall\'elenco', (await chiama(`/api/dispositivi-radio/${mezzo}`, { method: 'DELETE', token: admin })).stato === 200
        && !(await chiama('/api/dispositivi-radio', { token: admin })).corpo.dispositivi.some(d => d.id === mezzo));
} finally {
    for (const p of aperti) p.ws.close();
    if (emergenzaAperta) await chiama('/api/emergencies/close', { method: 'POST', token: admin, body: {} });
    if (squadraId) await chiama(`/api/squadre/${squadraId}`, { method: 'DELETE', token: admin });
    if (canaleId) await pool.query('DELETE FROM voce_canali WHERE id = $1', [canaleId]);
    if (mezzo) {
        await pool.query('DELETE FROM voce_messaggi WHERE autore_id = $1', [mezzo]);
        await pool.query('DELETE FROM users WHERE id = $1 AND dispositivo', [mezzo]).catch(() => {});
    }
    for (const p of persone) await chiama(`/api/users/${p.id}`, { method: 'DELETE', token: admin });
    await chiama('/api/branding/settings', { method: 'PUT', token: admin, body: { voce_enabled: impostazioni.voce_enabled ?? 'false', voce_canali_enabled: impostazioni.voce_canali_enabled ?? 'false' } });
    await pool.end();
}

console.log(falliti ? `\n${falliti} verifiche fallite.` : '\nTutte le verifiche superate.');
process.exit(falliti ? 1 : 0);
