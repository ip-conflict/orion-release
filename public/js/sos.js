// Gli SOS nel centro operativo e nella sala radio: la fascia, l'allarme, la mappa. Funzionano anche a voce spenta.

import { el, icona, ora } from '/js/elementi.js';

const ALLARME_OGNI_MS = 1_200;
// Chi l'ha silenziato lo sta già seguendo: resta un richiamo finché qualcuno non lo prende in carico.
const RICHIAMO_OGNI_MS = 30_000;
const RILEGGI_OGNI_MS = 20_000;
const POSIZIONE_VECCHIA_MS = 60_000;

const salaRadio = document.body.dataset.voce === 'sala-radio';
const silenziati = new Set();
const carte = new Map();
const segniMappa = new Map();
const ascoltatori = [];
let voce = { ascolta: null, tace: () => false };
let elenco = [];
let firma = '';
let lettura = 0;
let contenitore = null;
let audio = null;
let allarme = null;

export const sosAperti = () => elenco;
export const sosDaPrendere = () => elenco.filter(s => !s.presa && !s.annullato_il);
export const suCambioSos = (f) => ascoltatori.push(f);
// "ascolta" riproduce il messaggio vocale dell'SOS, "tace" dice quando l'allarme coprirebbe la voce o un'altra scheda.
export const collegaVoce = (v) => { voce = { ...voce, ...v }; };

const avvisa = (testo, tipo) => {
    if (window.orionCentro) window.orionCentro.feedback(testo, tipo, 6000);
    else window.notifica?.(testo, { success: 'successo', error: 'errore' }[tipo] || 'info', 6000);
};
const chiE = (s) => `${s.autore?.nome || 'Sconosciuto'}${s.autore?.squadra ? ` (${s.autore.squadra})` : ''}`;
const chiave = (s) => `${s.id}-${s.creato_il}`;

function daQuanto(iso) {
    const s = Math.max(0, Math.round((Date.now() - new Date(iso)) / 1000));
    if (s < 60) return `${s} s fa`;
    return s < 3600 ? `${Math.floor(s / 60)} min fa` : `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min fa`;
}
const etaViva = (iso, prima = '') => el('span', { class: 'sos-eta', dataset: { dal: iso, prima }, testo: prima + daQuanto(iso) });

export async function caricaSos() {
    const questa = ++lettura;
    let dati;
    try {
        dati = await window.fetchApi('/api/sos');
    } catch (e) {
        console.warn('[SOS] Elenco non aggiornato:', e.message);
        return;
    }
    if (questa !== lettura) return;
    elenco = dati.sala ? dati.sos.filter(s => !s.chiuso_il) : [];
    const nuova = JSON.stringify(elenco);
    if (nuova === firma) return;
    firma = nuova;
    disegna();
    aggiornaAllarme();
    ascoltatori.forEach(f => f());
}

async function manda(s, azione, corpo = {}) {
    try {
        await window.fetchApi(`/api/sos/${s.id}/${azione}`, { method: 'POST', body: JSON.stringify(corpo) });
        return true;
    } catch (e) {
        avvisa(e.message, 'error');
        return false;
    } finally {
        caricaSos();
    }
}

async function chiudi(s) {
    const nota = window.prompt(`Chiudi l'SOS di ${chiE(s)}. Una nota per il diario di sala (facoltativa):`, '');
    if (nota === null) return;
    if (await manda(s, 'chiudi', { nota })) avvisa('SOS chiuso: è scritto nel diario di sala.', 'success');
}

function silenzia(s) {
    silenziati.add(chiave(s));
    disegna();
    aggiornaAllarme();
}

function suonaAllarme() {
    if (audio?.state !== 'running') return;
    const t = audio.currentTime + 0.01;
    for (const [frequenza, inizio] of [[950, t], [650, t + 0.3]]) {
        const oscillatore = audio.createOscillator();
        const volume = audio.createGain();
        oscillatore.frequency.value = frequenza;
        volume.gain.setValueAtTime(0.35, inizio);
        volume.gain.exponentialRampToValueAtTime(0.001, inizio + 0.25);
        oscillatore.connect(volume).connect(audio.destination);
        oscillatore.start(inizio);
        oscillatore.stop(inizio + 0.26);
    }
}

