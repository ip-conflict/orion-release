// Lo stesso calcolo dell'app (CalcoloPercorso, GrafoStrade, Zona): se cambia uno cambia anche l'altro, o sala e telefoni vedono strade diverse.

const BYTE_MASSIMI = 30 * 1024 * 1024;
const BYTE_APERTI_MASSIMI = 200 * 1024 * 1024;
const ILLEGGIBILE = 'Il file delle strade non è leggibile.';
const MILIONESIMI = 1e6;
const METRI_PER_GRADO = 111320;
const RAD = Math.PI / 180;

const SENSO_UNICO = 1, ROTATORIA = 2, RISERVATA = 4, STERRATA = 14;
// Nell'ordine di CLASSI in src/formatoStrade.js, in km/h.
const VELOCITA = [110, 50, 85, 45, 60, 40, 52, 38, 44, 32, 38, 28, 10, 14, 14, 28];

const PASSO_M = 10;
const SULLA_STRADA_M = 25;
const STESSA_DIREZIONE_GRADI = 35;
const TRATTO_MINIMO_M = 40;
const ARRIVO_SULLA_STRADA_M = 60;
const OLTRE_LA_CHIUSURA_M = 5;
const MARGINE_ZONA = 0.0003;

const RAGGI_AGGANCIO_M = [100, 300, 1000];
const AGGANCIO_IN_PIU_M = 40;
const AGGANCI_MASSIMI = 12;
const A_PIEDI_S_PER_M = 2;
const SVOLTA_S = 4;
const COSENO_SVOLTA = 0.643;
const INVERSIONE_S = 40;
const TENTATIVI = 5;

const limita = (v, min, max) => Math.min(max, Math.max(min, v));

export function distanza([lat1, lon1], [lat2, lon2]) {
    return Math.hypot(lat2 - lat1, (lon2 - lon1) * Math.cos((lat1 + lat2) / 2 * RAD)) * METRI_PER_GRADO;
}

function distanzaDaSegmento([lat, lon], a, b) {
    const k = Math.cos(lat * RAD);
    const ax = (a[1] - lon) * k, ay = a[0] - lat;
    const dx = (b[1] - lon) * k - ax, dy = b[0] - lat - ay;
    const lungo = dx * dx + dy * dy;
    const t = lungo === 0 ? 0 : limita(-(ax * dx + ay * dy) / lungo, 0, 1);
    return Math.hypot(ax + t * dx, ay + t * dy) * METRI_PER_GRADO;
}

// Di quanti metri il punto sta prima dell'inizio (negativo) o dopo la fine (positivo) del tratto.
function oltreIlTratto([lat, lon], a, b) {
    const k = Math.cos(lat * RAD);
    const dx = (b[1] - a[1]) * k, dy = b[0] - a[0];
    const lungo = Math.hypot(dx, dy);
    if (lungo === 0) return 0;
    const avanti = ((lon - a[1]) * k * dx + (lat - a[0]) * dy) / lungo;
    return (avanti < 0 ? avanti : Math.max(0, avanti - lungo)) * METRI_PER_GRADO;
}

// Da 0 a 180 gradi: una strada si percorre nei due sensi.
function direzione(a, b) {
    const k = Math.cos((a[0] + b[0]) / 2 * RAD);
    return (Math.atan2(b[0] - a[0], (b[1] - a[1]) * k) / RAD + 360) % 180;
}

function scartoDirezione(a, b) {
    const d = Math.abs(a - b) % 180;
    return Math.min(d, 180 - d);
}

function infittisci(punti) {
    if (punti.length < 2) return punti;
    const fitti = [punti[0]];
    for (let i = 1; i < punti.length; i++) {
        const a = punti[i - 1], b = punti[i];
        const parti = Math.max(1, Math.ceil(distanza(a, b) / PASSO_M));
        for (let k = 1; k <= parti; k++) fitti.push([a[0] + (b[0] - a[0]) * k / parti, a[1] + (b[1] - a[1]) * k / parti]);
    }
    return fitti;
}

