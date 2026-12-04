// Il registro dalla pagina Sistema: le righe dei moduli, le chiavi mascherate, il debug che si spegne da solo,
// il registro di MediaMTX letto dal suo file, e niente per chi non è amministratore.
//
// Il server va avviato con un'ora di debug accorciata, il segreto del drone e il file del registro di MediaMTX:
//   ORION_DEBUG_ORA_MS=4000 ORION_DRONE_SEGRETO=... ORION_DRONE_REGISTRO=/tmp/mediamtx.log
// e poi, con le stesse ORION_DRONE_SEGRETO e ORION_DRONE_REGISTRO:
//   ORION_URL=http://localhost:3010 ORION_ADMIN_PASSWORD=... ORION_VOLONTARIO=... ORION_VOLONTARIO_PASSWORD=... node tests/registri.mjs

import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { accediConFetch } from './accesso-prova.mjs';

const BASE = (process.env.ORION_URL || 'http://localhost:3000').replace(/\/$/, '');
const SEGRETO = process.env.ORION_DRONE_SEGRETO;
const FILE_MEDIAMTX = process.env.ORION_DRONE_REGISTRO;
const CHIAVE = 'Zq9xW3ab7Kd2LmN4pQ8rS1tU6vY0zA5c';
let falliti = 0;
const verifica = (descr, ok, dettaglio = '') => {
    console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${descr}${ok ? '' : ` -> ${typeof dettaglio === 'string' ? dettaglio : JSON.stringify(dettaglio)}`}`);
    if (!ok) falliti++;
};
const attesa = (ms) => new Promise(r => setTimeout(r, ms));
if (!SEGRETO || !FILE_MEDIAMTX) {
    console.log('Servono ORION_DRONE_SEGRETO e ORION_DRONE_REGISTRO, gli stessi del server.');
    process.exit(1);
}

const admin = (await accediConFetch(BASE, process.env.ORION_ADMIN_USER || 'admin', process.env.ORION_ADMIN_PASSWORD)).token;
const chiama = async (percorso, { method = 'GET', body, token = admin } = {}) => {
    const r = await fetch(BASE + percorso, { method, body: body ? JSON.stringify(body) : undefined, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) } });
    const tipo = r.headers.get('content-type') || '';
    return { stato: r.status, corpo: tipo.includes('json') ? await r.json() : await r.text() };
};
const autorizza = (corpo) => fetch(`${BASE}/api/drone/autorizza?s=${encodeURIComponent(SEGRETO)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo)
});

console.log('\nIl registro dalla pagina Sistema');
try {
    await chiama('/api/sistema/registro/debug', { method: 'PUT', body: { modulo: 'drone', ore: 0 } });
    await autorizza({ action: 'publish', protocol: 'rtmp', path: `drone/${CHIAVE}`, ip: '198.51.100.9', user: '', password: '' });
    let d = (await chiama('/api/sistema/registro')).corpo;
    const rifiuto = d.righe?.find(r => r.modulo === 'Drone' && r.testo.includes('198.51.100.9'));
    verifica('una riga del drone compare con il suo modulo', !!rifiuto && d.moduli?.includes('Drone'), d.righe?.slice(-3));
    verifica('senza debug i dettagli del drone non ci sono', !d.righe.some(r => r.livello === 'debug' && r.modulo === 'Drone'));

    verifica('il debug si accende solo per 1 o 4 ore', (await chiama('/api/sistema/registro/debug', { method: 'PUT', body: { modulo: 'drone', ore: 7 } })).stato === 400);
    verifica('e solo per un modulo che esiste', (await chiama('/api/sistema/registro/debug', { method: 'PUT', body: { modulo: 'tutto', ore: 1 } })).stato === 400);
    const acceso = await chiama('/api/sistema/registro/debug', { method: 'PUT', body: { modulo: 'drone', ore: 1 } });
    verifica('il debug del drone si accende, con la sua scadenza', acceso.stato === 200 && !!acceso.corpo?.fino, acceso.corpo);
    await autorizza({ action: 'publish', protocol: 'rtmp', path: `drone/${CHIAVE}`, ip: '198.51.100.9', user: '', password: '' });
    d = (await chiama('/api/sistema/registro')).corpo;
    const dettaglio = d.righe.filter(r => r.livello === 'debug' && r.modulo === 'Drone').at(-1);
    verifica('acceso, la domanda di MediaMTX e la risposta di ORION si vedono', /MediaMTX chiede publish in rtmp/.test(dettaglio?.testo || '') && /chiave sconosciuta/.test(dettaglio?.testo || ''), dettaglio);
    verifica('con la chiave accorciata', dettaglio?.testo.includes('drone/Zq9x…') && !JSON.stringify(d).includes(CHIAVE), dettaglio?.testo);
    verifica('la pagina dice fino a quando è acceso', !!d.debug?.drone);
    await attesa(5000);
    d = (await chiama('/api/sistema/registro')).corpo;
    verifica('passata la sua durata si spegne da solo', d.debug?.drone === null, d.debug);

    fs.mkdirSync(path.dirname(FILE_MEDIAMTX), { recursive: true });
    fs.writeFileSync(FILE_MEDIAMTX, [
        '2026/11/19 10:42:01 INF [RTMP] [conn 203.0.113.7:51234] opened',
        `2026/11/19 10:42:02 INF [RTMP] [conn 203.0.113.7:51234] is publishing to path 'drone/${CHIAVE}', 1 track (H265)`,
        '2026/11/19 10:42:09 ERR [RTMP] [conn 203.0.113.9:40000] closed: unsupported codec'
    ].join('\n') + '\n');
    const m = (await chiama('/api/sistema/registro?fonte=mediamtx')).corpo;
    verifica('il registro di MediaMTX si legge dalla pagina', m.righe?.length === 3 && m.righe[2].livello === 'error' && m.righe[2].modulo === 'MediaMTX', m);
    verifica('anche lì la chiave esce accorciata', m.righe?.[1]?.testo.includes('drone/Zq9x…') && !JSON.stringify(m).includes(CHIAVE), m.righe?.[1]);

    const scaricato = await chiama('/api/sistema/registro/scarica');
    verifica('si scarica in testo, senza chiavi', scaricato.stato === 200 && typeof scaricato.corpo === 'string' && scaricato.corpo.includes('[Drone]') && !scaricato.corpo.includes(CHIAVE));

    const vol = (await accediConFetch(BASE, process.env.ORION_VOLONTARIO, process.env.ORION_VOLONTARIO_PASSWORD)).token;
    verifica('chi non è amministratore non vede il registro', (await chiama('/api/sistema/registro', { token: vol })).stato === 403
        && (await chiama('/api/sistema/registro/scarica', { token: vol })).stato === 403);
    verifica('e non accende il debug', (await chiama('/api/sistema/registro/debug', { method: 'PUT', token: vol, body: { modulo: 'drone', ore: 1 } })).stato === 403);
} finally {
    await chiama('/api/sistema/registro/debug', { method: 'PUT', body: { modulo: 'drone', ore: 0 } }).catch(() => {});
    fs.rmSync(FILE_MEDIAMTX, { force: true });
}

console.log(falliti ? `\n${falliti} verifiche fallite.` : '\nTutte le verifiche superate.');
process.exit(falliti ? 1 : 0);
