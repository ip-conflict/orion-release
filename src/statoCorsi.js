// Dalle misure di una stazione allo stato che vede la sala: niente rete e niente database, così si prova da solo.

import { prevedi } from './previsioneMonte.js';

const MINUTO = 60000;
const ORA = 60 * MINUTO;
const ISTERESI_M = 0.05;
const FERMO_TENDENZA_M = 0.05;
// Oltre le due ore, sulle misure ARPAV di dicembre 2026, la stima sbaglia più di quanto aiuti.
const ORIZZONTE_STIMA = 2 * ORA;
const SALITA_MINIMA_STIMA_M = 0.05;
const MINUTI_TRA_SALITE = 6 * 60;
// Quante stime su cento si avverano entro due ore, per mezz'ora che manca alla soglia: contate sulle misure ARPAV
// di dicembre 2026. Chi supera il massimo degli ultimi due giorni è in piena, chi no spesso è una diga o una marea.
const PROBABILITA = { massimo_nuovo: [90, 75, 65, 45], gia_visto: [60, 40, 30, 15], storia_corta: [75, 55, 45, 25] };
const ORE_PER_IL_MASSIMO = 32;
export const GRADI = ['sotto', 'attenzione', 'allarme'];

export const ferma = (istante, ogniMinuti, adesso) => adesso - istante > Math.max(90, ogniMinuti * 2 + 30) * MINUTO;

// Un metro in dieci minuti, due in un'ora: di solito è lo strumento (un cambio dello zero), ma può essere una
// piena vera, perciò il dato si segnala e non si scarta mai.
function salto(livelli) {
    for (let i = livelli.length - 1; i > 0; i--) {
        const dt = livelli[i].t - livelli[i - 1].t;
        if (livelli.at(-1).t - livelli[i].t > 3 * ORA) return null;
        if (dt <= 3 * ORA && Math.abs(livelli[i].v - livelli[i - 1].v) > Math.max(1, 2 * dt / ORA)) return livelli[i].t;
    }
    return null;
}

function gradoDi(livello, portata, st, margine = 0) {
    const sopra = (valore, soglia) => valore !== null && soglia !== null && soglia !== undefined && valore >= soglia - margine;
    const l = st.soglie_fonte?.livello, p = st.soglie_fonte?.portata;
    const perPortata = margine ? 0.97 : 1;
    const sopraPortata = (n) => portata !== null && p && portata >= p[n] * perPortata;
    if (sopra(livello, st.allarme) || sopra(livello, l?.[1]) || sopraPortata(1)) return 2;
    if (sopra(livello, st.attenzione) || sopra(livello, l?.[0]) || sopraPortata(0)) return 1;
    return 0;
}

function confrontoCoiGiorniPrima(livelli, ultimo) {
    const prima = livelli.filter(m => m.t <= ultimo.t - 4 * ORA && m.t >= ultimo.t - 48 * ORA);
    if (new Set(prima.map(m => Math.floor(m.t / ORA))).size < ORE_PER_IL_MASSIMO) return 'storia_corta';
    return prima.every(m => m.v < ultimo.v) ? 'massimo_nuovo' : 'gia_visto';
}

const sogliaPiuBassa = (st, quale, n) => {
    const soglie = [st[quale], st.soglie_fonte?.livello?.[n]].filter(s => s !== null && s !== undefined);
    return soglie.length ? Math.min(...soglie) : null;
};

function stimaDaMonte(ultimo, { livelli, rapporti }, st) {
    const picco = Math.max(...livelli);
    return [['attenzione', 0], ['allarme', 1]].flatMap(([quale, n]) => {
        const soglia = sogliaPiuBassa(st, quale, n);
        if (soglia === null || ultimo.v >= soglia || picco < soglia) return [];
        const da = livelli[0] >= soglia ? [ultimo.v, livelli[0], 0] : [livelli[0], livelli[1], 1];
        const tra = (da[2] + (soglia - da[0]) / (da[1] - da[0])) * ORA;
        // Quante volte, nei casi di prova, la salita vera è stata almeno la parte che manca di quella prevista.
        const servono = (soglia - ultimo.v) / (picco - ultimo.v);
        const quota = rapporti.filter(r => r >= servono).length / rapporti.length * 100;
        return [{ quale, soglia, alle: new Date(ultimo.t + tra), probabilita: Math.min(90, Math.max(10, Math.round(quota / 5) * 5)) }];
    });
}

function stimaSuperamenti(livelli, ultimo, unOraFa, st) {
    if (!unOraFa || ultimo.v - unOraFa.v < SALITA_MINIMA_STIMA_M) return [];
    const ritmo = (ultimo.v - unOraFa.v) / (ultimo.t - unOraFa.t);
    const perMezzOra = PROBABILITA[confrontoCoiGiorniPrima(livelli, ultimo)];
    return [['attenzione', 0], ['allarme', 1]].flatMap(([quale, n]) => {
        const soglia = sogliaPiuBassa(st, quale, n);
        if (soglia === null || ultimo.v >= soglia) return [];
        const tra = (soglia - ultimo.v) / ritmo;
        return tra <= ORIZZONTE_STIMA ? [{ quale, soglia, alle: new Date(ultimo.t + tra), probabilita: perMezzOra[Math.min(3, Math.floor(tra / (30 * MINUTO)))] }] : [];
    });
}