const punto = (c) => (Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]) ? [c[1], c[0]] : null);
const linea = (c) => (Array.isArray(c) ? c.map(punto).filter(Boolean) : []);
function lineeDi(geometria) {
    const c = geometria?.coordinates;
    if (!Array.isArray(c)) return [];
    const linee = { LineString: () => [linea(c)], MultiLineString: () => c.map(linea), Polygon: () => c.map(linea), MultiPolygon: () => c.flatMap(p => (Array.isArray(p) ? p.map(linea) : [])) };
    return (linee[geometria.type]?.() ?? []).filter(l => l.length > 1);
}

class Zona {
    constructor(elemento) {
        this.elemento = elemento;
        this.linee = lineeDi(elemento.geometria);
        this.chiusura = elemento.tipo === 'strada_chiusa';
        this.pericolo = elemento.tipo.startsWith('pericolo_');
        this.riquadro = null;
        for (const [lat, lon] of this.linee.flat()) {
            const r = this.riquadro ??= [lat, lon, lat, lon];
            r[0] = Math.min(r[0], lat); r[1] = Math.min(r[1], lon); r[2] = Math.max(r[2], lat); r[3] = Math.max(r[3], lon);
        }
        if (this.riquadro) this.riquadro = this.riquadro.map((v, i) => v + (i < 2 ? -1 : 1) * MARGINE_ZONA * (i % 2 ? 1.6 : 1));
    }

    fuori(a, b) {
        const r = this.riquadro;
        return Math.max(a[0], b[0]) < r[0] || Math.min(a[0], b[0]) > r[2] || Math.max(a[1], b[1]) < r[1] || Math.min(a[1], b[1]) > r[3];
    }

    // Pari e dispari su tutti gli anelli insieme: vale anche con i buchi e con più aree separate.
    contiene(p) {
        if (this.chiusura || this.fuori(p, p)) return false;
        let dentro = false;
        for (const anello of this.linee) {
            for (let i = 0, j = anello.length - 1; i < anello.length; j = i++) {
                const a = anello[i], b = anello[j];
                if ((a[0] > p[0]) !== (b[0] > p[0]) && p[1] < (b[1] - a[1]) * (p[0] - a[0]) / (b[0] - a[0]) + a[1]) dentro = !dentro;
            }
        }
        return dentro;
    }

    // Chi prosegue dritto dopo la fine della chiusura le resta vicino, ma non ci passa sopra.
    sopra(p, verso) {
        return this.linee.some(l => {
            for (let j = 1; j < l.length; j++) {
                const a = l[j - 1], b = l[j];
                if (distanzaDaSegmento(p, a, b) > SULLA_STRADA_M || scartoDirezione(verso, direzione(a, b)) > STESSA_DIREZIONE_GRADI) continue;
                const oltre = oltreIlTratto(p, a, b);
                if (!(j === 1 && oltre < -OLTRE_LA_CHIUSURA_M) && !(j === l.length - 1 && oltre > OLTRE_LA_CHIUSURA_M)) return true;
            }
            return false;
        });
    }

    metriSopra(a, b) {
        if (!this.chiusura || this.fuori(a, b)) return 0;
        const pezzi = infittisci([a, b]);
        const verso = direzione(a, b);
        let quanti = 0;
        for (let i = 1; i < pezzi.length; i++) {
            if (this.sopra([(pezzi[i - 1][0] + pezzi[i][0]) / 2, (pezzi[i - 1][1] + pezzi[i][1]) / 2], verso)) quanti++;
        }
        return distanza(a, b) / (pezzi.length - 1) * quanti;
    }

    // Un tratto corto tutto sulla strada chiusa conta come uno lungo che ci passa per quaranta metri.
    toccaTratto(a, b, ancheDiStriscio = false) {
        if (this.fuori(a, b)) return false;
        if (this.chiusura) {
            const sopra = this.metriSopra(a, b);
            return sopra > 0 && (ancheDiStriscio || sopra >= Math.min(TRATTO_MINIMO_M, distanza(a, b) / 2));
        }
        return this.contiene(a) || this.contiene(b) || this.linee.some(l => l.some((c, i) => i > 0 && siIncrociano(a, b, l[i - 1], c)));
    }

