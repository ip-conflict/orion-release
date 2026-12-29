// Il territorio di cui si distribuiscono le strade: un cerchio attorno al centro della mappa o un poligono.

import crypto from 'crypto';

export const RAGGIO_DI_BASE_KM = 30;
export const RAGGIO_MINIMO_KM = 5;
// Il grafo sta tutto nella memoria del telefono: oltre, quelli più vecchi non ce la fanno.
export const RAGGIO_MASSIMO_KM = 40;
export const AREA_MASSIMA_KM2 = Math.PI * RAGGIO_MASSIMO_KM ** 2;
export const VERTICI_MASSIMI = 200;
// Una deviazione può uscire di poco dal bordo.
export const MARGINE_KM = 3;

const KM_PER_GRADO = 111.32;

const inKm = ([lon, lat], lon0, lat0) => [(lon - lon0) * KM_PER_GRADO * Math.cos(lat0 * Math.PI / 180), (lat - lat0) * KM_PER_GRADO];

function areaKm2(anello) {
    const lat0 = anello.reduce((s, p) => s + p[1], 0) / anello.length;
    const p = anello.map(c => inKm(c, anello[0][0], lat0));
    let doppia = 0;
    for (let i = 0; i < p.length; i++) {
        const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length];
        doppia += x1 * y2 - x2 * y1;
    }
    return Math.abs(doppia) / 2;
}

const lato = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
const traGliEstremi = (a, b, c) => Math.min(a[0], b[0]) <= c[0] && c[0] <= Math.max(a[0], b[0])
    && Math.min(a[1], b[1]) <= c[1] && c[1] <= Math.max(a[1], b[1]);

function siToccano(a, b, c, d) {
    const l1 = lato(a, b, c), l2 = lato(a, b, d), l3 = lato(c, d, a), l4 = lato(c, d, b);
    if (l1 !== l2 && l3 !== l4) return true;
    return (l1 === 0 && traGliEstremi(a, b, c)) || (l2 === 0 && traGliEstremi(a, b, d))
        || (l3 === 0 && traGliEstremi(c, d, a)) || (l4 === 0 && traGliEstremi(c, d, b));
}

function siIncrocia(anello) {
    const n = anello.length;
    for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
            if (j === i + 1 || (i === 0 && j === n - 1)) continue;
            if (siToccano(anello[i], anello[(i + 1) % n], anello[j], anello[(j + 1) % n])) return true;
        }
    }
    return false;
}

// Restituisce { valore } da salvare o { errore }.
export function territorioValido(dati) {
    if (!dati || typeof dati !== 'object') return { errore: 'Territorio non valido.' };
    if (dati.tipo === 'cerchio') {
        const raggio = typeof dati.raggio_km === 'number' ? dati.raggio_km : NaN;
        if (!(raggio >= RAGGIO_MINIMO_KM && raggio <= RAGGIO_MASSIMO_KM)) {
            return { errore: `Il raggio va da ${RAGGIO_MINIMO_KM} a ${RAGGIO_MASSIMO_KM} km.` };
        }
        return { valore: { tipo: 'cerchio', raggio_km: raggio } };
    }
    if (dati.tipo !== 'poligono') return { errore: 'Il territorio è un cerchio o un poligono.' };
    const anelli = dati.geometria?.type === 'Polygon' ? dati.geometria.coordinates : null;
    if (!Array.isArray(anelli) || anelli.length !== 1 || !Array.isArray(anelli[0])) {
        return { errore: 'Il poligono deve essere una forma sola, senza buchi.' };
    }
    if (anelli[0].length > VERTICI_MASSIMI + 1) return { errore: `Il poligono ha troppi vertici: al massimo ${VERTICI_MASSIMI}.` };
    const anello = [];
    for (const c of anelli[0]) {
        if (!Array.isArray(c) || typeof c[0] !== 'number' || typeof c[1] !== 'number'
            || !(Math.abs(c[0]) <= 180) || !(Math.abs(c[1]) <= 85)) return { errore: 'Il poligono ha coordinate non valide.' };
        const punto = [Number(c[0].toFixed(6)), Number(c[1].toFixed(6))];
        const ultimo = anello.at(-1);
        if (!ultimo || ultimo[0] !== punto[0] || ultimo[1] !== punto[1]) anello.push(punto);
    }
    if (anello.length > 1 && anello[0][0] === anello.at(-1)[0] && anello[0][1] === anello.at(-1)[1]) anello.pop();
    if (anello.length < 3) return { errore: 'Il poligono deve avere almeno tre vertici.' };
    if (siIncrocia(anello)) return { errore: 'I lati del poligono si incrociano: ridisegnalo.' };
    const area = areaKm2(anello);
    if (area > AREA_MASSIMA_KM2) {
        return { errore: `Il territorio è troppo grande: ${Math.round(area)} km², al massimo ${Math.round(AREA_MASSIMA_KM2)}.` };
    }
    if (area < 1) return { errore: 'Il poligono è troppo piccolo.' };
    return { valore: { tipo: 'poligono', geometria: { type: 'Polygon', coordinates: [[...anello, anello[0]]] } } };
}

