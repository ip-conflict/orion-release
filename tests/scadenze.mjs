// Cruscotto della segreteria e blocco delle squadre guardano le stesse visite e gli stessi corsi, e il blocco non si
// aggira scrivendo il nome utente in maiuscolo. Accende la segreteria e la rimette com'era, crea due volontari e una squadra.
//   ORION_URL=http://localhost:3010 ORION_ADMIN_PASSWORD=... node tests/scadenze.mjs

import 'dotenv/config';
import pg from 'pg';
import { accediConFetch } from './accesso-prova.mjs';

const BASE = (process.env.ORION_URL || 'http://localhost:3000').replace(/\/$/, '');
const pool = new pg.Pool({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 5432), user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE });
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
const giorno = (giorni) => new Date(Date.now() + giorni * 86400000).toISOString().slice(0, 10);

console.log('\nScadenze, cruscotto e requisiti di squadra');
const token = (await accediConFetch(BASE, process.env.ORION_ADMIN_USER || 'admin', process.env.ORION_ADMIN_PASSWORD)).token;
const suffisso = Date.now().toString().slice(-6);
const segreteriaPrima = (await chiama('/api/branding/settings/full', { token })).corpo?.segreteria_config;
const persone = [];
let squadraId = null;
const visita = (persona, tipo, fatta, scade) => chiama(`/api/admin/users/${persona.id}/medical-records`, { method: 'POST', token, body: { visit_type_id: tipo, last_visit_date: fatta, expiry_date: scade, status: 'Idoneo' } });
const corso = (persona, id, preso, scade) => chiama(`/api/admin/users/${persona.id}/courses`, { method: 'POST', token, body: { course_id: id, acquisition_date: preso, expiry_date: scade } });
const cruscotto = async () => (await chiama('/api/admin/segreteria/dashboard', { token })).corpo;

try {
    await chiama('/api/branding/settings', { method: 'PUT', token, body: { segreteria_config: JSON.stringify({ enabled: true, block_on_medical: true, block_on_course: true }) } });
    for (const nome of ['Regola', 'Scaduta']) persone.push((await chiama('/api/users', { method: 'POST', token, body: { nome, cognome: `Scadenze${suffisso}`, role: 'volontario' } })).corpo);
    const [inRegola, scaduta] = persone;
    const tipi = (await chiama('/api/admin/medical-visit-types', { token })).corpo;
    const idoneita = tipi.find(t => /idoneit/i.test(t.name));
    const altra = tipi.find(t => t.id !== idoneita.id)
        || (await pool.query('INSERT INTO medical_visit_types (name) VALUES ($1) RETURNING id', [`Visita oculistica ${suffisso}`])).rows[0];
    const corsi = (await chiama('/api/admin/courses-catalog', { token })).corpo;
    const base = corsi.find(c => /base/i.test(c.name)) || corsi[0];

    await visita(inRegola, idoneita.id, giorno(-100), giorno(265));
    await visita(inRegola, altra.id, giorno(-10), giorno(5));
    await corso(inRegola, base.id, giorno(-800), giorno(-70));
    await corso(inRegola, base.id, giorno(-60), giorno(700));
    await visita(scaduta, idoneita.id, giorno(-800), giorno(-70));
    await visita(scaduta, altra.id, giorno(-10), giorno(400));
    await corso(scaduta, base.id, giorno(-800), giorno(-70));

    const c = await cruscotto();
    verifica('chi ha rinnovato il corso non risulta scaduto', !c.expired_courses.some(x => x.id === inRegola.id), c.expired_courses);
    verifica('chi non l\'ha rinnovato sì, una volta', c.expired_courses.filter(x => x.id === scaduta.id).length === 1, c.expired_courses);
    verifica('una visita di altro tipo non mette fra gli irregolari chi è idoneo', !c.expiring_medical.some(x => x.id === inRegola.id), c.expiring_medical);
    verifica('e non nasconde chi ha l\'idoneità scaduta', c.expiring_medical.some(x => x.id === scaduta.id), c.expiring_medical);

    const usati = new Set(((await chiama('/api/squadre', { token })).corpo || []).map(s => s.nome_radio));
    const nome_radio = ['Zulu', 'Yankee', 'X-Ray', 'Whiskey', 'Victor', 'Uniform'].find(n => !usati.has(n));
    const creata = await chiama('/api/squadre', { method: 'POST', token, body: { nome_radio, nome: 'Prova requisiti', membri: [{ username: inRegola.username }] } });
    squadraId = creata.corpo?.squadraId;
    verifica('chi il cruscotto dà in regola entra in squadra', creata.stato === 201, creata);
    for (const [come, username] of [['com\'è', scaduta.username], ['in maiuscolo', scaduta.username.toUpperCase()]]) {
        const r = await chiama(`/api/squadre/${squadraId}`, { method: 'PUT', token, body: { nome_radio, nome: 'Prova requisiti', membri: [{ username: inRegola.username }, { username }] } });
        verifica(`chi ha la visita scaduta no, scritto ${come}`, r.stato === 400 && /Non può entrare/.test(r.corpo?.message || ''), r);
    }
} catch (e) {
    verifica('prova completata', false, e.stack);
} finally {
    if (squadraId) await chiama(`/api/squadre/${squadraId}`, { method: 'DELETE', token });
    for (const p of persone) await chiama(`/api/users/${p.id}`, { method: 'DELETE', token, body: { beni: [] } });
    await pool.query('DELETE FROM medical_visit_types WHERE name = $1', [`Visita oculistica ${suffisso}`]);
    if (segreteriaPrima == null) await pool.query("DELETE FROM branding_settings WHERE setting_key = 'segreteria_config'");
    else await chiama('/api/branding/settings', { method: 'PUT', token, body: { segreteria_config: typeof segreteriaPrima === 'string' ? segreteriaPrima : JSON.stringify(segreteriaPrima) } });
    await pool.end();
}

console.log(falliti ? `\n${falliti} prove fallite.` : '\nTutte le prove superate.');
process.exit(falliti ? 1 : 0);