    tocca(punti) {
        if (!this.chiusura) return punti.some((p, i) => i > 0 && this.toccaTratto(punti[i - 1], p));
        let metri = 0;
        for (let i = 1; i < punti.length; i++) metri += this.metriSopra(punti[i - 1], punti[i]);
        return metri >= TRATTO_MINIMO_M;
    }

    distanza(p) {
        let minima = Infinity;
        for (const l of this.linee) for (let i = 1; i < l.length; i++) minima = Math.min(minima, distanzaDaSegmento(p, l[i - 1], l[i]));
        return minima;
    }

    tieneDentro(p, metri) { return this.chiusura ? this.distanza(p) <= metri : this.contiene(p); }
}

function siIncrociano(a, b, c, d) {
    const lato = (p, q, r) => (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]);
    if (lato(a, b, c) * lato(a, b, d) > 0 || lato(c, d, a) * lato(c, d, b) > 0) return false;
    return [0, 1].every(i => Math.max(a[i], b[i]) >= Math.min(c[i], d[i]) && Math.max(c[i], d[i]) >= Math.min(a[i], b[i]));
}

class Lettore {
    constructor(dati) { this.dati = dati; this.n = 0; this.decodifica = new TextDecoder(); }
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
    quanti() { const v = this.naturale(); if (v > this.dati.length - this.n) throw new Error(ILLEGGIBILE); return v; }
    indice(limite) { const v = this.naturale(); if (v >= limite) throw new Error(ILLEGGIBILE); return v; }
    salta() { const quanti = this.quanti(); this.n += quanti; }
}

