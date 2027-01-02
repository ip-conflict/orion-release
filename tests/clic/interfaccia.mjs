// Impostazioni a sezioni, menu a gruppi, schede sul telefono, filtri del calendario, archivio e squadre di chi le vede soltanto.
//   ORION_URL=http://localhost:3010 ORION_ADMIN_PASSWORD=... [ORION_CHROMIUM=...] [ORION_FOTO=cartella] node tests/clic/interfaccia.mjs (di solito da tests/clic-aree.mjs)
import { CARTELLA_FOTO, browser, contesto, entra, api, BASE, assesta } from './aiuto.mjs';
import { PASSWORD_PROVA } from '../accesso-prova.mjs';
const OUT = CARTELLA_FOTO;
const esiti = []; const controlla = (d, ok, x = '') => { esiti.push(ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${d}${ok ? '' : ` -> ${typeof x === 'string' ? x : JSON.stringify(x)}`}`); };
const b = await browser();
const { pagina: p, token: admin } = await entra(await contesto(b, { altezza: 650 }), 'admin', process.env.ORION_ADMIN_PASSWORD);
p.on('dialog', d => d.accept());
p.setDefaultTimeout(6000);
const foto = (pagina, nome) => pagina.screenshot({ path: `${OUT}/if-${nome}.png` });
const fuoriSchermo = (pagina) => pagina.evaluate(() => [...document.querySelectorAll('.admin-content button, .admin-content a, .admin-content select, .admin-content input')]
    .filter(e => e.checkVisibility() && (e.getBoundingClientRect().left < -1 || e.getBoundingClientRect().right > innerWidth + 1))
    .filter(e => !e.closest('.table-container, .leaflet-container')).map(e => (e.id || e.textContent || e.className).trim().slice(0, 40)));
const sezioniVisibili = (pagina) => pagina.locator('.sezione-impostazioni:visible, .sezione-esterna:visible').evaluateAll(l => l.map(e => e.id));

await p.goto(BASE + '/admin/dashboard-admin.html'); await assesta(p, 3000);
controlla('le Impostazioni si aprono sui Moduli, una sezione sola', (await sezioniVisibili(p)).join() === 'sez-moduli', await sezioniVisibili(p));
controlla('le opzioni dei moduli partono chiuse', await p.locator('#sez-moduli details[open]').count() === 0);
controlla('il titolo è quello del menu', (await p.textContent('h1')).trim() === 'Impostazioni' && (await p.title()).startsWith('Impostazioni'));
await foto(p, 'impostazioni');
await p.goto(BASE + '/admin/dashboard-admin.html#sez-mappa'); await p.reload(); await assesta(p, 3000);
controlla('un indirizzo con la sezione apre quella', (await sezioniVisibili(p)).join() === 'sez-mappa' && await p.getAttribute('.impostazioni-indice a.in-vista', 'href') === '#sez-mappa');
const zoom = await p.inputValue('#map-zoom');
await p.fill('#map-zoom', '99');
await p.click('.impostazioni-indice a[href="#sez-moduli"]'); await assesta(p, 800);
await p.click('#barra-salva button[type=submit], button[form="settings-form"][type=submit]'); await assesta(p, 1000);
controlla('un valore sbagliato in un\'altra sezione la riapre', (await sezioniVisibili(p)).join() === 'sez-mappa', await sezioniVisibili(p));
await p.fill('#map-zoom', zoom);
await p.click('.impostazioni-indice a[href="#sez-moduli"]'); await assesta(p, 500);
const rimando = p.locator('#badge-qr-rimando');
const suoi = p.locator('.modulo', { has: rimando }).locator('details');
await suoi.locator('summary').click();
const primaRimando = await rimando.inputValue();
await rimando.fill('non è un indirizzo');
await suoi.locator('summary').click();
await p.click('.impostazioni-indice a[href="#sez-posta"]'); await assesta(p, 500);
await p.click('button[form="settings-form"][type=submit], #barra-salva button[type=submit]'); await assesta(p, 800);
controlla('un campo che il browser rifiuta si ritrova aperto', await rimando.isVisible(), await sezioniVisibili(p));
await rimando.fill(primaRimando);

const piede = await p.locator('.menu-piede').boundingBox();
controlla('Profilo ed Esci restano sullo schermo anche a 650 pixel', piede && piede.y + piede.height <= 650, piede);

await p.goto(BASE + '/admin/archive.html'); await assesta(p, 2500);
if (!await p.locator('.ar-riga').count()) {
    await api(admin, '/api/emergencies/open', { method: 'POST', body: { external_code: `IF-${Date.now().toString().slice(-6)}` } });
    await api(admin, '/api/emergencies/close', { method: 'POST', body: {} });
    await p.reload(); await assesta(p, 2500);
}
controlla('senza scelta niente stampe né "Elimina per sempre"', !await p.isVisible('#ar-azioni') && !await p.isVisible('#delete-selected-emergency-btn'));
await p.locator('.ar-riga').first().click(); await assesta(p, 2000);
const stampa = await p.locator('#print-resoconto-link').boundingBox(), elimina = await p.locator('#delete-selected-emergency-btn').boundingBox();
controlla('scelta un\'emergenza: le stampe in alto, "Elimina per sempre" in fondo', stampa && elimina && elimina.y - stampa.y > 150, { stampa, elimina });
controlla('le stampe puntano all\'emergenza scelta', (await p.getAttribute('#print-resoconto-link', 'href')).endsWith(`=${await p.getAttribute('.ar-riga.scelta', 'data-id')}`));
await foto(p, 'archivio');

const usati = new Set(((await api(admin, '/api/squadre')).corpo || []).map(s => s.nome_radio));
const radio = ['Quebec', 'Romeo', 'Sierra', 'Tango', 'Victor'].find(n => !usati.has(n));
const squadra = (await api(admin, '/api/squadre', { method: 'POST', body: { nome_radio: radio, nome: 'Solo da vedere', membri: [] } })).corpo?.squadraId;
const volontario = (await api(admin, '/api/users', { method: 'POST', body: { nome: 'Vera', cognome: `Vede${Date.now().toString().slice(-5)}`, role: 'volontario' } })).corpo;
const q = new URL(volontario.magicLink).searchParams;
await api(admin, '/api/auth/reset-password', { method: 'POST', body: { token: q.get('token'), id: Number(q.get('id')), newPassword: PASSWORD_PROVA } });
const { pagina: v, token: suo } = await entra(await contesto(b), volontario.username, PASSWORD_PROVA);
await v.goto(BASE + '/admin/squadre.html'); await assesta(v, 2500);
controlla('nel menu del volontario non resta il titolo di un gruppo vuoto', !(await v.locator('.titolo-menu:visible').allTextContents()).includes('Amministrazione'));
controlla('un volontario non trova "Nuova squadra" né il cestino', !await v.isVisible('#admin-new-team-btn') && await v.locator('.delete-btn').count() === 0);
await v.locator(`tr[data-team-id="${squadra}"]`).click(); await assesta(v, 800);
controlla('toccando la squadra ne vede i membri, senza modificarla', await v.isVisible('#admin-team-detail-panel') && !await v.isVisible('#adminEditSquadraModal'));
await foto(v, 'squadra-sola-lettura');
const vietate = [['POST', '/api/squadre'], ['PUT', `/api/squadre/${squadra}`], ['PUT', `/api/squadre/${squadra}/caposquadra`], ['DELETE', `/api/squadre/${squadra}`]];
const stati = [];
for (const [method, percorso] of vietate) stati.push((await api(suo, percorso, { method, body: { nome_radio: 'Tango', membri: [] } })).stato);
controlla('e il server glielo nega', stati.every(s => s === 403), stati);
await p.goto(BASE + '/admin/squadre.html'); await assesta(p, 2500);
controlla('l\'amministratore crea e modifica come prima', await p.isVisible('#admin-new-team-btn') && await p.locator('.delete-btn').count() > 0);
if (squadra) await api(admin, `/api/squadre/${squadra}`, { method: 'DELETE', body: { beni: [] } });
await api(admin, `/api/admin/users/${volontario.id}`, { method: 'DELETE' });

const { pagina: t } = await entra(await contesto(b, { larghezza: 390, altezza: 844 }), 'admin', process.env.ORION_ADMIN_PASSWORD);
for (const pg of ['/admin/dashboard-admin.html', '/admin/dashboard-admin.html#sez-condizioni', '/admin/admin.html', '/admin/archive.html', '/calendario.html', '/admin/squadre.html']) {
    await t.goto('about:blank'); await t.goto(BASE + pg); await assesta(t, 2500);
    const fuori = await fuoriSchermo(t);
    controlla(`telefono, ${pg}: niente esce dallo schermo`, fuori.length === 0 && await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth), fuori);
    await foto(t, `telefono${pg.replace(/\W+/g, '-')}`);
}
await t.goto(BASE + '/admin/admin.html'); await assesta(t, 2500);
const righe = t.locator('#user-table-body tr');
controlla('telefono: gli utenti sono righe corte, senza azioni', (await righe.first().boundingBox()).height < 90 && !await t.locator('.edit-user-btn').first().isVisible());
await righe.first().locator('td').first().click(); await assesta(t, 400);
controlla('telefono: toccando una persona compaiono dati e azioni', await righe.first().locator('.edit-user-btn').isVisible());
await foto(t, 'telefono-utente-aperto');
await t.goto(BASE + '/calendario.html'); await assesta(t, 2500);
controlla('telefono: i filtri del calendario stanno dietro un pulsante', await t.isVisible('#apri-filtri') && !await t.isVisible('#filtri'));
await t.click('#apri-filtri'); await t.locator('#filtri button').first().click(); await assesta(t, 400);
controlla('telefono: il pulsante dice quanti filtri sono accesi', await t.isVisible('#filtri') && /\d su \d/.test(await t.textContent('#apri-filtri')), await t.textContent('#apri-filtri'));
await t.locator('.apri-menu').click(); await assesta(t, 400);
await foto(t, 'telefono-menu');
controlla('telefono: nel menu aperto c\'è Esci', await t.isVisible('#sidebar-esci'));

const errori = [...p.errori, ...v.errori, ...t.errori];
controlla('nessun errore di JavaScript', errori.length === 0, errori.slice(0, 5));
console.log(`\n${esiti.filter(Boolean).length}/${esiti.length} controlli superati`);
await b.close();
process.exit(esiti.every(Boolean) ? 0 : 1);
