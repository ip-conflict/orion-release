// Dove andrà il livello nelle prossime due ore, guardando anche una stazione più a monte: niente rete e niente database.

import { readFileSync } from 'fs';

// Calcolati con calibra() sulle misure ARPAV dal 4 dicembre 2026 al 2 gennaio 2027, finché l'associazione non ha le sue.
export const DI_PARTENZA = JSON.parse(readFileSync(new URL('./dati/monte-partenza.json', import.meta.url), 'utf8'));

const MINUTO = 60000;
const ORA = 60 * MINUTO;
export const ORE_PREVISTE = [1, 2];
const RITARDO_MASSIMO = 12;
const SALITA_M = 0.05;
// Oltre due metri in un'ora di solito è lo strumento, e un caso solo sposterebbe tutti i pesi.
const SALTO_M = 2;
const PESO_SALITE = 20;
const SALITE_MINIME = 20;
const SALITE_PER_PROVA = 5;
const PROVE_MASSIME = 5;
const GUADAGNO_MINIMO = 0.15;
const QUANTILI = 20;

// Per ogni stazione, quelle da cui l'acqua le arriva. Essere in questo elenco non basta per fare previsioni: fa
// conservare le misure, e la calibrazione decide se servono. Fuori le foci: lì comanda la marea.
const A_MONTE = {
    271: [651, 652, 648], 628: [271, 634, 277], 651: [652, 403, 406], 652: [406], 406: [62, 680], 403: [682, 214], 682: [214],
    277: [649, 684], 634: [277, 686, 649], 649: [684, 6, 242], 684: [6, 242], 327: [628, 683, 271], 309: [327, 628], 316: [309, 327], 323: [316, 309],
    283: [374], 302: [283, 374], 629: [302], 329: [629], 646: [329],
    404: [407], 407: [194], 305: [404, 407], 285: [305], 333: [276], 303: [333, 321, 285], 308: [303, 333, 285], 444: [308], 595: [308, 303, 444], 287: [595, 308, 444],
    321: [635], 315: [278], 313: [315], 317: [313], 555: [317, 313], 304: [555, 313], 295: [304, 637], 286: [295, 304], 288: [286], 330: [325], 291: [330], 328: [291],
    332: [607], 270: [332], 301: [270, 332], 281: [301], 284: [281], 322: [273, 377], 377: [679], 273: [377],
    306: [400], 401: [400, 306], 294: [306, 401], 462: [463], 296: [462], 310: [331, 298], 299: [310, 331], 645: [292], 292: [554]
};

export const aMonteDi = (codice) => (Object.hasOwn(A_MONTE, codice) ? A_MONTE[codice].map(String) : []);

// Da ora intera a livello: la misura più vicina, se non dista più di dieci minuti.
export function perOra(misure) {
    const ore = new Map();
    for (const m of misure) {
        if (m.livello === null) continue;
        const t = new Date(m.istante).getTime(), ora = Math.round(t / ORA), scarto = Math.abs(t - ora * ORA);
        if (scarto <= 10 * MINUTO && !(ore.get(ora)?.scarto <= scarto)) ore.set(ora, { v: Number(m.livello), scarto });
    }
    return new Map([...ore].map(([ora, { v }]) => [ora, v]));
}

// Una riga per ora: quanto è salita la valle nell'ultima ora, quanto il monte nel tratto che deve ancora arrivare,
// quanto è salita poi la valle.
function righe(valle, monte, ritardo, ore) {
    const r = [];
    for (const [t, y] of valle) {
        const prima = valle.get(t - 1), dopo = valle.get(t + ore);
        const da = monte.get(t - ritardo), a = monte.get(Math.min(t, t - ritardo + ore));
        if (prima === undefined || dopo === undefined || da === undefined || a === undefined) continue;
        const riga = { t, sua: y - prima, monte: a - da, vera: dopo - y };
        if (Math.abs(riga.sua) <= SALTO_M && Math.abs(riga.monte) <= SALTO_M && Math.abs(riga.vera) <= SALTO_M * ore) r.push(riga);
    }
    return r;
}

const inSalita = (r) => r.sua >= SALITA_M || r.vera >= 2 * SALITA_M;

// Minimi quadrati con due incognite. Le salite pesano di più: quasi sempre un fiume è fermo.
function pesi(r) {
    let ss = 0.01, sm = 0, mm = 0.01, sv = 0, mv = 0, s1 = 0.01;
    for (const { sua, monte, vera } of r) {
        const p = Math.abs(vera) >= SALITA_M ? 1 + PESO_SALITE : 1;
        ss += p * sua * sua; sm += p * sua * monte; mm += p * monte * monte; sv += p * sua * vera; mv += p * monte * vera; s1 += p * sua * sua;
    }
    const det = ss * mm - sm * sm;
    return { sua: (mm * sv - sm * mv) / det, monte: (ss * mv - sm * sv) / det, sola: sv / s1 };
}

const errore = (r, previsto) => r.reduce((s, x) => s + Math.abs(x.vera - previsto(x)), 0);

