// Password chieste a sessione aperta, uscita, sfide della verifica, registro del libretto, file rifiutati, documenti riservati.
//   ORION_URL=http://localhost:3010 ORION_ADMIN_PASSWORD=... node tests/accessi-e-file.mjs
// Va lanciata sulla macchina del server: legge il database (DB_*) e la cartella dei dati (ORION_DATI_DIR). Crea ed elimina persone.

import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import pg from 'pg';
import { fileURLToPath } from 'url';
import { PASSWORD_PROVA, PASSWORD_PROVA_NUOVA, accediConFetch, codiceTotp, passoAttuale, prendiVisione } from './accesso-prova.mjs';

const BASE = (process.env.ORION_URL || 'http://localhost:3000').replace(/\/$/, '');
const RADICE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATI = process.env.ORION_DATI_DIR ? path.resolve(process.env.ORION_DATI_DIR) : RADICE;
const CERTIFICATI = path.join(DATI, 'protected_uploads', 'certificates');
const pool = new pg.Pool({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 5432), user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE });
let falliti = 0;
const verifica = (descr, ok, dettaglio = '') => {
    console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${descr}${ok ? '' : ` -> ${typeof dettaglio === 'string' ? dettaglio : JSON.stringify(dettaglio)}`}`);
    if (!ok) falliti++;
};
const chiama = async (percorso, { method = 'GET', body, token, modulo } = {}) => {
    const r = await fetch(BASE + percorso, {
        method, body: modulo ?? (body ? JSON.stringify(body) : undefined),
        headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }
    });
    return { stato: r.status, corpo: await r.json().catch(() => null) };
};
const attesa = (ms) => new Promise(r => setTimeout(r, ms));
const pdf = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');
const modulo = (campo, contenuto, nome, tipo, campi = {}) => {
    const m = new FormData();
    for (const [k, v] of Object.entries(campi)) m.append(k, String(v));
    m.append(campo, new Blob([contenuto], { type: tipo }), nome);
    return m;
};
const certificati = () => (fs.existsSync(CERTIFICATI) ? fs.readdirSync(CERTIFICATI).length : 0);
const nelRegistro = async (azione, id) => {
    for (let i = 0; i < 20; i++) {
        const r = (await pool.query('SELECT details FROM audit_log WHERE action = $1 AND entity_id = $2 ORDER BY id DESC LIMIT 1', [azione, String(id)])).rows[0];
        if (r) return r;
        await attesa(100);
    }
    return null;
};

console.log('\nAccessi e file');
const admin = (await accediConFetch(BASE, process.env.ORION_ADMIN_USER || 'admin', process.env.ORION_ADMIN_PASSWORD)).token;
const suffisso = Date.now().toString().slice(-6);
const persone = [];
const documenti = [];
let bene = null;
let segreteriaPrima;
async function persona(nome, ruoli = ['volontario']) {
    const n = (await chiama('/api/users', { method: 'POST', token: admin, body: { nome, cognome: `Accessi${suffisso}`, ruoli } })).corpo;
    persone.push(n.id);
    const q = new URL(n.magicLink).searchParams;
    await chiama('/api/auth/reset-password', { method: 'POST', body: { token: q.get('token'), id: Number(q.get('id')), newPassword: PASSWORD_PROVA } });
    return n;
}
const entra = async (username, password = PASSWORD_PROVA) => (await chiama('/login', { method: 'POST', body: { username, password } })).corpo;

try {
    const anna = await persona('Annalisa');
    const token = (await entra(anna.username)).token;
    await prendiVisione(BASE, token);

    const uscita = (await entra(anna.username)).token;
    const prima = (await pool.query('SELECT count(*)::int AS n FROM revoked_tokens')).rows[0].n;
    await chiama('/logout', { method: 'POST', token: uscita, body: {} });
    const revocati = (await pool.query("SELECT token FROM revoked_tokens WHERE token NOT LIKE 'jti:%' AND token NOT LIKE 'rinnovo:%'")).rows;
    verifica('chi esce non rientra con lo stesso token', (await chiama('/api/users/me', { token: uscita })).stato === 401);
    verifica('e nel database il token non resta', revocati.length === 0 && (await pool.query('SELECT count(*)::int AS n FROM revoked_tokens')).rows[0].n > prima, revocati.length);

    segreteriaPrima = (await chiama('/api/branding/settings/full', { token: admin })).corpo?.segreteria_config;
    await chiama('/api/branding/settings', { method: 'PUT', token: admin, body: { segreteria_config: JSON.stringify({ enabled: true }) } });
    const libretto = `/api/admin/users/${anna.id}/medical-records`;
    const annaCorsi = `/api/admin/users/${anna.id}/courses`;
    const primaDeiFile = certificati();
    const dateScambiate = { visit_type_id: 1, last_visit_date: '2026-06-01', expiry_date: '2026-01-01', status: 'Idoneo' };
    const rifiutata = await chiama(libretto, { method: 'POST', token: admin, modulo: modulo('document', pdf, 'v.pdf', 'application/pdf', dateScambiate) });
    const corsoRifiutato = await chiama(annaCorsi, { method: 'POST', token: admin, modulo: modulo('document', pdf, 'c.pdf', 'application/pdf', {}) });
    const visitaCheNonCe = await chiama('/api/admin/medical-records/99999999', { method: 'PUT', token: admin, modulo: modulo('document', pdf, 'v.pdf', 'application/pdf', { ...dateScambiate, last_visit_date: '2025-01-01' }) });
    const corsoCheNonCe = await chiama('/api/admin/courses/99999999', { method: 'PUT', token: admin, modulo: modulo('document', pdf, 'c.pdf', 'application/pdf', { acquisition_date: '2026-01-01' }) });
    await attesa(300);
    verifica('visita e corso con dati sbagliati -> 400', rifiutata.stato === 400 && corsoRifiutato.stato === 400, [rifiutata, corsoRifiutato]);
    verifica('modificare una visita o un corso che non esiste -> 404', visitaCheNonCe.stato === 404 && corsoCheNonCe.stato === 404, [visitaCheNonCe, corsoCheNonCe]);
    verifica('un corso del catalogo che non esiste -> 404', (await chiama('/api/admin/courses-catalog/99999999', { method: 'PUT', token: admin, body: { name: 'Niente' } })).stato === 404);
    verifica('i certificati rifiutati non restano sul disco', certificati() === primaDeiFile, [primaDeiFile, certificati()]);

    const buona = await chiama(libretto, { method: 'POST', token: admin, modulo: modulo('document', pdf, 'v.pdf', 'application/pdf', { ...dateScambiate, last_visit_date: '2025-01-01', status: 'Non Idoneo' }) });
    verifica('una visita giusta si salva, col suo certificato', buona.stato === 201 && certificati() === primaDeiFile + 1, buona);
    const visita = (await pool.query('SELECT id FROM user_medical_records WHERE user_id = $1', [anna.id])).rows[0];
    const riga = await nelRegistro('libretto.visita_aggiunta', visita?.id);
    verifica('resta nel registro, senza l\'esito', riga?.details?.utente === anna.id && !/idoneo/i.test(JSON.stringify(riga.details)), riga);
    await chiama(`/api/users/${anna.id}/libretto`, { token });
    await attesa(300);
    verifica('chi legge il proprio libretto non finisce nel registro', (await pool.query("SELECT 1 FROM audit_log WHERE action = 'libretto.letto' AND entity_id = $1", [String(anna.id)])).rowCount === 0);
    await chiama(`/api/users/${anna.id}/libretto`, { token: admin });
    verifica('chi legge quello di un altro sì', !!await nelRegistro('libretto.letto', anna.id));
    await chiama('/api/users/me/anagrafica', { method: 'PUT', token, body: { telefono: '3331234567' } });
    const anagrafica = await nelRegistro('utente.anagrafica_modificata', anna.id);
    verifica('la propria anagrafica cambiata resta nel registro, senza i valori', anagrafica?.details?.campi?.includes('telefono') && !JSON.stringify(anagrafica).includes('3331234567'), anagrafica);

    const grande = await chiama('/api/admin/import-users', { method: 'POST', token: admin, modulo: modulo('file', Buffer.alloc(6 * 1024 * 1024, 'a'), 'persone.csv', 'text/csv') });
    verifica('un foglio da 6 MB non si importa -> 413', grande.stato === 413, grande);

    const riservato = (await chiama('/api/documenti', { method: 'POST', token: admin,
        modulo: modulo('file', pdf, 'r.pdf', 'application/pdf', { titolo: `Riservato ${suffisso}`, visibilita: 'ruoli', ruoli: 'segreteria' }) })).corpo;
    documenti.push(riservato?.id);
    bene = (await pool.query(`INSERT INTO beni (tipo, denominazione) VALUES ('attrezzatura', $1) RETURNING id`, [`Motosega ${suffisso}`])).rows[0].id;
    const mag = await persona('Magda', ['volontario', 'magazziniere']);
    const tokenMag = (await accediConFetch(BASE, mag.username, PASSWORD_PROVA)).token;
    const collegato = await chiama(`/api/documenti/${riservato?.id}/beni`, { method: 'POST', token: tokenMag, body: { bene_id: bene } });
    const scollegato = await chiama(`/api/documenti/${riservato?.id}/beni/${bene}`, { method: 'DELETE', token: tokenMag });
    verifica('il magazziniere non legge un documento riservato collegandolo a un bene -> 404', !!riservato?.id && collegato.stato === 404 && scollegato.stato === 404, [riservato, collegato, scollegato]);

    const capo = await persona('Capo', ['admin']);
    const [una, due, tre] = [await entra(capo.username), await entra(capo.username), await entra(capo.username)];
    const conferma = (s, passo) => chiama('/api/accesso/mfa', { method: 'POST', body: { sfida: s.sfida, codice: codiceTotp(s.segreto, passo) } });
    const attivata = await conferma(una, passoAttuale());
    verifica('la verifica si attiva al primo accesso', una.mfa === 'attivazione' && attivata.stato === 200, attivata);
    const dopo = await conferma(due, passoAttuale());
    verifica("un'altra sfida nata prima non la sostituisce -> 401", dopo.stato === 401 && dopo.corpo?.sfida_scaduta === true, dopo);
    const telefono = await chiama('/api/accesso/mfa/telefono', { method: 'POST', body: { sfida: tre.sfida, telefono: {} } });
    verifica('né collega un telefono', [401, 409].includes(telefono.stato) && telefono.corpo?.sfida_scaduta === true, telefono);

    const inAttesa = await entra(capo.username);
    await pool.query("UPDATE users SET sessioni_valide_dal = NOW() + INTERVAL '1 second' WHERE id = $1", [capo.id]);
    const superata = await chiama('/api/accesso/mfa', { method: 'POST', body: { sfida: inAttesa.sfida, codice: codiceTotp(una.segreto, passoAttuale() + 1) } });
    verifica('una sfida nata prima che le sessioni si chiudessero non apre -> 401', superata.stato === 401 && superata.corpo?.sfida_scaduta === true, superata);

    const bruna = await persona('Bruna');
    const tokenBruna = (await entra(bruna.username)).token;
    await prendiVisione(BASE, tokenBruna);
    const esiti = [];
    for (let i = 0; i < 6; i++) esiti.push((await chiama('/api/mfa/prepara', { method: 'POST', token: tokenBruna, body: { password: `Sbagliata!${i}Lampada` } })).stato);
    verifica('la password chiesta a sessione aperta si ferma dopo cinque errori', esiti.slice(0, 4).every(s => s === 403) && esiti.at(-1) === 429, esiti);
    const altrove = await chiama('/api/sessioni/chiudi-le-altre', { method: 'POST', token: tokenBruna, body: { password: PASSWORD_PROVA } });
    const cambio = await chiama('/api/users/change-password', { method: 'POST', token: tokenBruna, body: { currentPassword: PASSWORD_PROVA, newPassword: PASSWORD_PROVA_NUOVA, confirmPassword: PASSWORD_PROVA_NUOVA } });
    verifica('e la pausa vale per tutte le altre richieste della password', altrove.stato === 429 && cambio.stato === 429, [altrove.stato, cambio.stato]);

    const doppia = await pool.query(
        `INSERT INTO emergencies (code, status) VALUES ('DOPPIA-A-${suffisso}', 'ACTIVE'), ('DOPPIA-B-${suffisso}', 'ACTIVE')`).then(() => null, e => e.constraint);
    verifica('il database non accetta due emergenze aperte insieme', doppia === 'una_sola_emergenza_attiva', String(doppia));
} catch (e) {
    verifica('prova completata', false, e.stack);
} finally {
    for (const id of documenti.filter(Boolean)) await chiama(`/api/documenti/${id}`, { method: 'DELETE', token: admin });
    await chiama('/api/branding/settings', { method: 'PUT', token: admin, body: { segreteria_config: typeof segreteriaPrima === 'string' ? segreteriaPrima : JSON.stringify(segreteriaPrima || { enabled: false }) } });
    if (bene) await pool.query('DELETE FROM beni WHERE id = $1', [bene]);
    for (const id of persone) await chiama(`/api/users/${id}`, { method: 'DELETE', token: admin, body: { beni: [] } });
    await pool.end();
}

console.log(falliti === 0 ? '\nAccessi e file: tutto a posto\n' : `\nAccessi e file: ${falliti} verifiche fallite\n`);
process.exit(falliti === 0 ? 0 : 1);
