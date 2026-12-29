// Radio e sessione di servizio di chi ha la sessione scaduta: chiave del telefono, rientro ridotto in emergenza,
// sole rotte concesse, fine del servizio, radio spenta da Scollega ed Esci. Apre e chiude un'emergenza sua.
//   ORION_URL=http://localhost:3010 ORION_ADMIN_PASSWORD=... JWT_SECRET=... node tests/sessione-servizio.mjs

import 'dotenv/config';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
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
const manda = (percorso, token, body = {}, method = 'POST') => chiama(percorso, { method, token, body });

function collega(token, { percorso = '/voce', tipo = 'Voce', client = 'app' } = {}) {
    const ws = new WebSocket(BASE.replace(/^http/, 'ws') + percorso, { headers: { Authorization: `${tipo} ${token}`, ...(client ? { 'X-Orion-Client': client } : {}) } });
    const p = { ws, chiuso: null, ricevuti: [] };
    ws.on('message', (d, binario) => { if (!binario) p.ricevuti.push(JSON.parse(d.toString())); });
    ws.on('close', (codice) => { p.chiuso = codice; });
    return new Promise((ok, no) => { ws.on('open', () => ok(p)); ws.on('error', no); });
}
const rifiutato = (token, opzioni) => collega(token, opzioni).then(p => { p.ws.close(); return false; }, () => true);
async function chiudeEntro(p, ms = 8000) {
    for (const fine = Date.now() + ms; Date.now() < fine && p.chiuso === null;) await attesa(100);
    return p.chiuso !== null;
}

function telefono(nome) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const chiave = publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
    const firma = (testo) => crypto.sign('sha256', Buffer.from(testo), privateKey).toString('base64');
    const t = {
        id: null, chiave, firma,
        async registra(token) {
            const r = await manda('/api/servizio/chiave', token, { chiave, firma: firma(`orion-servizio-chiave:${chiave}`), dispositivo: nome });
            if (r.stato === 201) t.id = r.corpo.chiave;
            return r;
        },
        async rientra(id = t.id, sfida = null) {
            const s = sfida || (await manda('/api/servizio/sfida')).corpo.sfida;
            return manda('/api/servizio/accesso', undefined, { chiave: id, sfida: s, firma: firma(`orion-servizio-accesso:${id}:${s}`) });
        }
    };
    return t;
}

const admin = (await accediConFetch(BASE, process.env.ORION_ADMIN_USER || 'admin', process.env.ORION_ADMIN_PASSWORD)).token;
if ((await chiama('/api/emergencies/status', { token: admin })).corpo?.active) {
    console.log('Serve un\'istanza senza emergenze in corso.');
    process.exit(2);
}
const impostazioni = (await chiama('/api/branding/settings')).corpo || {};
const suffisso = Date.now().toString().slice(-5);
const persone = [];
const entra = async (p) => (await manda('/login', undefined, { username: p.username, password: PASSWORD_PROVA })).corpo.token;
async function nuovo(nome, ruoli = ['volontario']) {
    const n = (await manda('/api/users', admin, { nome, cognome: `Servizio${suffisso}`, ruoli })).corpo;
    const q = new URL(n.magicLink).searchParams;
    await manda('/api/auth/reset-password', undefined, { token: q.get('token'), id: Number(q.get('id')), newPassword: PASSWORD_PROVA });
    const p = { id: n.id, username: n.username };
    persone.push(p);
    p.token = (await accediConFetch(BASE, n.username, PASSWORD_PROVA)).token;
    await prendiVisione(BASE, p.token);
    return p;
}

