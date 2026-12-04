// Le porte che scripts/docker/attiva-drone.sh dà al drone di ogni istanza: RTMP (TCP), WebRTC e SRT (UDP),
// le prime libere e mai le stesse fra istanze, quelle già date tenute, il firewall, l'elenco. Lo script gira
// davvero, su una cartella di istanze finta, con ss, ufw, docker e id finti: non tocca il server.
//   node tests/porte-drone.mjs

import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'docker', 'attiva-drone.sh');
let falliti = 0;
const verifica = (descr, ok, dettaglio = '') => {
    console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${descr}${ok ? '' : ` -> ${typeof dettaglio === 'string' ? dettaglio : JSON.stringify(dettaglio)}`}`);
    if (!ok) falliti++;
};

const radice = fs.mkdtempSync(path.join(os.tmpdir(), 'porte-drone-'));
const base = path.join(radice, 'srv');
const bin = path.join(radice, 'bin');
const registroUfw = path.join(radice, 'ufw.log');
fs.mkdirSync(bin, { recursive: true });
const finto = (nome, corpo) => fs.writeFileSync(path.join(bin, nome), `#!/bin/sh\n${corpo}\n`, { mode: 0o755 });
// Sull'host qualcuno ascolta già su 1936/TCP, 8189/UDP e 8890/UDP.
finto('ss', `case "$1 $2" in "-ltnH sport = :1936"|"-lunH sport = :8189"|"-lunH sport = :8890") echo "LISTEN 0 0 *:x *:*";; esac`);
finto('ufw', `echo "ufw $*" >> "${registroUfw}"`);
finto('docker', 'exit 0');
finto('id', `if [ "$1" = "-u" ]; then echo 0; else exec /usr/bin/id "$@"; fi`);
const uid = process.getuid();
function istanza(nome, extra = '') {
    const dir = path.join(base, nome);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, '.env'), `ORION_UID=${uid}\n${extra}`);
    fs.writeFileSync(path.join(dir, 'orion.env'), `DOMAIN_NAME=${nome}.esempio.it\n`);
}
const attiva = (...argomenti) => spawnSync('bash', [SCRIPT, ...argomenti], {
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, ORION_BASE: base }, encoding: 'utf8'
});
const env = (nome) => Object.fromEntries(fs.readFileSync(path.join(base, nome, '.env'), 'utf8').trim().split('\n').map(r => r.split('=')));

console.log('\nLe porte del drone');
try {
    istanza('alfa');
    istanza('beta');
    istanza('gamma');
    // Un'istanza col drone acceso prima di SRT: ha le porte RTMP e WebRTC, non quella SRT.
    istanza('vecchia', 'COMPOSE_PROFILES=drone\nORION_DRONE_PORTA_RTMP=1940\nORION_DRONE_PORTA_WEBRTC=8195\n');

    const a = attiva('alfa');
    const ea = env('alfa');
    verifica('la prima istanza prende le prime porte libere, saltando quelle occupate', a.status === 0
        && ea.ORION_DRONE_PORTA_RTMP === '1935' && ea.ORION_DRONE_PORTA_WEBRTC === '8190' && ea.ORION_DRONE_PORTA_SRT === '8891', { stato: a.status, err: a.stderr, ea });
    verifica('SRT si accende solo con la sua porta, e ascolta fuori', ea.ORION_DRONE_SRT === 'yes' && ea.ORION_DRONE_SRT_ASCOLTO === '0.0.0.0' && ea.COMPOSE_PROFILES === 'drone');
    verifica('il pilota riceve anche l\'indirizzo SRT', a.stdout.includes('srt://alfa.esempio.it:8891?streamid=publish:drone/<chiave>'), a.stdout);

    const b = attiva('beta');
    const eb = env('beta');
    verifica('la seconda non prende le porte della prima', b.status === 0
        && eb.ORION_DRONE_PORTA_RTMP === '1937' && eb.ORION_DRONE_PORTA_WEBRTC === '8191' && eb.ORION_DRONE_PORTA_SRT === '8892', eb);

    const di = attiva('gamma', '1950', '8892', '8900');
    verifica('una porta UDP già data a un\'altra istanza non si dà, nemmeno come SRT al posto di WebRTC', di.status !== 0 && /8892 è già del drone di beta/.test(di.stderr), di.stderr);
    const uguali = attiva('gamma', '1950', '8900', '8900');
    verifica('SRT e WebRTC della stessa istanza non possono coincidere', uguali.status !== 0 && /due porte diverse/.test(uguali.stderr), uguali.stderr);
    const occupata = attiva('gamma', '1950', '8901', '8890');
    verifica('una porta su cui l\'host ascolta già si rifiuta', occupata.status !== 0 && /8890\/UDP/.test(occupata.stderr), occupata.stderr);

    fs.writeFileSync(registroUfw, '');
    const di2 = attiva('alfa');
    const ea2 = env('alfa');
    verifica('rilanciato, tiene le porte che aveva', di2.status === 0 && ea2.ORION_DRONE_PORTA_RTMP === '1935' && ea2.ORION_DRONE_PORTA_WEBRTC === '8190' && ea2.ORION_DRONE_PORTA_SRT === '8891');
    verifica('e apre nel firewall le tre porte', /allow 1935\/tcp/.test(fs.readFileSync(registroUfw, 'utf8')) && /allow 8190\/udp/.test(fs.readFileSync(registroUfw, 'utf8'))
        && /allow 8891\/udp comment ORION alfa drone SRT/.test(fs.readFileSync(registroUfw, 'utf8')), fs.readFileSync(registroUfw, 'utf8'));

    const v = attiva('vecchia');
    const ev = env('vecchia');
    verifica('un\'istanza di prima tiene RTMP e WebRTC e riceve la sua porta SRT', v.status === 0
        && ev.ORION_DRONE_PORTA_RTMP === '1940' && ev.ORION_DRONE_PORTA_WEBRTC === '8195' && ev.ORION_DRONE_PORTA_SRT === '8893', ev);

    const elenco = attiva('--elenco');
    const riga = (nome) => elenco.stdout.split('\n').find(r => r.startsWith(nome))?.split(/\s+/);
    verifica('l\'elenco mostra le tre porte di ogni istanza', elenco.status === 0 && /SRT\/UDP/.test(elenco.stdout)
        && JSON.stringify(riga('alfa')?.slice(1, 4)) === JSON.stringify(['1935', '8190', '8891']) && riga('gamma')?.[1] === 'drone', elenco.stdout);

    const compose = fs.readFileSync(path.join(base, 'alfa', 'compose.yaml'), 'utf8');
    verifica('il compose copiato accende SRT dall\'ambiente e lo tiene chiuso senza porta', /MTX_SRT: \$\{ORION_DRONE_SRT:-no\}/.test(compose)
        && compose.includes('"${ORION_DRONE_SRT_ASCOLTO:-127.0.0.1}:${ORION_DRONE_PORTA_SRT:-}:8890/udp"'));
    const mtx = fs.readFileSync(path.join(base, 'alfa', 'mediamtx.yml'), 'utf8');
    verifica('e la configurazione di MediaMTX di serie lo ha spento', /^srt: no$/m.test(mtx) && /^srtAddress: :8890$/m.test(mtx));
} finally {
    fs.rmSync(radice, { recursive: true, force: true });
}

console.log(falliti ? `\n${falliti} verifiche fallite.` : '\nTutte le verifiche superate.');
process.exit(falliti ? 1 : 0);
