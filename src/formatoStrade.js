// Dalle strade di OpenStreetMap al file per i telefoni, e ritorno. Il formato è descritto nel manuale tecnico.

import zlib from 'zlib';
import { distanzaKm, MARGINE_KM, territorioCompleto, territorioValido } from './territorio.js';

export const VERSIONE_FORMATO = 1;
export const BYTE_MASSIMI = 30 * 1024 * 1024;
const BYTE_APERTI_MASSIMI = 200 * 1024 * 1024;
const FIRMA = Buffer.from('ORST');

// L'ordine è il numero scritto nel file: si aggiunge solo in fondo.
export const CLASSI = ['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link',
    'tertiary', 'tertiary_link', 'unclassified', 'residential', 'living_street', 'service', 'track', 'road'];
const SENSO_UNICO = 1, ROTATORIA = 2, RISERVATA = 4;

const NEGATO = new Set(['no']);
const RISERVATO = new Set(['private', 'destination', 'customers', 'permit', 'delivery', 'forestry', 'agricultural', 'agricultural;forestry']);
const SBARRAMENTI_FISSI = new Set(['bollard', 'block', 'jersey_barrier', 'cycle_barrier', 'motorcycle_barrier', 'debris', 'log', 'wall', 'fence', 'planter']);
const accesso = (tag) => tag.motorcar ?? tag.motor_vehicle ?? tag.vehicle ?? tag.access;

function velocita(tag) {
    const m = /^(\d{1,3})(?:\s*km\/h)?$/.exec(tag.maxspeed || '');
    return m ? Math.min(Number(m[1]), 130) : 0;
}

function versoUnico(tag) {
    const o = tag['oneway:motor_vehicle'] ?? tag.oneway;
    if (o === '-1' || o === 'reverse') return -1;
    if (['yes', 'true', '1'].includes(o)) return 1;
    if (o === 'no') return 0;
    return tag.highway === 'motorway' || tag.junction === 'roundabout' || tag.junction === 'circular' ? 1 : 0;
}

function sbarrato(tag) {
    const a = accesso(tag);
    if (a !== undefined) return NEGATO.has(a) || a === 'private';
    return SBARRAMENTI_FISSI.has(tag.barrier) || tag.locked === 'yes';
}

export function creaRaccolta(territorio) {
    const nodi = new Map(), vie = new Map(), divieti = new Map(), sbarrati = new Set();

    function aggiungi(elementi) {
        for (const e of elementi) {
            if (e.type === 'node') {
                nodi.set(e.id, [e.lon, e.lat]);
                if (e.tags?.barrier && sbarrato(e.tags)) sbarrati.add(e.id);
            } else if (e.type === 'way' && !vie.has(e.id)) {
                const tag = e.tags || {};
                const classe = CLASSI.indexOf(tag.highway);
                const a = accesso(tag);
                if (classe < 0 || NEGATO.has(a) || tag.area === 'yes' || !Array.isArray(e.nodes) || e.nodes.length < 2) continue;
                if (tag.oneway === 'reversible' || tag.oneway === 'alternating') continue;
                const verso = versoUnico(tag);
                vie.set(e.id, {
                    nodi: verso === -1 ? [...e.nodes].reverse() : e.nodes,
                    nome: String(tag.name || tag.ref || '').slice(0, 120),
                    classe, velocita: velocita(tag),
                    segni: (verso ? SENSO_UNICO : 0) | (['roundabout', 'circular'].includes(tag.junction) ? ROTATORIA : 0) | (RISERVATO.has(a) ? RISERVATA : 0)
                });
            } else if (e.type === 'relation') {
                const tag = e.tags || {};
                const tipo = tag['restriction:motorcar'] || tag.restriction || '';
                if (/motorcar|motor_vehicle/.test(tag.except || '')) continue;
                const uno = (ruolo, tipoMembro) => {
                    const m = (e.members || []).filter(x => x.role === ruolo && x.type === tipoMembro);
                    return m.length === 1 ? m[0].ref : null;
                };
                const da = uno('from', 'way'), per = uno('via', 'node'), a = uno('to', 'way');
                if (/^(no|only)_/.test(tipo) && da && per && a) divieti.set(e.id, { da, per, a, solo: tipo.startsWith('only_') });
            }
        }
    }

    function strade() {
        const vicino = new Map();
        const nelMargine = (id) => {
            if (!vicino.has(id)) vicino.set(id, distanzaKm(territorio, ...nodi.get(id)) <= MARGINE_KM);
            return vicino.get(id);
        };
        const indiceNodo = new Map(), indiceVia = new Map(), nomi = new Map([['', 0]]);
        const esito = { nodi: [], vie: [], nomi: [''], sbarrati: [], divieti: [] };
        for (const [id, via] of vie) {
            const presenti = via.nodi.filter(n => nodi.has(n));
            if (presenti.length !== via.nodi.length || !presenti.some(nelMargine)) continue;
            if (!nomi.has(via.nome)) { nomi.set(via.nome, esito.nomi.length); esito.nomi.push(via.nome); }
            indiceVia.set(id, esito.vie.length);
            esito.vie.push({
                ...via, nome: nomi.get(via.nome),
                nodi: via.nodi.map(n => {
                    if (!indiceNodo.has(n)) { indiceNodo.set(n, esito.nodi.length); esito.nodi.push(nodi.get(n)); }
                    return indiceNodo.get(n);
                })
            });
        }
        for (const n of sbarrati) if (indiceNodo.has(n)) esito.sbarrati.push(indiceNodo.get(n));
        esito.sbarrati.sort((a, b) => a - b);
        for (const d of divieti.values()) {
            if (!indiceVia.has(d.da) || !indiceVia.has(d.a) || !indiceNodo.has(d.per)) continue;
            esito.divieti.push({ da: indiceVia.get(d.da), per: indiceNodo.get(d.per), a: indiceVia.get(d.a), solo: d.solo });
        }
        return esito;
    }

    return { aggiungi, strade };
}