export async function apriStrade(byte) {
    if (byte.length > BYTE_MASSIMI || byte.length < 6 || String.fromCharCode(...byte.subarray(0, 4)) !== 'ORST' || byte[4] !== 1) throw new Error(ILLEGGIBILE);
    const lettore = new Blob([byte.subarray(5)]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    const pezzi = [];
    let totale = 0;
    for (;;) {
        const { done, value } = await lettore.read();
        if (done) break;
        totale += value.length;
        if (totale > BYTE_APERTI_MASSIMI) { await lettore.cancel(); throw new Error(ILLEGGIBILE); }
        pezzi.push(value);
    }
    const aperto = new Uint8Array(totale);
    let n = 0;
    for (const p of pezzi) { aperto.set(p, n); n += p.length; }
    return new Grafo(new Lettore(aperto));
}

class Grafo {
    constructor(l) {
        l.naturale();
        l.salta();
        const nomi = l.quanti();
        for (let i = 0; i < nomi; i++) l.salta();
        this.leggiPunti(l);
        const vie = this.leggiVie(l);
        this.sbarrato = new Uint8Array(this.punti);
        for (let i = l.quanti(); i > 0; i--) this.sbarrato[l.indice(this.punti)] = 1;
        this.divieti = new Map();
        for (let i = l.quanti(); i > 0; i--) {
            const da = l.indice(vie.quante), per = l.indice(this.punti), a = l.indice(vie.quante), solo = l.indice(2) === 1;
            if (!this.divieti.has(per)) this.divieti.set(per, []);
            this.divieti.get(per).push({ da, a, solo });
        }
        if (l.n !== l.dati.length) throw new Error(ILLEGGIBILE);
        this.creaArchi(vie);
        this.misura();
        this.creaGriglia();
    }

    leggiPunti(l) {
        this.punti = l.quanti();
        this.lon = new Int32Array(this.punti);
        this.lat = new Int32Array(this.punti);
        let x = 0, y = 0;
        this.lon0 = this.lat0 = Infinity;
        this.lon1 = this.lat1 = -Infinity;
        for (let i = 0; i < this.punti; i++) {
            x += l.intero(); y += l.intero();
            if (Math.abs(x) > 180e6 || Math.abs(y) > 90e6) throw new Error(ILLEGGIBILE);
            this.lon[i] = x; this.lat[i] = y;
            if (x < this.lon0) this.lon0 = x;
            if (x > this.lon1) this.lon1 = x;
            if (y < this.lat0) this.lat0 = y;
            if (y > this.lat1) this.lat1 = y;
        }
        if (!this.punti) this.lon0 = this.lat0 = this.lon1 = this.lat1 = 0;
    }

    leggiVie(l) {
        const quante = l.quanti();
        this.segni = new Uint8Array(quante);
        this.classe = new Uint8Array(quante);
        this.alSecondo = new Float32Array(quante);
        const primo = new Uint32Array(quante + 1);
        let punti = new Uint32Array(Math.max(16, this.punti + (this.punti >> 2)));
        let n = 0, ultimo = 0;
        for (let v = 0; v < quante; v++) {
            l.naturale();
            const classe = this.classe[v] = l.indice(VELOCITA.length);
            this.segni[v] = l.indice(8);
            const limite = l.indice(131);
            // In città il limite non è la velocità a cui si viaggia davvero.
            this.alSecondo[v] = (limite === 0 ? VELOCITA[classe] : Math.min(limite * 0.85, VELOCITA[classe] * 1.3)) / 3.6;
            const quanti = l.quanti();
            if (n + quanti > punti.length) {
                const piu = new Uint32Array(Math.max(n + quanti, Math.ceil(punti.length * 1.5)));
                piu.set(punti);
                punti = piu;
            }
            for (let i = 0; i < quanti; i++) {
                ultimo += l.intero();
                if (ultimo < 0 || ultimo >= this.punti) throw new Error(ILLEGGIBILE);
                punti[n++] = ultimo;
            }
            primo[v + 1] = n;
        }
        return { quante, primo, punti };
    }

    creaArchi({ quante, primo, punti }) {
        const perArco = (f) => {
            for (let v = 0; v < quante; v++) {
                const unico = this.segni[v] & SENSO_UNICO;
                for (let i = primo[v] + 1; i < primo[v + 1]; i++) {
                    const a = punti[i - 1], b = punti[i];
                    if (a === b) continue;
                    f(a, b, v);
                    if (!unico) f(b, a, v);
                }
            }
        };
        this.primoArco = new Uint32Array(this.punti + 1);
        perArco((da) => { this.primoArco[da + 1]++; });
        for (let i = 1; i <= this.punti; i++) this.primoArco[i] += this.primoArco[i - 1];
        const posto = this.primoArco.slice();
        this.archi = this.primoArco[this.punti];
        this.da = new Uint32Array(this.archi);
        this.a = new Uint32Array(this.archi);
        this.via = new Uint32Array(this.archi);
        perArco((da, a, v) => { const i = posto[da]++; this.da[i] = da; this.a[i] = a; this.via[i] = v; });
    }

    misura() {
        // Nel punto più a nord: la stima della distanza non deve mai esagerare.
        this.stretta = Math.cos(this.lat1 / MILIONESIMI * RAD);
        this.piuVeloce = this.alSecondo.reduce((m, v) => Math.max(m, v), 0) || 1;
        // A passi di un centesimo di grado: il coseno esatto per ogni arco costerebbe più del resto del calcolo.
        this.primaFascia = Math.floor(this.lat0 / 10000);
        this.fasce = Float64Array.from({ length: Math.floor(this.lat1 / 10000) - this.primaFascia + 1 }, (_, i) => Math.cos((this.primaFascia + i + 0.5) / 100 * RAD));
    }

    latDi(nodo) { return this.lat[nodo] / MILIONESIMI; }
    lonDi(nodo) { return this.lon[nodo] / MILIONESIMI; }
    puntoDa(arco) { return [this.latDi(this.da[arco]), this.lonDi(this.da[arco])]; }
    puntoA(arco) { return [this.latDi(this.a[arco]), this.lonDi(this.a[arco])]; }

    secondi(arco) {
        const a = this.da[arco], b = this.a[arco];
        const dy = this.lat[b] - this.lat[a];
        const dx = (this.lon[b] - this.lon[a]) * this.fasce[Math.floor(this.lat[a] / 10000) - this.primaFascia];
        return Math.sqrt(dx * dx + dy * dy) / MILIONESIMI * METRI_PER_GRADO / this.alSecondo[this.via[arco]];
    }

    svoltaVietata(daArco, aArco) {
        const da = this.via[daArco], a = this.via[aArco];
        return !!this.divieti.get(this.a[daArco])?.some(d => d.da === da && d.a !== da && (d.solo ? d.a !== a : d.a === a));
    }

    opposto(arco) {
        const nodo = this.a[arco];
        for (let i = this.primoArco[nodo]; i < this.primoArco[nodo + 1]; i++) if (this.a[i] === this.da[arco] && this.via[i] === this.via[arco]) return i;
        return -1;
    }

    creaGriglia() {
        const CELLA = 5000;
        this.larga = Math.floor((this.lon1 - this.lon0) / CELLA) + 1;
        this.alta = Math.floor((this.lat1 - this.lat0) / CELLA) + 1;
        const { lon, lat } = this;
        const perTratto = (f) => {
            for (let arco = 0; arco < this.archi; arco++) {
                const a = this.da[arco], b = this.a[arco];
                if (a > b && this.opposto(arco) >= 0) continue;
                const x1 = Math.floor((Math.min(lon[a], lon[b]) - this.lon0) / CELLA), x2 = Math.floor((Math.max(lon[a], lon[b]) - this.lon0) / CELLA);
                const y1 = Math.floor((Math.min(lat[a], lat[b]) - this.lat0) / CELLA), y2 = Math.floor((Math.max(lat[a], lat[b]) - this.lat0) / CELLA);
                for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) f(arco, y * this.larga + x);
            }
        };
        const quanti = new Uint32Array(this.larga * this.alta + 1);
        perTratto((_, c) => { quanti[c + 1]++; });
        for (let i = 1; i < quanti.length; i++) quanti[i] += quanti[i - 1];
        this.celle = quanti.slice();
        this.tratti = new Uint32Array(quanti[quanti.length - 1]);
        perTratto((arco, c) => { this.tratti[quanti[c]++] = arco; });
        this.cella = (gradi, zero) => Math.floor((Math.trunc(gradi * MILIONESIMI) - zero) / CELLA);
    }

    // Un arco per tratto: chi vuole anche il verso opposto lo chiede con opposto().
    trattiVicino(latSud, lonOvest, latNord, lonEst) {
        const x1 = Math.max(0, this.cella(lonOvest, this.lon0)), x2 = Math.min(this.larga - 1, this.cella(lonEst, this.lon0));
        const y1 = Math.max(0, this.cella(latSud, this.lat0)), y2 = Math.min(this.alta - 1, this.cella(latNord, this.lat0));
        const visti = new Set();
        for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) {
            const c = y * this.larga + x;
            for (let i = this.celle[c]; i < this.celle[c + 1]; i++) visti.add(this.tratti[i]);
        }
        return [...visti];
    }
}