export function aggiornaAllarme() {
    const daSentire = sosDaPrendere();
    const ogni = !daSentire.length || voce.tace() ? 0 : daSentire.some(s => !silenziati.has(chiave(s))) ? ALLARME_OGNI_MS : RICHIAMO_OGNI_MS;
    if (ogni === (allarme?.ogni ?? 0)) return;
    clearInterval(allarme?.timer);
    allarme = ogni ? { ogni, timer: setInterval(suonaAllarme, ogni) } : null;
    if (ogni) suonaAllarme();
}

// Il browser fa suonare solo dopo un gesto: il primo clic o tasto sulla pagina accende l'allarme.
function accendiAudio() {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
}

const bottone = (testo, nome, onclick, extra = {}) => el('button', { type: 'button', class: 'sos-bottone', onclick, ...extra }, icona(nome), ` ${testo}`);
const unaVolta = (f) => (e) => { e.currentTarget.disabled = true; f(); };

function descrizione(s) {
    if (s.annullato_il) return [`Dice che è stato un errore, alle ${ora(s.annullato_il)}. Verifica con una chiamata prima di chiudere.`];
    const parti = [`Ha chiesto aiuto alle ${ora(s.creato_il)}, `, etaViva(s.creato_il)];
    if (s.presa) parti.push(` · lo segue ${s.presa.nome}`);
    else if (!s.emergency_id) parti.push(' · nessuna emergenza aperta');
    if (!s.posizione) parti.push(' · posizione non arrivata');
    else parti.push(el('span', { class: Date.now() - new Date(s.posizione.il) > POSIZIONE_VECCHIA_MS ? 'sos-vecchia' : '' },
        etaViva(s.posizione.il, s.posizione.della_squadra ? ` · posizione ${s.posizione.precisione_m > 100 ? 'approssimata ' : ''}della squadra, ` : ' · posizione di ')));
    return parti;
}

function testata(s) {
    const daPrendere = !s.presa && !s.annullato_il;
    return el('div', { class: 'sos-testata' },
        icona(s.annullato_il ? 'circle-question' : 'triangle-exclamation'),
        el('div', { class: 'sos-testo' },
            el('strong', { testo: s.annullato_il ? `${chiE(s)} ha annullato l'SOS` : `SOS di ${chiE(s)}` }),
            el('span', {}, descrizione(s))),
        s.telefono ? el('a', { class: 'sos-bottone', href: `tel:${s.telefono.replace(/[^0-9+]/g, '')}` }, icona('phone'), ` ${s.telefono}`) : null,
        s.messaggio_id && voce.ascolta ? bottone('Ascolta', 'play', () => { silenzia(s); voce.ascolta(s); }) : null,
        daPrendere && !silenziati.has(chiave(s)) ? bottone('Silenzia', 'bell-slash', () => silenzia(s),
            { title: 'Ferma l\'allarme di questa postazione: resta un richiamo ogni 30 secondi finché qualcuno lo prende in carico' }) : null,
        s.posizione && window.orionCentro ? bottone('Sulla mappa', 'location-dot', () => window.orionCentro.vaiA(s.posizione.lat, s.posizione.lon)) : null,
        daPrendere && !s.mio ? bottone('Prendo in carico', 'hand', unaVolta(() => manda(s, 'presa-in-carico')), { class: 'sos-bottone sos-prendo' }) : null,
        s.annullato_il && !s.mio ? bottone('Riapri l\'SOS', 'rotate-left', unaVolta(() => manda(s, 'riapri'))) : null,
        s.annullato_il ? bottone('Conferma e chiudi', 'check', () => chiudi(s), { class: 'sos-bottone sos-chiudi' })
            : s.seguito_da_me ? bottone('Chiudi l\'SOS', 'check', () => chiudi(s), { class: 'sos-bottone sos-chiudi' }) : null);
}

function diario(s) {
    return el('div', { class: 'sos-diario' }, el('h3', { testo: 'Diario dell\'SOS' }),
        el('ol', {}, (s.eventi || []).map(x => el('li', {}, el('time', { testo: ora(x.il) }), ` ${x.testo}`))));
}

const puntoSos = () => window.L.divIcon({ className: 'sos-segno', html: '<span>SOS</span>', iconSize: [44, 44], iconAnchor: [22, 22] });