console.log('\nSessione di servizio');
let emergenza = false, squadraId = null;
const aperti = [];
try {
    await chiama('/api/branding/settings', { method: 'PUT', token: admin, body: { voce_enabled: 'true' } });
    const anna = await nuovo('Anna');
    const carla = await nuovo('Carla', ['coordinatore']);
    const bruno = await nuovo('Bruno');

    const T = telefono('Telefono di Anna');
    verifica('la firma deve essere della chiave mandata', (await manda('/api/servizio/chiave', anna.token, { chiave: T.chiave, firma: telefono('x').firma(`orion-servizio-chiave:${T.chiave}`) })).stato === 400);
    const registrata = await T.registra(anna.token);
    verifica('appena entrati il telefono registra la sua chiave', registrata.stato === 201 && registrata.corpo.giorni === 14, registrata);
    verifica('rifatto l\'accesso, la stessa chiave resta una', (await T.registra(anna.token)).corpo?.chiave === registrata.corpo?.chiave);
    verifica('la chiave di un altro non si prende', (await T.registra(bruno.token)).stato === 409);
    await pool.query("UPDATE users SET sessioni_valide_dal = NOW() - INTERVAL '10 minutes' WHERE id = $1", [bruno.id]);
    const { iat, exp, jti, ...dati } = jwt.decode(bruno.token);
    const vecchia = jwt.sign({ ...dati, ems: Date.now() - 6 * 60 * 1000 }, process.env.JWT_SECRET, { expiresIn: '1d', algorithm: 'HS256', jwtid: crypto.randomUUID() });
    verifica('da una sessione di sei minuti fa non si registra', (await telefono('x').registra(vecchia)).stato === 403);
    const C = telefono('Telefono di Carla');
    await C.registra(carla.token);

    verifica('senza emergenza non si entra, ma la chiave resta', (await T.rientra()).corpo?.fuori_servizio === true);
    emergenza = (await manda('/api/emergencies/open', admin, { external_code: `SS-${suffisso}`, telegram: false })).stato === 201;
    verifica('a emergenza aperta, fuori squadra, nemmeno', (await T.rientra()).corpo?.fuori_servizio === true);

    const libero = ['Kilo', 'Lima', 'Mike', 'Oscar', 'Papa'][Number(suffisso) % 5];
    const squadra = (membri) => ({ nome_radio: libero, nome: 'Prova servizio', membri: membri.map(p => ({ username: p.username })) });
    squadraId = (await manda('/api/squadre', admin, squadra([anna, carla]))).corpo?.squadraId;
    const mia = (await manda('/api/reports', admin, { title: 'Della squadra', description: 'x', priority: 'High', location_address: 'Via Roma 1', latitude: 45.1, longitude: 11.2 })).corpo;
    const altrui = (await manda('/api/reports', admin, { title: 'Di altri', description: 'x', priority: 'High', location_address: 'Via Po 1', latitude: 45.1, longitude: 11.2 })).corpo;
    const mioId = mia.id ?? mia.report?.id ?? mia.reportId, altruiId = altrui.id ?? altrui.report?.id ?? altrui.reportId;
    await pool.query("INSERT INTO report_team_assignments (report_id, squadra_id, nome_radio) VALUES ($1, $2, $3)", [mioId, squadraId, libero]);

    const rientro = await T.rientra();
    verifica('in squadra si rientra firmando la sfida', rientro.stato === 200 && !!rientro.corpo.token, rientro);
    const s = rientro.corpo.token;
    verifica('un altro telefono con lo stesso numero di chiave no', (await C.rientra(T.id)).corpo?.chiave_tolta === true);
    const { sfida } = (await manda('/api/servizio/sfida')).corpo;
    verifica('la stessa sfida non vale due volte', (await T.rientra(T.id, sfida)).stato === 200 && (await T.rientra(T.id, sfida)).corpo?.sfida_scaduta === true);

    const contesto = (await chiama('/api/app/contesto', { token: s })).corpo;
    verifica('il contesto dice che è di servizio, senza profilo né documenti', contesto.servizio === true && contesto.squadra?.id === squadraId
        && ['emergenza', 'sos', 'voce'].every(c => contesto.capacita.includes(c)) && !['io', 'documenti', 'calendario', 'emergenza.sala'].some(c => contesto.capacita.includes(c)), contesto);
    const uuid = crypto.randomUUID();
    const sos = await manda('/api/sos', s, { uuid, lat: 45.1, lon: 11.2 });
    verifica('l\'SOS parte, si aggiorna e si annulla', sos.stato === 201 && (await manda(`/api/sos/${sos.corpo.id}/posizione`, s, { lat: 45.2, lon: 11.2 })).stato === 200
        && (await manda(`/api/sos/${sos.corpo.id}/annulla`, s)).stato === 200, sos);
    verifica('la posizione della squadra parte', (await manda('/api/location', s, { squadra_id: squadraId, latitude: 45.1, longitude: 11.2 })).stato < 300);
    const elenco = (await chiama('/api/reports?status_type=all', { token: s })).corpo;
    verifica('vede solo gli interventi della sua squadra', elenco.reports?.length === 1 && elenco.reports[0].id === mioId, elenco);
    verifica('e apre solo quelli', (await chiama(`/api/reports/${mioId}`, { token: s })).stato === 200 && (await chiama(`/api/reports/${altruiId}`, { token: s })).stato === 404);
    verifica('con la sessione completa li legge tutti, come prima', (await chiama(`/api/reports/${altruiId}`, { token: anna.token })).stato === 200);
    verifica('scrive una nota sul suo e non sugli altri', (await manda(`/api/reports/${mioId}/updates`, s, { update_text: 'Arrivati' })).stato < 300
        && (await manda(`/api/reports/${altruiId}/updates`, s, { update_text: 'No' })).stato === 403);
    verifica('cambia lo stato della squadra', (await manda(`/api/reports/${mioId}/teams/${squadraId}/stato`, s, { stato: 'partita' })).stato === 200);
    verifica('legge la mappa', (await chiama('/api/mappa/elementi', { token: s })).stato === 200 && (await chiama('/api/mappa/strade', { token: s })).stato === 200);

    const vietate = [['GET', '/api/users/me'], ['GET', '/api/users'], ['GET', '/api/documenti'], ['GET', '/api/squadre'], ['GET', '/api/emergencies/status'], ['GET', '/api/voce/sala'],
        ['GET', '/centro-operativo.html'], ['GET', '/profile.html'], ['GET', '/api/sessioni/dispositivi'], ['POST', '/api/servizio/chiave'], ['POST', '/api/app/rinnovo'], ['POST', '/api/app/avvisi'],
        ['POST', '/api/sessioni/chiudi-le-altre'], ['POST', '/api/telefoni'], ['POST', '/api/reports'], ['POST', '/api/mappa/elementi'], ['POST', `/api/sos/${sos.corpo.id}/chiudi`],
        ['PUT', '/api/users/me/password'], ['DELETE', `/api/reports/${mioId}`], ['GET', '/API/users/me/'], ['GET', '/api/reports/vicine'], ['GET', '/api/reports/1/../../users']];
    const passate = [];
    for (const [method, p] of vietate) {
        const r = await chiama(p, { method, token: s, ...(method === 'GET' ? {} : { body: {} }) });
        if (r.stato !== 403) passate.push(`${method} ${p} ${r.stato}`);
    }
    verifica('tutto il resto è rifiutato, anche ciò che darebbe un accesso più lungo', passate.length === 0, passate);

    const sc = (await C.rientra()).corpo.token;
    const cc = (await chiama('/api/app/contesto', { token: sc })).corpo;
    verifica('chi coordina rientra da volontario, senza permessi', cc.utente?.ruoli?.join() === 'volontario' && cc.utente.permessi.length === 0, cc.utente);
    verifica('e non vede gli SOS da sala né gli interventi altrui', (await chiama('/api/sos', { token: sc })).corpo?.sala !== true && (await chiama(`/api/reports/${altruiId}`, { token: sc })).stato === 404);

    const W = await collega(s, { percorso: '/', tipo: 'Bearer', client: null });
    aperti.push(W);
    await attesa(500);
    await manda(`/api/reports/${altruiId}/updates`, admin, { update_text: 'Riservato' });
    await manda(`/api/reports/${mioId}/updates`, admin, { update_text: 'Per la squadra' });
    await attesa(1000);
    const visti = W.ricevuti.map(m => Number(m.reportId ?? m.updatedReportId)).filter(Boolean);
    verifica('gli eventi sono filtrati anche senza dichiararsi app', visti.includes(mioId) && !visti.includes(altruiId), W.ricevuti);
    verifica('la sessione da sola non apre la radio da postazione', await rifiutato(s, { tipo: 'Bearer', client: null }));
    const voce = (await manda('/api/voce/token', s, { dispositivo: 'Telefono di Anna' })).corpo?.voce;
    const V = await collega(voce);
    aperti.push(V);
    verifica('la radio si accende', !!voce && V.chiuso === null);

    await pool.query("UPDATE chiavi_servizio SET verificata_il = NOW() - INTERVAL '15 days' WHERE id = $1", [T.id]);
    const scaduta = await chiama('/api/app/contesto', { token: s });
    verifica('dopo quattordici giorni dall\'accesso completo il servizio finisce', scaduta.stato === 401 && scaduta.corpo.motivo === 'servizio_finito' && (await T.rientra()).corpo?.chiave_tolta === true, scaduta);
    verifica('e si chiude anche il collegamento', await chiudeEntro(W));
    verifica('la radio invece resta accesa', V.chiuso === null);
    const annaDopo = await entra(anna);
    await T.registra(annaDopo);
    verifica('un nuovo accesso completo lo rimette in servizio', (await T.rientra()).stato === 200);

    await chiama(`/api/squadre/${squadraId}`, { method: 'PUT', token: admin, body: squadra([carla]) });
    verifica('tolto dalla squadra il servizio finisce subito', (await chiama('/api/app/contesto', { token: s })).corpo?.motivo === 'servizio_finito' && (await T.rientra()).corpo?.fuori_servizio === true);
    await chiama(`/api/squadre/${squadraId}`, { method: 'PUT', token: admin, body: squadra([anna, carla]) });

    const mieiDispositivi = async () => (await chiama('/api/sessioni/dispositivi', { token: annaDopo })).corpo;
    const radioAccesa = (await mieiDispositivi()).radio[0];
    verifica('il profilo elenca radio e telefono in servizio, senza chiavi', radioAccesa?.dispositivo === 'Telefono di Anna' && (await mieiDispositivi()).servizio.length === 1
        && !JSON.stringify(await mieiDispositivi()).includes(T.chiave));
    verifica('la radio di un altro non si spegne', (await chiama(`/api/sessioni/radio/${radioAccesa.id}`, { method: 'DELETE', token: carla.token })).stato === 404);
    await chiama(`/api/sessioni/radio/${radioAccesa.id}`, { method: 'DELETE', token: annaDopo });
    verifica('"Spegni" chiude la radio in pochi secondi', await chiudeEntro(V) && await rifiutato(voce));
    verifica('e toglie il servizio allo stesso telefono', (await T.rientra()).corpo?.chiave_tolta === true);

    const terza = await entra(anna);
    const rinnovo = (await manda('/api/app/rinnovo', terza, { dispositivo: 'Telefono con impronta' })).corpo.rinnovo;
    const conImpronta = (await manda('/api/app/rinnovo/accesso', undefined, { rinnovo })).corpo.token;
    await T.registra(conImpronta);
    const V2voce = (await manda('/api/voce/token', conImpronta, { dispositivo: 'altro nome' })).corpo.voce;
    const V2 = await collega(V2voce);
    aperti.push(V2);
    const r = (await mieiDispositivi()).rinnovi.find(x => x.dispositivo === 'Telefono con impronta');
    await chiama(`/api/app/rinnovo/${r.id}`, { method: 'DELETE', token: annaDopo });
    verifica('"Scollega" chiude radio, sessione e servizio del telefono', await chiudeEntro(V2) && (await chiama('/api/app/contesto', { token: conImpronta })).stato === 401
        && (await T.rientra()).corpo?.chiave_tolta === true, V2.chiuso);
    verifica('ma non chi ha scollegato', (await chiama('/api/app/contesto', { token: annaDopo })).stato === 200);

    const quarta = await entra(anna);
    await T.registra(quarta);
    const V3voce = (await manda('/api/voce/token', quarta, { dispositivo: 'Telefono di Anna' })).corpo.voce;
    await T.rientra();
    const V3 = await collega(V3voce);
    aperti.push(V3);
    const uscita = (await T.rientra()).corpo.token;
    await fetch(`${BASE}/api/voce/spegni`, { method: 'POST', headers: { Authorization: `Voce ${V3voce}` } });
    await manda('/logout', uscita, { servizio: T.id });
    verifica('"Esci" spegne la radio anche se viene da una sessione precedente', await chiudeEntro(V3) && (await T.rientra()).corpo?.chiave_tolta === true);

    const quinta = await entra(anna);
    await T.registra(quinta);
    const V4voce = (await manda('/api/voce/token', quinta, {})).corpo.voce;
    await pool.query("UPDATE token_voce SET usato_il = NOW() - INTERVAL '31 days' WHERE user_id = $1", [anna.id]);
    verifica('dopo trenta giorni senza uso la radio non si riaccende', await rifiutato(V4voce));
    const s5 = (await T.rientra()).corpo.token;
    await manda('/api/sessioni/chiudi-le-altre', quinta, { password: PASSWORD_PROVA });
    verifica('"Esci da tutti gli altri" toglie anche il servizio', (await chiama('/api/app/contesto', { token: s5 })).stato === 401 && (await T.rientra()).corpo?.chiave_tolta === true);

    const sc2 = (await C.rientra()).corpo.token;
    await manda('/api/emergencies/close', admin);
    emergenza = false;
    verifica('chiusa l\'emergenza il servizio finisce', (await chiama('/api/app/contesto', { token: sc2 })).corpo?.motivo === 'servizio_finito' && (await C.rientra()).stato === 403);
    const registro = (await pool.query("SELECT details FROM audit_log WHERE action = 'sessione.servizio' AND entity_id = $1", [String(anna.id)])).rowCount;
    verifica('i rientri sono nel registro delle operazioni', registro > 0);
} finally {
    for (const p of aperti) p.ws.close();
    if (emergenza) await manda('/api/emergencies/close', admin);
    if (squadraId) await chiama(`/api/squadre/${squadraId}`, { method: 'DELETE', token: admin });
    for (const p of persone) await chiama(`/api/users/${p.id}`, { method: 'DELETE', token: admin, body: { beni: [] } });
    await chiama('/api/branding/settings', { method: 'PUT', token: admin, body: { voce_enabled: impostazioni.voce_enabled ?? 'false' } });
    await pool.end();
}

console.log(falliti ? `\n${falliti} verifiche fallite.` : '\nTutte le verifiche superate.');
process.exit(falliti ? 1 : 0);