class CodaPriorita {
    constructor() { this.chi = []; this.quanto = []; }
    svuota() { this.chi.length = this.quanto.length = 0; }
    prossimo() { return this.quanto.length ? this.quanto[0] : Infinity; }
    metti(arco, stima) {
        const { chi, quanto } = this;
        let i = chi.length;
        chi.push(arco); quanto.push(stima);
        while (i > 0) {
            const padre = (i - 1) >> 1;
            if (quanto[padre] <= stima) break;
            chi[i] = chi[padre]; quanto[i] = quanto[padre];
            i = padre;
        }
        chi[i] = arco; quanto[i] = stima;
    }
    togli() {
        const { chi, quanto } = this;
        const primo = chi[0], arco = chi.pop(), stima = quanto.pop(), n = chi.length;
        if (!n) return primo;
        let i = 0;
        for (;;) {
            let figlio = 2 * i + 1;
            if (figlio >= n) break;
            if (figlio + 1 < n && quanto[figlio + 1] < quanto[figlio]) figlio++;
            if (quanto[figlio] >= stima) break;
            chi[i] = chi[figlio]; quanto[i] = quanto[figlio];
            i = figlio;
        }
        chi[i] = arco; quanto[i] = stima;
        return primo;
    }
}

const NESSUN_DIVIETO = { chiusi: new Set(), cari: new Set(), bloccanti: [] };

