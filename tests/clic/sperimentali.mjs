// Drone e bot di Telegram fra le Funzioni sperimentali: chi li ha già accesi li ritrova accesi, e da lì si comandano.
//   ORION_URL=... ORION_ADMIN_PASSWORD=... ORION_TELEGRAM_URL=http://127.0.0.1:3094 node tests/clic/sperimentali.mjs (di solito da tests/clic-aree.mjs)
import { CARTELLA_FOTO, browser, contesto, entra, api, BASE, assesta } from './aiuto.mjs';
import { TOKEN, servi } from '../telegram-finto.mjs';

const esiti = [];
const controlla = (d, ok, x = '') => { esiti.push(ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${d}${ok ? '' : ` -> ${typeof x === 'string' ? x : JSON.stringify(x)}`}`); };
const finto = await servi(Number(new URL(process.env.ORION_TELEGRAM_URL || 'http://127.0.0.1:3094').port));
const b = await browser();
const ctx = await contesto(b);
await ctx.route(/tile\.openstreetmap\.org|arcgisonline/, r => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.alloc(0) }));
const { pagina: p, token: admin } = await entra(ctx, 'admin', process.env.ORION_ADMIN_PASSWORD);
p.on('dialog', d => d.accept());
const impostazioni = async () => (await api(admin, '/api/branding/settings/full')).corpo || {};
const prima = await impostazioni();

await api(admin, '/api/branding/settings', { method: 'PUT', body: { drone_enabled: 'true' } });
await api(admin, '/api/sistema/telegram', { method: 'PUT', body: { token: TOKEN } });

await p.goto(`${BASE}/admin/dashboard-admin.html#sez-sperimentali`); await assesta(p, 4000);
const sezione = p.locator('#sez-sperimentali');
controlla('drone e Telegram stanno fra le Funzioni sperimentali, e non più fra i moduli',
    await sezione.locator('#enable-drone').count() === 1 && await sezione.locator('#telegram-token').count() === 1
    && await p.locator('#sez-moduli #enable-drone').count() === 0);
controlla('il drone che era acceso si ritrova acceso', await p.isChecked('#enable-drone'));
controlla('il bot che era configurato si ritrova configurato', /@orion_prova_bot/.test(await p.textContent('#stato-telegram')), await p.textContent('#stato-telegram'));
controlla('aprire la pagina non segna modifiche da salvare', await p.isHidden('#barra-salva'));

const massimo = String((await api(admin, '/api/drone/stato')).corpo?.max_dirette);
await p.fill('#drone-max-dirette', '5');
controlla('cambiato il massimo dei droni compare la barra con Salva', await p.isVisible('#barra-salva'));
await p.click('#barra-salva button[type=submit]'); await assesta(p, 2000);
controlla('il massimo dei droni si salva', String((await impostazioni()).drone_max_dirette) === '5' && await p.isHidden('#barra-salva'));
await p.fill('#drone-max-dirette', '0');
await p.click('#barra-salva button[type=submit]'); await assesta(p, 1000);
controlla('un massimo fuori misura non si salva', String((await impostazioni()).drone_max_dirette) === '5');
await p.fill('#drone-max-dirette', '5');

await p.locator('label.modern-toggle', { has: p.locator('#enable-drone') }).click(); await assesta(p, 1500);
controlla('spento l\'interruttore il drone si spegne subito, e lo dice', (await impostazioni()).drone_enabled === 'false'
    && /Drone spento/.test(await sezione.textContent()));
controlla('spegnere il drone non tocca il bot', (await api(admin, '/api/sistema/telegram')).corpo?.configurato === true);
await sezione.locator('#blocco-telegram').scrollIntoViewIfNeeded();
await p.locator('label.modern-toggle', { has: p.locator('#enable-drone') }).click(); await assesta(p, 1500);

await p.click('#btn-codice-telegram'); await assesta(p, 1500);
controlla('il codice per il gruppo si prende da qui', /\/collega \S+/.test(await p.textContent('#comando-telegram')), await p.textContent('#comando-telegram'));
await sezione.screenshot({ path: `${CARTELLA_FOTO}/sperimentali.png` });
await p.click('#btn-scollega-telegram'); await assesta(p, 1500);
controlla('Scollega toglie il bot', (await api(admin, '/api/sistema/telegram')).corpo?.configurato === false && await p.isHidden('#btn-codice-telegram'));
await p.fill('#telegram-token', TOKEN);
controlla('scrivere il codice del bot non lo mette fra le modifiche delle impostazioni', await p.isHidden('#barra-salva'));
await p.click('#btn-salva-telegram'); await assesta(p, 1500);
controlla('il bot si configura da qui', /@orion_prova_bot configurato/.test(await p.textContent('#esito-telegram')), await p.textContent('#esito-telegram'));

await p.click('.impostazioni-indice a[href="#sez-sperimentali"]'); await assesta(p, 1500);
controlla('dall\'indice si arriva alla sezione, che resta segnata', await p.locator('.impostazioni-indice a.in-vista').getAttribute('href') === '#sez-sperimentali');
controlla('nessun errore nella pagina delle impostazioni', p.errori.length === 0, p.errori);

await p.setViewportSize({ width: 360, height: 800 }); await assesta(p, 1000);
controlla('sul telefono la pagina delle impostazioni non scorre di lato', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
controlla('sul telefono la sezione sta nello schermo', await p.evaluate(() => [...document.querySelectorAll('#sez-sperimentali *')].every(e => e.getBoundingClientRect().right <= window.innerWidth + 1)));
await sezione.screenshot({ path: `${CARTELLA_FOTO}/sperimentali-telefono.png` });

await p.setViewportSize({ width: 1366, height: 800 });
await p.goto(`${BASE}/admin/sistema.html`); await assesta(p, 3000);
controlla('la pagina Sistema funziona senza il riquadro di Telegram', await p.locator('#pannello-telegram').count() === 0
    && await p.locator('#stato-drive .voce-stato').count() > 0 && await p.locator('#stato-firebase .voce-stato').count() > 0 && p.errori.length === 0, p.errori);
await p.screenshot({ path: `${CARTELLA_FOTO}/sistema.png`, fullPage: true });

await api(admin, '/api/sistema/telegram', { method: 'DELETE' });
await api(admin, '/api/branding/settings', { method: 'PUT', body: { drone_enabled: prima.drone_enabled === 'true' ? 'true' : 'false', drone_max_dirette: massimo } });
console.log(`\n${esiti.filter(Boolean).length}/${esiti.length} controlli superati`);
await b.close();
finto.chiudi?.();
process.exit(esiti.every(Boolean) ? 0 : 1);
