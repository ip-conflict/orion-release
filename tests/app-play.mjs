// L'app presa dal Play Store al posto dell'APK del server: copia dall'immagine, rotte pubbliche e contesto.
//   ORION_URL=http://localhost:3010 ORION_DATI_DIR=... ORION_ADMIN_PASSWORD=... node tests/app-play.mjs
// Cambia app-android dell'istanza di collaudo e alla fine la rimette com'era.

import 'dotenv/config';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { accediConFetch } from './accesso-prova.mjs';
import { portaAppAndroid } from '../src/appAndroid.js';

const BASE = (process.env.ORION_URL || 'http://localhost:3000').replace(/\/$/, '');
const STORE = 'https://play.google.com/store/apps/details?id=it.orion.app';
let superati = 0, falliti = 0;
const verifica = (descr, ok, dettaglio = '') => {
    console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${descr}${ok ? '' : ` -> ${typeof dettaglio === 'string' ? dettaglio : JSON.stringify(dettaglio)}`}`);
    ok ? superati++ : falliti++;
};
const leggi = (f) => fs.readFileSync(f, 'utf8');
const APK = { codice: 10501, nome: '1.5.1', minima: 10300, certificato_sha256: 'AA' };
const PLAY = { canale: 'play', codice: 10701, nome: '1.7.1', minima: 10300, certificato_sha256: Array(32).fill('AB').join(':') };

console.log('\n[1] La copia dall\'immagine');
const prova = fs.mkdtempSync(path.join(os.tmpdir(), 'orion-app-play-'));
const cartella = (nome, versione, apk) => {
    const c = path.join(prova, nome);
    fs.mkdirSync(c, { recursive: true });
    if (versione) fs.writeFileSync(path.join(c, 'versione.json'), JSON.stringify(versione));
    if (apk) fs.writeFileSync(path.join(c, 'orion.apk'), apk);
    return c;
};
const vecchia = cartella('vecchia', APK, 'apk-di-prima');
const nuova = cartella('nuova', PLAY);
const istanza = cartella('istanza', { ...APK, certificato_sha256: 'BB' }, 'apk-installato');
verifica('un\'immagine per lo Store spegne l\'APK, anche di un\'altra chiave', (await portaAppAndroid(nuova, istanza)).esito === 'play'
    && JSON.parse(leggi(path.join(istanza, 'versione.json'))).canale === 'play' && !fs.existsSync(path.join(istanza, 'orion.apk')));
verifica('l\'APK di prima resta da parte', leggi(path.join(istanza, 'orion-precedente.apk')) === 'apk-installato');
verifica('all\'avvio dopo non rifà niente', (await portaAppAndroid(nuova, istanza)).esito === 'uguale');
verifica('tornando a un\'immagine di prima il suo APK rientra', (await portaAppAndroid(vecchia, istanza)).esito === 'copiata'
    && leggi(path.join(istanza, 'orion.apk')) === 'apk-di-prima' && !JSON.parse(leggi(path.join(istanza, 'versione.json'))).canale);
verifica('su un\'istanza nuova arriva solo la versione', (await portaAppAndroid(nuova, path.join(prova, 'mai-vista'))).esito === 'play'
    && fs.readdirSync(path.join(prova, 'mai-vista')).join() === 'versione.json');
fs.rmSync(prova, { recursive: true, force: true });

console.log('\n[2] Le rotte');
const dati = path.join(process.env.ORION_DATI_DIR || '.', 'app-android');
const primaVersione = path.join(dati, 'versione.json');
const messaDaParte = fs.existsSync(primaVersione) ? fs.readFileSync(primaVersione) : null;
const { token } = await accediConFetch(BASE, process.env.ORION_ADMIN_USER || 'admin', process.env.ORION_ADMIN_PASSWORD);
const chiama = async (percorso, opzioni = {}) => {
    const r = await fetch(BASE + percorso, { redirect: 'manual', ...opzioni });
    return { stato: r.status, verso: r.headers.get('location'), corpo: await r.json().catch(() => null) };
};
const conAccesso = { headers: { Authorization: `Bearer ${token}` } };
const interruttore = (valore) => chiama('/api/branding/settings', {
    method: 'PUT', headers: { ...conAccesso.headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ app_android_enabled: valore })
});
const primaAcceso = (await chiama('/api/branding/settings')).corpo?.app_android_enabled ?? 'true';
try {
    fs.mkdirSync(dati, { recursive: true });
    fs.writeFileSync(primaVersione, JSON.stringify(PLAY));
    await interruttore('true');
    const pubblica = await chiama('/api/pubblico/app');
    verifica('la pagina del QR sa che si va allo Store', pubblica.corpo?.disponibile && pubblica.corpo.play && pubblica.corpo.scarica === STORE, pubblica);
    const offerta = await chiama('/api/app/offerta', conAccesso);
    verifica('il web propone lo Store, senza impronta da confrontare', offerta.corpo?.play && offerta.corpo.scarica === STORE && offerta.corpo.certificato_sha256 === null, offerta);
    const vecchioLink = await chiama('/app/orion.apk');
    verifica('il vecchio collegamento porta allo Store', vecchioLink.stato === 302 && vecchioLink.verso === STORE, vecchioLink);
    const dallApp = await chiama('/app/orion.apk', { headers: { 'X-Orion-Client': 'app' } });
    verifica('all\'app non si dà una pagina al posto dell\'APK', dallApp.stato === 404, dallApp);
    const contesto = (await chiama('/api/app/contesto', conAccesso)).corpo?.app;
    verifica('il contesto non dà alle app vecchie niente da scaricare', contesto?.play === true && contesto.scarica === null
        && contesto.certificato_sha256 === PLAY.certificato_sha256 && contesto.ultima === PLAY.codice, contesto);
    fs.writeFileSync(primaVersione, JSON.stringify({ canale: 'play', minima: 10300, certificato_sha256: PLAY.certificato_sha256 }));
    const senzaVersione = (await chiama('/api/app/contesto', conAccesso)).corpo?.app;
    verifica('senza numero di versione non annuncia aggiornamenti e tiene la minima', senzaVersione?.play === true && senzaVersione.ultima === null
        && senzaVersione.minima === 10300 && senzaVersione.scarica === null, senzaVersione);
    await interruttore('false');
    const spenta = [await chiama('/api/pubblico/app'), await chiama('/app/orion.apk')];
    verifica('con l\'app tolta al personale non si propone neanche lo Store', spenta[0].corpo?.disponibile === false && spenta[1].stato === 404, spenta);
} finally {
    await interruttore(primaAcceso);
    if (messaDaParte) fs.writeFileSync(primaVersione, messaDaParte); else fs.rmSync(primaVersione, { force: true });
}

console.log(`\nApp dal Play Store: ${superati} superati, ${falliti} falliti`);
process.exit(falliti ? 1 : 0);