class Scrittore {
    constructor() { this.dati = Buffer.allocUnsafe(1 << 20); this.n = 0; }
    posto(quanti) {
        if (this.n + quanti <= this.dati.length) return;
        const piu = Buffer.allocUnsafe(Math.max(this.dati.length * 2, this.n + quanti));
        this.dati.copy(piu, 0, 0, this.n);
        this.dati = piu;
    }
    naturale(v) {
        this.posto(8);
        while (v >= 128) { this.dati[this.n++] = (v % 128) | 128; v = Math.floor(v / 128); }
        this.dati[this.n++] = v;
    }
    intero(v) { this.naturale(v < 0 ? -v * 2 - 1 : v * 2); }
    testo(t) { const b = Buffer.from(t); this.naturale(b.length); this.posto(b.length); this.n += b.copy(this.dati, this.n); }
}

const ILLEGGIBILE = 'Il file delle strade non è leggibile o è rovinato.';

class Lettore {
    constructor(dati) { this.dati = dati; this.n = 0; }
    naturale() {
        let v = 0, peso = 1;
        for (let i = 0; i < 7; i++) {
            if (this.n >= this.dati.length) throw new Error(ILLEGGIBILE);
            const b = this.dati[this.n++];
            v += (b & 127) * peso;
            if (b < 128) return v;
            peso *= 128;
        }
        throw new Error(ILLEGGIBILE);
    }
    intero() { const v = this.naturale(); return v % 2 ? -(v + 1) / 2 : v / 2; }
    // Ogni voce occupa almeno un byte: un conteggio più grande di quel che resta è falso.
    quanti() { const v = this.naturale(); if (v > this.dati.length - this.n) throw new Error(ILLEGGIBILE); return v; }
    indice(limite) { const v = this.naturale(); if (v >= limite) throw new Error(ILLEGGIBILE); return v; }
    testo() { const l = this.quanti(); this.n += l; return this.dati.toString('utf8', this.n - l, this.n); }
}

const MILIONESIMI = 1e6;

export function scrivi({ nodi, vie, nomi, sbarrati, divieti }, { territorio, generatoIl }) {
    const s = new Scrittore();
    s.naturale(Math.floor(generatoIl.getTime() / 1000));
    s.testo(JSON.stringify(territorio));
    s.naturale(nomi.length);
    nomi.forEach(n => s.testo(n));
    s.naturale(nodi.length);
    let lon0 = 0, lat0 = 0;
    for (const [lon, lat] of nodi) {
        const x = Math.round(lon * MILIONESIMI), y = Math.round(lat * MILIONESIMI);
        s.intero(x - lon0);
        s.intero(y - lat0);
        lon0 = x; lat0 = y;
    }
    s.naturale(vie.length);
    let ultimo = 0;
    for (const v of vie) {
        s.naturale(v.nome);
        s.naturale(v.classe);
        s.naturale(v.segni);
        s.naturale(v.velocita);
        s.naturale(v.nodi.length);
        for (const n of v.nodi) { s.intero(n - ultimo); ultimo = n; }
    }
    s.naturale(sbarrati.length);
    sbarrati.forEach(n => s.naturale(n));
    s.naturale(divieti.length);
    for (const d of divieti) { s.naturale(d.da); s.naturale(d.per); s.naturale(d.a); s.naturale(d.solo ? 1 : 0); }
    return Buffer.concat([FIRMA, Buffer.from([VERSIONE_FORMATO]), zlib.gzipSync(s.dati.subarray(0, s.n), { level: 9 })]);
}