function traccia(mappa, segno, s) {
    const qui = [s.posizione.lat, s.posizione.lon];
    const linea = s.percorso.map(p => [p.lat, p.lon]);
    if (!segno) {
        return {
            punto: window.L.marker(qui, { icon: puntoSos(), zIndexOffset: 2000 }).addTo(mappa),
            linea: window.L.polyline(linea, { color: '#dc2626', weight: 4, dashArray: '6 8' }).addTo(mappa)
        };
    }
    segno.punto.setLatLng(qui);
    segno.linea.setLatLngs(linea);
    return segno;
}

function togliSegno(segno) {
    segno?.punto.remove();
    segno?.linea.remove();
}

function disegnaSullaMappaDelCentro() {
    const mappa = window.mappaCentroOperativo;
    if (!mappa || !window.L) return;
    const conPosizione = new Map(elenco.filter(s => s.posizione).map(s => [s.id, s]));
    for (const [id, segno] of segniMappa) if (!conPosizione.has(id)) { togliSegno(segno); segniMappa.delete(id); }
    for (const [id, s] of conPosizione) {
        const segno = traccia(mappa, segniMappa.get(id), s);
        const popup = el('div', {}, el('strong', { testo: `SOS di ${chiE(s)}` }), el('div', { testo: s.presa ? `Lo segue ${s.presa.nome}` : 'Non ancora preso in carico' }));
        if (segno.punto.getPopup()) segno.punto.setPopupContent(popup);
        else segno.punto.bindPopup(popup);
        segniMappa.set(id, segno);
    }
}

function disegnaMappaDellaCarta(carta, s) {
    if (!s.posizione || !window.L) {
        carta.riquadroMappa.hidden = true;
        return;
    }
    carta.riquadroMappa.hidden = false;
    if (!carta.mappa) {
        carta.mappa = window.L.map(carta.riquadroMappa, { attributionControl: true }).setView([s.posizione.lat, s.posizione.lon], 16);
        window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        }).addTo(carta.mappa);
        // Leaflet misura il riquadro alla creazione, quando il browser non l'ha ancora disposto.
        requestAnimationFrame(() => carta.mappa?.invalidateSize());
    }
    carta.segno = traccia(carta.mappa, carta.segno, s);
    carta.mappa.panTo([s.posizione.lat, s.posizione.lon]);
}

function disegna() {
    if (!contenitore) return;
    const aperti = new Map(elenco.map(s => [s.id, s]));
    for (const [id, carta] of carte) {
        if (aperti.has(id)) continue;
        carta.mappa?.remove();
        carta.nodo.remove();
        carte.delete(id);
    }
    for (const [id, s] of aperti) {
        let carta = carte.get(id);
        if (!carta) {
            carta = { riquadroMappa: el('div', { class: 'sos-mappa' }), corpo: el('div', { class: 'sos-corpo', hidden: !salaRadio }), testa: el('div', { role: 'alert' }), lato: el('div') };
            carta.corpo.append(carta.riquadroMappa, carta.lato);
            carta.nodo = el('section', {}, carta.testa, carta.corpo);
            carte.set(id, carta);
            contenitore.append(carta.nodo);
        }
        carta.nodo.className = `sos-carta ${s.annullato_il ? 'sos-annullato' : s.presa ? 'sos-preso' : 'sos-nuovo'}`;
        carta.testa.replaceChildren(testata(s));
        carta.lato.replaceChildren(diario(s));
        if (salaRadio) disegnaMappaDellaCarta(carta, s);
    }
    disegnaSullaMappaDelCentro();
}

export function avviaSos(dove) {
    contenitore = dove;
    for (const gesto of ['pointerdown', 'keydown']) document.addEventListener(gesto, accendiAudio, { capture: true });
    document.addEventListener('ws:sos', caricaSos);
    document.addEventListener('ws:emergency_status_change', caricaSos);
    // Il collegamento può cadere proprio quando serve: l'elenco si rilegge comunque.
    setInterval(caricaSos, RILEGGI_OGNI_MS);
    setInterval(() => {
        aggiornaAllarme();
        document.querySelectorAll('.sos-eta').forEach(n => { n.textContent = n.dataset.prima + daQuanto(n.dataset.dal); });
    }, 1000);
    caricaSos();
}