// Il cerchio si salva senza centro e segue quello della mappa. null se il centro manca.
export function territorioCompleto(salvato, centro) {
    if (salvato?.tipo === 'poligono') return { tipo: 'poligono', anello: salvato.geometria.coordinates[0].slice(0, -1) };
    if (!centro) return null;
    return { tipo: 'cerchio', centro, raggio_km: salvato?.raggio_km ?? RAGGIO_DI_BASE_KM };
}

export const improntaTerritorio = (t) => crypto.createHash('sha256').update(JSON.stringify(t)).digest('hex').slice(0, 16);

export const areaTerritorio = (t) => (t.tipo === 'cerchio' ? Math.PI * t.raggio_km ** 2 : areaKm2(t.anello));

// Zero dentro il territorio.
export function distanzaKm(t, lon, lat) {
    if (t.tipo === 'cerchio') {
        const [x, y] = inKm(t.centro, lon, lat);
        return Math.max(0, Math.hypot(x, y) - t.raggio_km);
    }
    const p = t.anello.map(c => inKm(c, lon, lat));
    let dentro = false;
    let minima = Infinity;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [x1, y1] = p[j], [x2, y2] = p[i];
        if ((y1 > 0) !== (y2 > 0) && x1 + (0 - y1) * (x2 - x1) / (y2 - y1) > 0) dentro = !dentro;
        const dx = x2 - x1, dy = y2 - y1;
        const k = Math.max(0, Math.min(1, -(x1 * dx + y1 * dy) / (dx * dx + dy * dy || 1)));
        minima = Math.min(minima, Math.hypot(x1 + k * dx, y1 + k * dy));
    }
    return dentro ? 0 : minima;
}

// [sud, ovest, nord, est], il formato di Overpass.
export function riquadri(t, latoKm = 12) {
    const punti = t.tipo === 'cerchio' ? [t.centro] : t.anello;
    const bordo = MARGINE_KM + (t.tipo === 'cerchio' ? t.raggio_km : 0);
    const latMedia = punti.reduce((s, p) => s + p[1], 0) / punti.length;
    const gLat = 1 / KM_PER_GRADO, gLon = 1 / (KM_PER_GRADO * Math.cos(latMedia * Math.PI / 180));
    const sud = Math.min(...punti.map(p => p[1])) - bordo * gLat, nord = Math.max(...punti.map(p => p[1])) + bordo * gLat;
    const ovest = Math.min(...punti.map(p => p[0])) - bordo * gLon, est = Math.max(...punti.map(p => p[0])) + bordo * gLon;
    const mezzaDiagonale = latoKm * Math.SQRT2 / 2 * 1.05;
    const elenco = [];
    for (let s = sud; s < nord; s += latoKm * gLat) {
        for (let o = ovest; o < est; o += latoKm * gLon) {
            const n = Math.min(nord, s + latoKm * gLat), e = Math.min(est, o + latoKm * gLon);
            if (distanzaKm(t, (o + e) / 2, (s + n) / 2) <= MARGINE_KM + mezzaDiagonale) elenco.push([s, o, n, e].map(v => Number(v.toFixed(6))));
        }
    }
    return elenco;
}