export class CalcoloPercorso {
    constructor(grafo) {
        this.grafo = grafo;
        this.costo = new Float32Array(grafo.archi);
        this.precedente = new Int32Array(grafo.archi);
        this.coda = new CodaPriorita();
    }

    // Punti [latitudine, longitudine]; esito: 'trovato', 'nessuna_strada' o 'senza_strade_vicine'.
    calcola(partenza, arrivo, elementi) {
        const da = this.agganci(partenza), a = this.agganci(arrivo);
        if (!da.length || !a.length) return { esito: 'senza_strade_vicine' };
        const zone = elementi.filter(e => e.tipo === 'zona_interdetta' || e.tipo === 'strada_chiusa' || e.tipo.startsWith('pericolo_')).map(e => new Zona(e)).filter(z => z.riquadro);
        const libera = this.cerca(da, a, NESSUN_DIVIETO);
        const intorno = new Set(zone.filter(z => z.tieneDentro(partenza, SULLA_STRADA_M)));
        const delArrivo = zone.filter(z => z.tieneDentro(arrivo, ARRIVO_SULLA_STRADA_M));
        const inevitabili = new Set([...intorno, ...delArrivo]);
        const evitabili = zone.filter(z => !inevitabili.has(z));
        const chiuse = evitabili.filter(z => !z.pericolo), pericoli = evitabili.filter(z => z.pericolo);
        const sullaLibera = new Set(libera ? evitabili.filter(z => z.tocca(libera.punti)) : []);

        const evitando = libera && !inevitabili.size && !sullaLibera.size ? libera : this.trova(da, a, partenza, arrivo, [...chiuse, ...pericoli], [...inevitabili]);
        const strada = evitando ?? (pericoli.length ? this.trova(da, a, partenza, arrivo, chiuse, [...inevitabili, ...pericoli]) : null);
        const elementiDi = (elenco) => elenco.map(z => z.elemento);
        if (!strada) return { esito: 'nessuna_strada', bloccano: elementiDi(chiuse.filter(z => sullaLibera.has(z))) };
        const attraversati = evitando ? [] : pericoli.filter(z => z.tocca(strada.punti));
        const evitate = [...chiuse, ...pericoli].filter(z => sullaLibera.has(z) && !attraversati.includes(z));
        return {
            esito: 'trovato', ...strada,
            evita: elementiDi(evitate),
            attraversa: elementiDi([...attraversati, ...delArrivo.filter(z => !intorno.has(z))]),
            diretta: evitate.length ? libera.punti : []
        };
    }

    // Il risultato si ricontrolla con la geometria: se una chiusura è sfuggita al grafo, quei tratti si chiudono e si ricalcola.
    trova(da, a, partenza, arrivo, bloccanti, care) {
        const divieti = { chiusi: this.archiDi(bloccanti), cari: this.archiDi(care), bloccanti };
        for (let volta = 0; volta < TENTATIVI; volta++) {
            const strada = this.cerca(da, a, divieti);
            if (!strada) return null;
            const fitti = infittisci(strada.punti);
            const sfuggite = bloccanti.filter(z => (z.chiusura ? z.tocca(fitti) : fitti.some(p => z.contiene(p))));
            if (!sfuggite.length) return strada;
            strada.archi.forEach((arco, i) => {
                if (sfuggite.some(z => z.toccaTratto(strada.punti[i], strada.punti[i + 1], true))) this.chiudi(divieti.chiusi, arco);
            });
        }
        return null;
    }