export function valuta(misure, st, adesso = Date.now()) {
    const conLivello = misure.filter(m => m.livello !== null).map(m => ({ t: new Date(m.istante).getTime(), v: Number(m.livello) }));
    const conPortata = misure.filter(m => m.portata !== null).map(m => ({ t: new Date(m.istante).getTime(), v: Number(m.portata) }));
    const ultimo = conLivello.at(-1);
    if (!ultimo) return { stato: 'ferma', livello: null, istante: null, portata: null, variazione_3h: null, tendenza: null, salita_cm: null, salto_il: null, stime: [], previsione: null };

    const penultimo = conLivello.at(-2);
    const vicine = penultimo && ultimo.t - penultimo.t <= Math.max(90, st.ogni_minuti * 2 + 15) * MINUTO;
    const confermato = vicine ? Math.min(ultimo.v, penultimo.v) : null;
    // La portata esce con mezz'ora di ritardo sul livello, e certe volte manca per giorni.
    const ultimaPortata = conPortata.at(-1);
    const portataFresca = (m) => (m && ultimo.t - m.t <= 2.5 * ORA ? m.v : null);
    const portata = portataFresca(ultimaPortata);
    const portataPrima = portataFresca(conPortata.at(-2));
    const portataConfermata = portata === null || portataPrima === null ? null : Math.min(portata, portataPrima);

    const fa = (ore, tolleranza) => conLivello.filter(m => Math.abs(ultimo.t - ore * ORA - m.t) <= tolleranza)
        .sort((a, b) => Math.abs(ultimo.t - ore * ORA - a.t) - Math.abs(ultimo.t - ore * ORA - b.t))[0];
    const unOraFa = fa(1, 20 * MINUTO), treOreFa = fa(3, 40 * MINUTO);
    const variazione = treOreFa ? ultimo.v - treOreFa.v : null;
    // Con una misura l'ora la conferma arriverebbe un'ora dopo: lì la salita vale subito.
    const confermatoSalita = vicine && ultimo.t - penultimo.t <= 30 * MINUTO ? confermato : ultimo.v;

    const haSoglie = [st.attenzione, st.allarme].some(s => s !== null && s !== undefined) || !!st.soglie_fonte?.livello || (!!st.soglie_fonte?.portata && portata !== null);
    const saltoIl = salto(conLivello);
    const vecchio = ferma(ultimo.t, st.ogni_minuti, adesso);
    const previsione = vecchio || saltoIl || !st.monte ? null : prevedi(st.monte.modello, conLivello, st.monte.misure);
    return {
        stato: vecchio ? 'ferma' : haSoglie ? GRADI[gradoDi(ultimo.v, portata, st)] : 'senza_soglia',
        grado_confermato: vecchio ? null : gradoDi(confermato, portataConfermata, st),
        grado_con_margine: vecchio ? null : gradoDi(ultimo.v, portata, st, ISTERESI_M),
        solo_portata: gradoDi(confermato, null, st) < gradoDi(confermato, portataConfermata, st),
        livello: ultimo.v, istante: new Date(ultimo.t), portata,
        variazione_3h: variazione,
        tendenza: variazione === null ? null : variazione >= FERMO_TENDENZA_M ? 'su' : variazione <= -FERMO_TENDENZA_M ? 'giu' : 'ferma',
        salita_cm: unOraFa ? Math.round((confermatoSalita - unOraFa.v) * 100) : null,
        salto_il: saltoIl,
        stime: vecchio || saltoIl ? [] : previsione ? stimaDaMonte(ultimo, previsione, st) : stimaSuperamenti(conLivello, ultimo, unOraFa, st),
        previsione
    };
}

// Cosa dire di nuovo alla sala, e cosa ricordare per non ripeterlo.
export function novita(valutata, st, adesso = Date.now()) {
    const prima = st.avvisato || {};
    const dopo = { ...prima };
    const fatti = [];
    if (valutata.stato === 'ferma') return { fatti, avvisato: dopo };
    const gradoPrima = prima.grado || 0;
    // ARPAV può smettere di dare la portata per giorni: il fiume non è rientrato, non lo si sa.
    const portataSparita = prima.per_portata && valutata.portata === null;
    if (valutata.grado_confermato > gradoPrima) {
        dopo.grado = valutata.grado_confermato;
        dopo.dal = new Date(adesso).toISOString();
        dopo.per_portata = valutata.solo_portata;
        fatti.push(GRADI[dopo.grado]);
    } else if (valutata.grado_con_margine < gradoPrima && !portataSparita) {
        dopo.grado = valutata.grado_con_margine;
        if (!dopo.grado) fatti.push('rientro');
    }
    const daPoco = prima.salita_il && adesso - new Date(prima.salita_il).getTime() < MINUTI_TRA_SALITE * MINUTO;
    if (st.salita_cm && valutata.salita_cm !== null && valutata.salita_cm >= st.salita_cm && !daPoco) {
        dopo.salita_il = new Date(adesso).toISOString();
        fatti.push('salita');
    }
    if (valutata.salto_il && valutata.salto_il !== prima.salto_il) {
        dopo.salto_il = valutata.salto_il;
        fatti.push('salto');
    }
    return { fatti, avvisato: dopo };
}
