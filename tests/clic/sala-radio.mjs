// La pagina Sala radio con il microfono finto di Chromium e due telefoni simulati.
//   ORION_URL=... ORION_ADMIN_PASSWORD=... node tests/clic/sala-radio.mjs (di solito da tests/clic-aree.mjs)
import crypto from 'crypto';
import { chromium } from 'playwright';
import WebSocket from 'ws';
import { BASE, CARTELLA_FOTO, accediNelContesto, api, assesta, seguiRichieste } from './aiuto.mjs';
import { PASSWORD_PROVA, prendiVisione } from '../accesso-prova.mjs';
import { leggiOggOpus } from '../../src/voceOgg.js';

const attendi = (ms) => new Promise(r => setTimeout(r, ms));
const esiti = [];
const controlla = (d, ok, x = '') => { esiti.push(ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${d}${ok ? '' : ` -> ${typeof x === 'string' ? x : JSON.stringify(x)}`}`); };

const b = await chromium.launch({ executablePath: process.env.ORION_CHROMIUM || undefined, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const admin = (await accediNelContesto(await b.newContext(), process.env.ORION_ADMIN_USER || 'admin', process.env.ORION_ADMIN_PASSWORD)).token;
const impostazioniDiPrima = (await api(admin, '/api/branding/settings')).corpo;
let canaliSquadraDiPrima = null;
if ((await api(admin, '/api/emergencies/status')).corpo?.active) await api(admin, '/api/emergencies/close', { method: 'POST', body: {} });
await api(admin, '/api/branding/settings', { method: 'PUT', body: { voce_enabled: 'true' } });
await api(admin, '/api/emergencies/open', { method: 'POST', body: { external_code: `SR-${Date.now().toString().slice(-5)}` } });
await attendi(5500);

const suffisso = Date.now().toString().slice(-5);
const persone = {};
async function nuovaPersona(nome, extra) {
    const n = (await api(admin, '/api/users', { method: 'POST', body: { nome, cognome: `Radio${suffisso}`, ...extra } })).corpo;
    const q = new URL(n.magicLink).searchParams;
    await fetch(`${BASE}/api/auth/reset-password`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: q.get('token'), id: Number(q.get('id')), newPassword: PASSWORD_PROVA }) });
    const token = (await (await fetch(`${BASE}/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: n.username, password: PASSWORD_PROVA }) })).json()).token;
    await prendiVisione(BASE, token);
    persone[nome] = { id: n.id, username: n.username, nome: `${nome} Radio${suffisso}`, token };
}
await nuovaPersona('Olga', { ruoli: ['operatore_radio'] });
await nuovaPersona('Mario', { role: 'volontario' });
await nuovaPersona('Nina', { role: 'volontario' });