    chiudi(archi, arco) {
        archi.add(arco);
        const opposto = this.grafo.opposto(arco);
        if (opposto >= 0) archi.add(opposto);
    }

    archiDi(zone) {
        const archi = new Set();
        for (const z of zone) for (const arco of this.grafo.trattiVicino(...z.riquadro)) {
            if (z.toccaTratto(this.grafo.puntoDa(arco), this.grafo.puntoA(arco))) this.chiudi(archi, arco);
        }
        return archi;
    }

    // Più agganci vicini, non uno: il tratto più vicino può essere un cortile che non porta da nessuna parte.
    agganci(p) {
        const k = Math.cos(p[0] * RAD);
        for (const raggio of RAGGI_AGGANCIO_M) {
            const g = raggio / METRI_PER_GRADO;
            const trovati = this.grafo.trattiVicino(p[0] - g, p[1] - g / k, p[0] + g, p[1] + g / k).map(arco => this.aggancio(arco, p, k)).filter(x => x.metri <= raggio).sort((x, y) => x.metri - y.metri);
            if (!trovati.length) continue;
            return trovati.filter(x => x.metri <= trovati[0].metri + AGGANCIO_IN_PIU_M).slice(0, AGGANCI_MASSIMI).flatMap(x => {
                const opposto = this.grafo.opposto(x.arco);
                return opposto >= 0 ? [x, { ...x, arco: opposto, quota: 1 - x.quota }] : [x];
            });
        }
        return [];
    }

    aggancio(arco, p, k) {
        const a = this.grafo.puntoDa(arco), b = this.grafo.puntoA(arco);
        const dx = (b[1] - a[1]) * k, dy = b[0] - a[0];
        const lungo = dx * dx + dy * dy;
        const quota = lungo === 0 ? 0 : limita(((p[1] - a[1]) * k * dx + (p[0] - a[0]) * dy) / lungo, 0, 1);
        const suStrada = [a[0] + dy * quota, a[1] + (b[1] - a[1]) * quota];
        return { arco, punto: suStrada, quota, metri: distanza(p, suStrada) };
    }

    peso(arco, divieti) {
        const via = this.grafo.via[arco];
        return (this.grafo.segni[via] & RISERVATA ? 6 : 1) * (this.grafo.classe[via] === STERRATA ? 2 : 1) * (divieti.cari.has(arco) ? 20 : 1);
    }

    pezzoLibero(arco, a, b, divieti) {
        return !divieti.chiusi.has(arco) || !divieti.bloccanti.some(z => z.toccaTratto(a, b));
    }

    svolta(da, a) {
        const g = this.grafo, x = g.a[da], prima = g.da[da], dopo = g.a[a];
        const dx1 = (g.lon[x] - g.lon[prima]) * g.stretta, dy1 = g.lat[x] - g.lat[prima];
        const dx2 = (g.lon[dopo] - g.lon[x]) * g.stretta, dy2 = g.lat[dopo] - g.lat[x];
        const coseno = (dx1 * dx2 + dy1 * dy2) / Math.sqrt((dx1 * dx1 + dy1 * dy1) * (dx2 * dx2 + dy2 * dy2));
        return coseno < COSENO_SVOLTA && !(g.segni[g.via[a]] & ROTATORIA) ? SVOLTA_S : 0;
    }

