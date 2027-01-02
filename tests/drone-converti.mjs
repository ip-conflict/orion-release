// drone-converti.sh, lo script che MediaMTX lancia per ogni drone in onda: copia l'H.264 senza B-frame e con fotogrammi
// chiave frequenti, converte tutto il resto (H.265, B-frame, chiave rara) e lo ripubblica in sala/<chiave>. ffprobe è finto, per
// scegliere il video in arrivo; se sulla macchina c'è ffmpeg, la conversione la fa davvero, su un file al posto
// dell'RTSP, e si controlla che ne esca H.264 senza B-frame. Non serve il server:
//   node tests/drone-converti.mjs

import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'docker', 'drone-converti.sh');
const CHIAVE = 'Ab3dEf6hIj9kLm2nOp5qRs8tUv1wXy4z';
const SEGRETO = 'segreto-della-prova-di-conversione';
let falliti = 0;
const verifica = (descr, ok, dettaglio = '') => {
    console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${descr}${ok ? '' : ` -> ${typeof dettaglio === 'string' ? dettaglio : JSON.stringify(dettaglio)}`}`);
    if (!ok) falliti++;
};

const cartella = fs.mkdtempSync(path.join(os.tmpdir(), 'orion-converti-'));
const finti = path.join(cartella, 'bin');
fs.mkdirSync(finti);
const argomenti = path.join(cartella, 'argomenti');
fs.writeFileSync(path.join(finti, 'ffprobe'), '#!/bin/sh\nprintf "%b" "${ESAME_FINTO:-}"\n', { mode: 0o755 });
fs.writeFileSync(path.join(finti, 'ffmpeg'), `#!/bin/sh\nfor a in "$@"; do printf '%s\\n' "$a"; done > "${argomenti}"\n`, { mode: 0o755 });

function converti(esame, inPiu = {}) {
    fs.rmSync(argomenti, { force: true });
    const r = spawnSync('sh', [SCRIPT], {
        encoding: 'utf8',
        env: { PATH: `${finti}:${process.env.PATH}`, G1: CHIAVE, MTX_PATH: `drone/${CHIAVE}`, RTSP_PORT: '8554', ORION_DRONE_SEGRETO: SEGRETO, ESAME_FINTO: esame, ...inPiu }
    });
    const lista = fs.existsSync(argomenti) ? fs.readFileSync(argomenti, 'utf8').trimEnd().split('\n') : null;
    return { codice: r.status, uscita: r.stdout + r.stderr, argomenti: lista, testo: lista?.join(' ') || '' };
}
const fotogrammi = (tipi) => tipi.map(t => `pict_type=${t}\\nkey_frame=${t === 'I' ? 1 : 0}\\n`).join('');
const base = `rtsp://orion:${SEGRETO}@127.0.0.1:8554`;

console.log('\nLa conversione del video dei droni per la sala');
try {
    const pulito = converti(`codec_name=h264\\n${fotogrammi(['I', 'P', 'P', 'I', 'P'])}`);
    verifica('H.264 senza B-frame si copia, senza ricodificare', pulito.argomenti?.includes('copy') && !pulito.testo.includes('libx264'), pulito.testo);
    verifica('si legge drone/<chiave> e si scrive sala/<chiave>, dentro il container', pulito.argomenti?.includes(`${base}/drone/${CHIAVE}`)
        && pulito.argomenti?.at(-1) === `${base}/sala/${CHIAVE}?modo=copia&da=h264`, pulito.argomenti);
    verifica('l\'audio resta fuori: la sala in WebRTC non lo usa', pulito.argomenti?.includes('-an'));
    verifica('nel registro di MediaMTX solo l\'inizio della chiave', /Drone Ab3d…: video h264, copia per la sala/.test(pulito.uscita) && !pulito.uscita.includes(CHIAVE), pulito.uscita);

    const raro = converti(`codec_name=h264\\n${fotogrammi(['I', 'P', 'P', 'P', 'P'])}`);
    verifica('con un solo fotogramma chiave in cinque secondi (i DJI) si converte, per chi apre la diretta a metà', raro.testo.includes('libx264')
        && /fotogrammi chiave rari, conversione/.test(raro.uscita), raro.uscita);
    const pesante = (kbit) => `codec_name=h264\\n${Array.from({ length: 150 }, (_, i) => `key_frame=${i % 60 ? 0 : 1}\\npts_time=${(i / 30).toFixed(6)}\\npkt_size=${Math.round(kbit * 1000 / 8 / 30)}\\npict_type=${i % 60 ? 'P' : 'I'}\\n`).join('')}`;
    const matrice = converti(pesante(13000));
    verifica('un video da 13 Mbit/s, come quello del Matrice 4E, si alleggerisce', matrice.testo.includes('libx264') && /1[23]\d{3} kbit\/s, conversione/.test(matrice.uscita), matrice.uscita);
    verifica('uno da 3 Mbit/s si copia', converti(pesante(3000)).argomenti?.includes('copy'));
    const sempre = converti(`codec_name=h264\\n${fotogrammi(['I', 'P', 'P', 'I', 'P'])}`, { ORION_DRONE_CONVERTI: 'sempre' });
    verifica('con ORION_DRONE_CONVERTI=sempre si converte anche il video che si potrebbe copiare', sempre.testo.includes('libx264')
        && /conversione per la sala \(ORION_DRONE_CONVERTI=sempre\)/.test(sempre.uscita), sempre.uscita);

    const bframe = converti(`codec_name=h264\\n${fotogrammi(['I', 'B', 'B', 'P'])}`);
    verifica('H.264 con i B-frame si converte, senza B-frame', bframe.testo.includes('libx264') && bframe.argomenti?.join(' ').includes('-bf 0')
        && bframe.argomenti?.at(-1).endsWith('?modo=conversione&da=h264'), bframe.testo);
    const hevc = converti(`codec_name=hevc\\n${fotogrammi(['I', 'P'])}`);
    verifica('H.265 si converte in H.264', hevc.testo.includes('libx264') && hevc.argomenti?.at(-1).endsWith('?modo=conversione&da=hevc'), hevc.testo);
    const muto = converti('');
    verifica('un video che ffprobe non riconosce si converte, per prudenza', muto.testo.includes('libx264') && muto.argomenti?.at(-1).endsWith('?modo=conversione&da=sconosciuto'), muto.testo);
    const senza = converti('codec_name=h264\\n', { ORION_DRONE_SEGRETO: '' });
    verifica('senza il segreto dell\'istanza non parte', senza.codice !== 0 && senza.argomenti === null, senza);

    let ffmpegVero = false;
    try { execFileSync('ffmpeg', ['-hide_banner', '-version'], { stdio: 'ignore' }); ffmpegVero = true; } catch { /* sulla macchina non c'è */ }
    if (!ffmpegVero) {
        console.log('  (ffmpeg non c\'è: la conversione vera non si prova)');
    } else {
        const sorgente = path.join(cartella, 'drone.mp4'), uscita = path.join(cartella, 'sala.mp4');
        execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=30', '-t', '3', '-c:v', 'libx265', '-x265-params', 'log-level=error:bframes=3', sorgente]);
        // Gli stessi argomenti dello script, con un file al posto dell'RTSP in entrata e in uscita.
        const veri = hevc.argomenti.filter((a, i, l) => a !== '-rtsp_transport' && l[i - 1] !== '-rtsp_transport')
            .map(a => (a === `${base}/drone/${CHIAVE}` ? sorgente : a));
        veri.splice(veri.length - 3, 3, '-f', 'mp4', '-y', uscita);
        execFileSync('ffmpeg', ['-v', 'error', ...veri.filter(a => a !== '-hide_banner' && a !== '-loglevel' && a !== 'warning')], { stdio: ['ignore', 'ignore', 'pipe'] });
        const esame = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,height:frame=pict_type,key_frame', '-of', 'default=nw=1', uscita], { encoding: 'utf8' });
        verifica('con ffmpeg vero ne esce H.264, al massimo 1080p, senza B-frame', /codec_name=h264/.test(esame) && /height=1080/.test(esame) && !/pict_type=B/.test(esame), esame.slice(0, 200));
        verifica('con un fotogramma chiave ogni due secondi, per chi apre la diretta a metà', (esame.match(/key_frame=1/g) || []).length >= 2);
    }
} finally {
    fs.rmSync(cartella, { recursive: true, force: true });
}

console.log(falliti ? `\n${falliti} verifiche fallite.` : '\nTutte le verifiche superate.');
process.exit(falliti ? 1 : 0);