function territorioDalFile(testo) {
    let t;
    try { t = JSON.parse(testo); } catch { throw new Error(ILLEGGIBILE); }
    const centro = Array.isArray(t?.centro) && t.centro.length === 2 && t.centro.every(Number.isFinite)
        && Math.abs(t.centro[0]) <= 180 && Math.abs(t.centro[1]) <= 85 ? t.centro : null;
    const { valore } = territorioValido(t?.tipo === 'poligono' && Array.isArray(t.anello)
        ? { tipo: 'poligono', geometria: { type: 'Polygon', coordinates: [t.anello] } } : t);
    const completo = valore && territorioCompleto(valore, centro);
    if (!completo) throw new Error('Nel file delle strade il territorio non è valido.');
    return completo;
}

export function leggi(byte) {
    if (byte.length > BYTE_MASSIMI) throw new Error('Il file delle strade è troppo grande.');
    if (byte.length < 6 || !byte.subarray(0, 4).equals(FIRMA)) throw new Error('Questo non è un file delle strade di ORION.');
    if (byte[4] !== VERSIONE_FORMATO) throw new Error('Il file delle strade viene da una versione di ORION non compatibile.');
    let aperto;
    try { aperto = zlib.gunzipSync(byte.subarray(5), { maxOutputLength: BYTE_APERTI_MASSIMI }); } catch { throw new Error(ILLEGGIBILE); }
    const l = new Lettore(aperto);
    const generatoIl = new Date(l.naturale() * 1000);
    if (Number.isNaN(generatoIl.getTime())) throw new Error(ILLEGGIBILE);
    const territorio = territorioDalFile(l.testo());
    const lista = (f) => { const n = l.quanti(); const e = new Array(n); for (let i = 0; i < n; i++) e[i] = f(); return e; };
    const nomi = lista(() => l.testo());
    let x = 0, y = 0;
    const nodi = lista(() => {
        x += l.intero(); y += l.intero();
        if (Math.abs(x) > 180e6 || Math.abs(y) > 90e6) throw new Error(ILLEGGIBILE);
        return [x / MILIONESIMI, y / MILIONESIMI];
    });
    let ultimo = 0;
    const vie = lista(() => ({
        nome: l.indice(nomi.length), classe: l.indice(CLASSI.length), segni: l.indice(8), velocita: l.indice(131),
        nodi: lista(() => {
            ultimo += l.intero();
            if (ultimo < 0 || ultimo >= nodi.length) throw new Error(ILLEGGIBILE);
            return ultimo;
        })
    }));
    const sbarrati = lista(() => l.indice(nodi.length));
    const divieti = lista(() => ({ da: l.indice(vie.length), per: l.indice(nodi.length), a: l.indice(vie.length), solo: l.indice(2) === 1 }));
    if (l.n !== aperto.length) throw new Error(ILLEGGIBILE);
    return { generatoIl, territorio, nodi, vie, nomi, sbarrati, divieti };
}

export function riassunto({ nodi, vie, divieti }) {
    const padre = Int32Array.from(nodi, (_, i) => i);
    const radice = (i) => { while (padre[i] !== i) { padre[i] = padre[padre[i]]; i = padre[i]; } return i; };
    let km = 0;
    for (const v of vie) {
        for (let i = 1; i < v.nodi.length; i++) {
            const [lon1, lat1] = nodi[v.nodi[i - 1]], [lon2, lat2] = nodi[v.nodi[i]];
            km += Math.hypot((lon2 - lon1) * Math.cos(lat1 * Math.PI / 180), lat2 - lat1) * 111.32;
            padre[radice(v.nodi[i])] = radice(v.nodi[i - 1]);
        }
    }
    const gruppi = new Map();
    let maggiore = 0;
    for (let i = 0; i < padre.length; i++) {
        const r = radice(i), n = (gruppi.get(r) || 0) + 1;
        gruppi.set(r, n);
        if (n > maggiore) maggiore = n;
    }
    return { strade: vie.length, punti: nodi.length, km: Math.round(km), divieti: divieti.length, collegate: nodi.length ? maggiore / nodi.length : 0 };
}