    // A* sugli archi e non sui punti: solo così un divieto di svolta sa da quale strada si arriva.
    cerca(da, a, divieti) {
        const { grafo: g, costo, precedente, coda } = this;
        costo.fill(Infinity);
        coda.svuota();
        const meta = a[0].punto;
        const largo = Math.max(...a.map(x => distanza(x.punto, meta)));
        const manca = (arco) => {
            const nodo = g.a[arco];
            const dy = g.latDi(nodo) - meta[0], dx = (g.lonDi(nodo) - meta[1]) * g.stretta;
            // Un millesimo in meno: la proporzione fra i gradi cambia un poco da sud a nord del territorio.
            return Math.max(0, Math.sqrt(dx * dx + dy * dy) * METRI_PER_GRADO * 0.999 - largo) / g.piuVeloce;
        };
        const arrivi = new Map();
        for (const x of a) {
            if (!this.pezzoLibero(x.arco, g.puntoDa(x.arco), x.punto, divieti)) continue;
            arrivi.set(x.arco, [...(arrivi.get(x.arco) ?? []), x]);
        }

        let migliore = Infinity, ultimo = -1, arrivo = null, diretto = null;
        da.forEach((x, i) => {
            const secondi = g.secondi(x.arco) * this.peso(x.arco, divieti);
            for (const y of a) {
                if (y.arco !== x.arco || y.quota < x.quota || !this.pezzoLibero(x.arco, x.punto, y.punto, divieti)) continue;
                const totale = (x.metri + y.metri) * A_PIEDI_S_PER_M + secondi * (y.quota - x.quota);
                if (totale < migliore) { migliore = totale; arrivo = y; diretto = x; }
            }
            if (!this.pezzoLibero(x.arco, x.punto, g.puntoA(x.arco), divieti)) return;
            const speso = Math.fround(x.metri * A_PIEDI_S_PER_M + secondi * (1 - x.quota));
            if (speso >= costo[x.arco]) return;
            costo[x.arco] = speso;
            precedente[x.arco] = -1 - i;
            coda.metti(x.arco, speso + manca(x.arco));
        });

        for (;;) {
            const stima = coda.prossimo();
            if (stima >= migliore) break;
            const arco = coda.togli();
            const speso = costo[arco];
            // La stessa strada può stare in coda più volte: vale solo la volta migliore.
            if (stima > speso + manca(arco) + 0.01) continue;
            const prova = (verso, extra) => {
                const secondi = g.secondi(verso) * this.peso(verso, divieti);
                for (const y of arrivi.get(verso) ?? []) {
                    const totale = speso + extra + secondi * y.quota + y.metri * A_PIEDI_S_PER_M;
                    if (totale < migliore) { migliore = totale; ultimo = arco; arrivo = y; diretto = null; }
                }
                if (divieti.chiusi.has(verso)) return;
                const nuovo = Math.fround(speso + extra + secondi);
                if (nuovo >= costo[verso]) return;
                costo[verso] = nuovo;
                precedente[verso] = arco;
                coda.metti(verso, nuovo + manca(verso));
            };
            const nodo = g.a[arco];
            let uscite = 0;
            if (!g.sbarrato[nodo]) for (let verso = g.primoArco[nodo]; verso < g.primoArco[nodo + 1]; verso++) {
                if (g.a[verso] === g.da[arco] || g.svoltaVietata(arco, verso)) continue;
                uscite++;
                prova(verso, this.svolta(arco, verso));
            }
            if (!uscite) {
                const opposto = g.opposto(arco);
                if (opposto >= 0) prova(opposto, INVERSIONE_S);
            }
        }

        if (!arrivo) return null;
        if (diretto) return this.strada([arrivo.arco], diretto, arrivo);
        const archi = [arrivo.arco];
        let x = ultimo;
        while (x >= 0) { archi.push(x); x = precedente[x]; }
        return this.strada(archi.reverse(), da[-1 - x], arrivo);
    }

    strada(archi, inizio, fine) {
        const punti = [inizio.punto, ...archi.slice(0, -1).map(arco => this.grafo.puntoA(arco)), fine.punto];
        let metri = 0, secondi = 0;
        archi.forEach((arco, i) => {
            const m = distanza(punti[i], punti[i + 1]);
            metri += m;
            secondi += m / this.grafo.alSecondo[this.grafo.via[arco]] + (i ? this.svolta(archi[i - 1], arco) : 0);
        });
        return { punti, archi, metri, secondi };
    }
}