const usati = new Set(((await api(admin, '/api/squadre')).corpo || []).map(s => s.nome_radio));
const liberi = ['Alfa', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel'].filter(n => !usati.has(n));
const squadre = [];
for (const [nome, capo] of [[liberi[0], 'Mario'], [liberi[1], 'Nina']]) {
    const r = await api(admin, '/api/squadre', { method: 'POST', body: { nome_radio: nome, nome: 'Prova sala radio', caposquadra: persone[capo].username, membri: [{ username: persone[capo].username }] } });
    squadre.push({ id: r.corpo?.squadraId, nome });
}
const [prima, seconda] = squadre;

function telefono(chi) {
    const t = { ricevuti: [] };
    t.pronto = (async () => {
        const voce = (await api(chi.token, '/api/voce/token', { method: 'POST', body: {} })).corpo?.voce;
        t.ws = new WebSocket(BASE.replace('http', 'ws') + '/voce', { headers: { Authorization: `Voce ${voce}` } });
        t.ws.on('message', (d, b) => { if (!b) t.ricevuti.push(JSON.parse(d.toString())); });
        await new Promise((ok, no) => { t.ws.on('open', ok); t.ws.on('error', no); });
    })();
    t.aspetta = async (f, ms = 8000) => { const fine = Date.now() + ms; while (Date.now() < fine) { const m = t.ricevuti.find(f); if (m) return m; await attendi(100); } return null; };
    t.parla = async (canale, pacchetti) => {
        const uuid = crypto.randomUUID();
        t.ws.send(JSON.stringify({ t: 'parla', uuid, canale }));
        if (!(await t.aspetta(m => m.uuid === uuid && m.t === 'parla_ok'))) return null;
        for (let i = 0; i < pacchetti.length; i++) { t.ws.send(Buffer.concat([Buffer.from([i >> 8, i & 255]), pacchetti[i]])); await attendi(60); }
        t.ws.send(JSON.stringify({ t: 'fine', uuid, pacchetti: pacchetti.length }));
        return t.aspetta(m => m.uuid === uuid && m.t === 'salvato');
    };
    return t;
}
const mario = telefono(persone.Mario);
const nina = telefono(persone.Nina);
await Promise.all([mario.pronto, nina.pronto]);

try {
    const ctx = seguiRichieste(await b.newContext({ permissions: ['microphone'], viewport: { width: 1440, height: 900 } }));
    await accediNelContesto(ctx, persone.Olga.username, PASSWORD_PROVA);
    const p = await ctx.newPage();
    const errori = [];
    p.on('pageerror', e => errori.push(e.message));
    await p.goto(BASE + '/centro-operativo.html');
    await p.waitForSelector('#sala-radio-btn:not([hidden])', { timeout: 15000 }).catch(() => {});
    await p.waitForSelector('#apri-sala-radio', { timeout: 10000 }).catch(() => {});
    controlla('dal centro operativo la sala radio si apre dalla testata, dal pannello della voce e dal menu',
        await p.isVisible('#sala-radio-btn') && await p.getAttribute('#apri-sala-radio', 'href') === '/sala-radio.html'
        && await p.locator('#menu-scorrevole a[href="/sala-radio.html"]').count() === 1);
    await p.goto(BASE + '/sala-radio.html');
    await p.waitForSelector('#sr-pagina:not([hidden])', { timeout: 15000 }).catch(() => {});
    await p.waitForSelector(`#sr-squadre [data-canale="squadra:${prima.id}"]`, { timeout: 10000 }).catch(() => {});
    controlla('la pagina si apre scura, con il silenzio radio in alto', await p.evaluate(() => document.documentElement.dataset.theme) === 'dark'
        && /Silenzio radio/.test(await p.textContent('#sr-ti-parla')));
    controlla('le squadre in una colonna, i capisquadra nell\'altra', await p.locator(`#sr-squadre [data-canale="squadra:${seconda.id}"]`).count() === 1
        && /Capisquadra/.test(await p.textContent('#sr-persone')) && (await p.textContent('#sr-persone')).includes(persone.Mario.nome));
    controlla('senza scelta il riquadro invita a scegliere, e sotto c\'è lo storico del Generale, segnato in cima ai canali', await p.locator('.sr-riquadro-vuoto').count() === 1
        && await p.locator('#sr-squadre .sr-canale-generale.sr-scelta').count() === 1
        && (await p.textContent('#sr-storico-titolo')).includes('Generale'));
    if (await p.isVisible('#voce-fascia-attiva')) await p.click('#voce-fascia-attiva button');
    await assesta(p, 1500);
    await p.screenshot({ path: `${CARTELLA_FOTO}/sr-pagina.png` });

    mario.ricevuti.length = 0;
    await p.hover('#sr-generale');
    await p.mouse.down();
    await attendi(2200);
    controlla('tenendo premuto il tasto grande si parla sul Generale e la striscia lo dice', /Stai parlando/.test(await p.textContent('#sr-ti-parla'))
        && /SUL GENERALE/.test(await p.textContent('#sr-ti-parla')));
    await p.mouse.up();
    const sulGenerale = await mario.aspetta(m => m.t === 'inizio' && m.messaggio.canale === 'generale');
    controlla('e il telefono lo riceve sul Generale', !!sulGenerale);
    await mario.aspetta(m => m.t === 'fine' && m.id === sulGenerale?.messaggio?.id);
    await attendi(500);
    const audio = await fetch(`${BASE}/api/voce/messaggi/${sulGenerale?.messaggio?.id}/audio`, { headers: { Authorization: `Bearer ${persone.Mario.token}` } });
    let veri = [];
    try { veri = leggiOggOpus(Buffer.from(await audio.arrayBuffer())).pacchetti; } catch { /* resta vuoto */ }

    await p.click(`#sr-squadre [data-canale="squadra:${prima.id}"]`);
    await assesta(p, 800);
    controlla(`scegliendo ${prima.nome} compare il riquadro-tasto e lo storico di ${prima.nome}`, (await p.textContent('.sr-riquadro-testa')).includes(`PARLI SOLO AD ${prima.nome.toUpperCase()}`)
        && (await p.textContent('#sr-storico-titolo')).includes(prima.nome) && /Ti sentono in 1/.test(await p.textContent('#sr-riquadro-tasto')));
    mario.ricevuti.length = 0;
    await p.keyboard.down(' ');
    await attendi(1500);
    await p.keyboard.up(' ');
    controlla('la barra spaziatrice parla sempre sul Generale, anche con una squadra scelta', !!(await mario.aspetta(m => m.t === 'inizio' && m.messaggio.canale === 'generale')));
    controlla('con una squadra scelta il Generale in cima ai canali non è segnato', await p.locator('#sr-squadre .sr-canale-generale.sr-scelta').count() === 0);
    await p.click('#sr-squadre [data-canale="generale"]');
    await assesta(p, 600);
    controlla('toccando Generale in cima ai canali si torna al Generale: storico del Generale e nessun riquadro di squadra',
        await p.locator('#sr-squadre .sr-canale-generale.sr-scelta').count() === 1 && (await p.textContent('#sr-storico-titolo')) === 'Storico del Generale'
        && await p.locator('.sr-riquadro-vuoto').count() === 1);
    const primaDiParlare = await p.locator('#sr-storico li').count();
    await p.keyboard.down(' ');
    await attendi(1500);
    await p.keyboard.up(' ');
    await p.waitForFunction((n) => document.querySelectorAll('#sr-storico li').length > n, primaDiParlare, { timeout: 8000 }).catch(() => {});
    controlla('quello che la sala dice sul Generale compare subito nel suo storico, senza ricaricare',
        await p.locator('#sr-storico li').count() === primaDiParlare + 1 && (await p.textContent('#sr-storico li:first-child')).includes(persone.Olga.nome.split(' ')[0]));
    await p.click(`#sr-squadre [data-canale="squadra:${prima.id}"]`);
    await assesta(p, 600);
    await mario.aspetta(m => m.t === 'fine');

    mario.ricevuti.length = 0;
    nina.ricevuti.length = 0;
    await p.click('#sr-riquadro-tasto');
    await attendi(1200);
    controlla('un clic di passaggio sul riquadro non apre il microfono', !mario.ricevuti.some(m => m.t === 'inizio'));
    await p.hover('#sr-riquadro-tasto');
    await p.mouse.down();
    await attendi(2000);
    controlla('tenendolo premuto la trasmissione parte e il riquadro dice chi sente', /ti sente solo/.test(await p.textContent('#sr-riquadro-tasto')));
    await p.mouse.up();
    const allaSquadra = await mario.aspetta(m => m.t === 'inizio');
    controlla(`la sente solo ${prima.nome}`, allaSquadra?.messaggio?.canale === `squadra:${prima.id}` && !nina.ricevuti.some(m => m.t === 'inizio' && m.messaggio.canale === `squadra:${prima.id}`), allaSquadra);
    await mario.aspetta(m => m.t === 'fine');

    await p.click('#sr-riquadro-chiudi');
    await attendi(1500);
    const visti = [];
    let fotografata = false;
    const osserva = setInterval(async () => {
        const testo = await p.textContent('#sr-ti-parla').catch(() => '');
        visti.push(testo);
        if (!fotografata && testo.includes('Poi:')) { fotografata = true; await p.screenshot({ path: `${CARTELLA_FOTO}/sr-ti-parla.png` }).catch(() => {}); }
    }, 200);
    const [m1, m2] = await Promise.all([mario.parla(`squadra:${prima.id}`, veri), attendi(250).then(() => nina.parla(`squadra:${seconda.id}`, veri))]);
    await mario.aspetta(m => m.t === 'riprodotto' && m.id === m1?.id, 15000);
    await nina.aspetta(m => m.t === 'riprodotto' && m.id === m2?.id, 15000);
    clearInterval(osserva);
    const conMario = visti.findIndex(t => t.includes(persone.Mario.nome));
    const conNina = visti.findIndex(t => t.includes(persone.Nina.nome) && !t.includes('Poi:'));
    controlla('due messaggi insieme si sentono uno dopo l\'altro, e la striscia dice chi viene dopo', veri.length > 10 && conMario >= 0 && conNina > conMario
        && visti.some(t => t.includes(persone.Mario.nome) && t.includes(`Poi: ${persone.Nina.nome}`)), visti.filter(Boolean).slice(0, 12));

    await p.click('#sr-rubrica-btn');
    await p.fill('#sr-rubrica-cerca', 'Nina');
    await assesta(p, 600);
    await p.click(`#sr-rubrica-elenco [data-persona="${persone.Nina.id}"]`);
    await p.waitForSelector('#sr-riquadro-tasto:not([disabled])', { timeout: 10000 }).catch(() => {});
    controlla('la rubrica trova una persona e la sceglie, chiudendosi', await p.isHidden('#sr-rubrica')
        && (await p.textContent('.sr-riquadro-testa')).includes(`PARLI SOLO CON ${persone.Nina.nome.toUpperCase()}`)
        && !!(await nina.aspetta(m => m.t === 'canali' && m.canali.some(c => c.id === `diretto:${persone.Nina.id}`))));
    await p.screenshot({ path: `${CARTELLA_FOTO}/sr-diretto.png` });
    p.on('dialog', d => d.accept('Raggiunto, sta bene'));
    mario.ricevuti.length = 0;
    const sos = (async () => {
        const uuid = crypto.randomUUID();
        mario.ws.send(JSON.stringify({ t: 'parla', uuid, canale: `squadra:${prima.id}`, priorita: 'emergenza', posizione: { lat: 45.4, lon: 11.9 } }));
        if (!(await mario.aspetta(m => m.uuid === uuid && m.t === 'parla_ok'))) return null;
        for (let i = 0; i < veri.length; i++) { mario.ws.send(Buffer.concat([Buffer.from([i >> 8, i & 255]), veri[i]])); await attendi(60); }
        mario.ws.send(JSON.stringify({ t: 'fine', uuid, pacchetti: veri.length }));
        return uuid;
    })();
    await p.waitForSelector('.sos-nuovo .sos-prendo', { timeout: 10000 }).catch(() => {});
    controlla('un SOS apre la fascia rossa in alto, con mappa, diario e "Prendo in carico"', await p.isVisible('.sos-mappa') && /SOS mandato/.test(await p.textContent('.sos-diario'))
        && (await p.textContent('#sos-fasce')).includes(persone.Mario.nome) && await p.locator(`#sr-squadre [data-canale="squadra:${prima.id}"].sr-con-sos`).count() === 1);
    await p.screenshot({ path: `${CARTELLA_FOTO}/sr-sos.png` });
    const uuidSos = await sos;
    await p.click('.sos-prendo');
    controlla('presa in carico, chi l\'ha mandato lo sa sul telefono', !!(await mario.aspetta(m => m.t === 'presa_in_carico' && m.uuid === uuidSos)));
    await p.waitForSelector('.sos-preso .sos-chiudi', { timeout: 8000 }).catch(() => {});
    controlla('resta in alto finché chi l\'ha preso non lo chiude', /lo segue/.test(await p.textContent('#sos-fasce')) && !/Prendo in carico/.test(await p.textContent('#sos-fasce')));
    await p.click('.sos-chiudi');
    await p.waitForFunction(() => !document.querySelector('.sos-carta'), null, { timeout: 8000 }).catch(() => {});
    controlla('chiuso con una nota, sparisce', await p.locator('.sos-carta').count() === 0);

    canaliSquadraDiPrima = (await api(admin, '/api/branding/settings/full')).corpo?.voce_canali_squadra ?? '';
    await api(admin, '/api/branding/settings', { method: 'PUT', body: { voce_canali_squadra: 'false' } });
    await p.reload();
    await p.waitForSelector('#sr-squadre .sr-senza-canale', { timeout: 15000 }).catch(() => {});
    controlla('solo Generale: le squadre restano in elenco ma non si scelgono, e si parla sul Generale',
        await p.locator('#sr-squadre .sr-senza-canale').count() === squadre.length && await p.locator('#sr-squadre [data-canale^="squadra:"]').count() === 0
        && await p.locator('#sr-squadre .sr-canale-generale.sr-scelta').count() === 1 && await p.waitForSelector('#sr-generale:not([disabled])', { timeout: 8000 }).then(() => true, () => false));
    await p.screenshot({ path: `${CARTELLA_FOTO}/sr-solo-generale.png` });
    await api(admin, '/api/branding/settings', { method: 'PUT', body: { voce_canali_squadra: canaliSquadraDiPrima } });
    controlla('nessun errore nella pagina', errori.length === 0, errori);

    const ctxV = await b.newContext();
    await accediNelContesto(ctxV, persone.Mario.username, PASSWORD_PROVA);
    const v = await ctxV.newPage();
    await v.goto(BASE + '/sala-radio.html');
    await v.waitForSelector('#sr-vuota:not([hidden])', { timeout: 10000 }).catch(() => {});
    controlla('a un volontario la pagina dice che è per chi fa la sala', /per chi fa la sala/.test(await v.textContent('#sr-vuota')) && await v.isHidden('#sr-pagina'));
} finally {
    mario.ws?.close();
    nina.ws?.close();
    await b.close();
    await api(admin, '/api/emergencies/close', { method: 'POST', body: {} });
    for (const s of squadre) if (s.id) await api(admin, `/api/squadre/${s.id}`, { method: 'DELETE' });
    for (const x of Object.values(persone)) await api(admin, `/api/users/${x.id}`, { method: 'DELETE' });
    if (canaliSquadraDiPrima !== null) await api(admin, '/api/branding/settings', { method: 'PUT', body: { voce_canali_squadra: canaliSquadraDiPrima } });
    await api(admin, '/api/branding/settings', { method: 'PUT', body: { voce_enabled: impostazioniDiPrima?.voce_enabled ?? 'false' } });
}
process.exit(esiti.every(Boolean) ? 0 : 1);