function migliore(righePerRitardo, tiene) {
    let scelto = null;
    for (const [ritardo, r] of righePerRitardo) {
        const studio = r.filter(tiene), salite = studio.filter(inSalita);
        if (salite.length < SALITE_PER_PROVA) continue;
        const w = pesi(studio);
        // Un peso negativo vuol dire che le due stazioni si muovono insieme per altro, non che l'acqua scende da lì.
        if (!(w.monte > 0)) continue;
        const medio = errore(salite, x => w.sua * x.sua + w.monte * x.monte) / salite.length;
        if (!scelto || medio < scelto.medio) scelto = { medio, ritardo, ...w };
    }
    return scelto;
}

// Le piene separate da almeno un giorno: si impara da alcune e si controlla sulle altre, mai sulla stessa.
function prove(righePerRitardo) {
    const ore = [...new Set([...righePerRitardo.values()].flatMap(r => r.filter(inSalita).map(x => x.t)))].sort((a, b) => a - b);
    const gruppi = [];
    for (const t of ore) {
        const g = gruppi.at(-1);
        if (g && (t - g.a <= 24 || g.quante < SALITE_PER_PROVA)) { g.a = t; g.quante++; } else gruppi.push({ da: t, a: t, quante: 1 });
    }
    if (gruppi.length > 1 && gruppi.at(-1).quante < SALITE_PER_PROVA) gruppi.at(-2).a = gruppi.pop().a;
    while (gruppi.length > PROVE_MASSIME) {
        const i = gruppi.slice(1).reduce((m, g, k) => (g.quante + gruppi[k].quante < gruppi[m].quante + gruppi[m + 1].quante ? k : m), 0);
        gruppi[i] = { da: gruppi[i].da, a: gruppi[i + 1].a, quante: gruppi[i].quante + gruppi[i + 1].quante };
        gruppi.splice(i + 1, 1);
    }
    return gruppi;
}

// null se il monte non ha dimostrato di servire, con quante piene diverse si è potuto provare.
export function calibra(valle, monte) {
    const conto = { conMonte: 0, senza: 0, salite: 0 };
    const rapporti = [], ore = [];
    let piene = 0;
    for (const quante of ORE_PREVISTE) {
        const perRitardo = new Map();
        for (let l = 1; l <= RITARDO_MASSIMO; l++) perRitardo.set(l, righe(valle, monte, l, quante));
        const gruppi = prove(perRitardo);
        piene = gruppi.length;
        if (piene < 2) return { modello: null, piene };
        let conMonte = 0, daSola = 0, dritta = 0;
        for (const g of gruppi) {
            const dentro = (x) => x.t >= g.da - 6 && x.t <= g.a + 6;
            const w = migliore(perRitardo, x => !dentro(x));
            if (!w) return { modello: null, piene };
            const prova = perRitardo.get(w.ritardo).filter(x => dentro(x) && inSalita(x));
            conMonte += errore(prova, x => w.sua * x.sua + w.monte * x.monte);
            daSola += errore(prova, x => w.sola * x.sua);
            dritta += errore(prova, x => quante * x.sua);
            if (quante === 2) {
                conto.salite += prova.length;
                for (const x of prova) {
                    const p = w.sua * x.sua + w.monte * x.monte;
                    if (p >= SALITA_M) rapporti.push(x.vera / p);
                }
            }
        }
        conto.conMonte += conMonte;
        conto.senza += Math.min(daSola, dritta);
        const { ritardo, sua, monte: m } = migliore(perRitardo, () => true) || {};
        if (!ritardo) return { modello: null, piene };
        ore.push({ ritardo, sua: Number(sua.toFixed(3)), monte: Number(m.toFixed(3)) });
    }
    const guadagno = 1 - conto.conMonte / conto.senza;
    if (conto.salite < SALITE_MINIME || rapporti.length < SALITE_MINIME / 2) return { modello: null, piene };
    if (!(guadagno >= GUADAGNO_MINIMO)) return { modello: null, piene, bocciato: true };
    rapporti.sort((a, b) => a - b);
    return {
        piene, guadagno,
        modello: { ore, rapporti: Array.from({ length: QUANTILI }, (_, i) => Number(rapporti[Math.floor((i + 0.5) * rapporti.length / QUANTILI)].toFixed(2))) }
    };
}

function livelloAlle(punti, t) {
    const i = punti.findLastIndex(p => p.t <= t);
    if (i < 0) return null;
    const a = punti[i], b = punti[i + 1];
    if (!b) return t - a.t <= 15 * MINUTO ? a.v : null;
    return b.t - a.t > 90 * MINUTO ? null : a.v + (b.v - a.v) * (t - a.t) / (b.t - a.t);
}

// I livelli fra una e due ore, o null se manca una delle misure che servono: allora resta la sola salita.
export function prevedi({ ore, rapporti }, valle, misureMonte) {
    const monte = misureMonte.filter(m => m.livello !== null).map(m => ({ t: new Date(m.istante).getTime(), v: Number(m.livello) }));
    const { t, v } = valle.at(-1);
    const prima = livelloAlle(valle, t - ORA);
    if (prima === null) return null;
    const livelli = [];
    for (const [i, w] of ore.entries()) {
        const da = livelloAlle(monte, t - w.ritardo * ORA), a = livelloAlle(monte, Math.min(t, t + (ORE_PREVISTE[i] - w.ritardo) * ORA));
        if (da === null || a === null || Math.abs(a - da) > SALTO_M) return null;
        livelli.push(v + w.sua * (v - prima) + w.monte * (a - da));
    }
    return { livelli, rapporti };
}
