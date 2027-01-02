// I modelli pronti del tesserino: il server li accetta come sono, niente si sovrappone, le scritte si leggono.
//   node tests/modelli-tesserino.mjs

import fs from 'fs';
import vm from 'vm';
import { validaModelloTesserino } from '../src/modelloTesserino.js';

let falliti = 0;
const verifica = (descr, ok, dettaglio = '') => {
    console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${descr}${ok ? '' : ` -> ${JSON.stringify(dettaglio)}`}`);
    if (!ok) falliti++;
};

const window = { misuraTesto: (testo, grassetto) => testo.length * (grassetto ? 0.64 : 0.56) };
const contesto = vm.createContext({ window, document: {} });
for (const file of ['codice-barre.js', 'tesserino.js', 'modelli-tesserino.js']) {
    vm.runInContext(fs.readFileSync(new URL(`../public/js/${file}`, import.meta.url), 'utf8'), contesto, { filename: file });
}
const T = window.Tesserino;
const uguali = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const luminanza = (hex) => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrasto = (a, b) => { const [x, y] = [luminanza(a), luminanza(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const dati = { nome: 'De Franceschi Maria Antonietta', distretto: 'Gruppo Volontari di Borgo Esempio', ente: 'Regione Esempio',
    qr: 'https://orion.esempio.it/badge.html?token=esempio', cf: 'RSSMRA85T41H501Z', loghi: ['logo', 'logo'] };

console.log('\nModelli pronti del tesserino');
for (const pronto of window.MODELLI_TESSERINO) {
    for (const v of ['fronte', 'fronteRetro']) {
        const nome = `${pronto.nome}, ${v === 'fronte' ? 'solo fronte' : 'fronte e retro'}`;
        const modello = T.normalizza(pronto[v]);
        verifica(`${nome}: misure entro i limiti del disegno`, !pronto[v].posizioni
            || Object.entries(pronto[v].posizioni).every(([id, p]) => uguali(p, modello.posizioni[id])), modello.posizioni);
        verifica(`${nome}: il server lo salva senza cambiarlo`, uguali(T.normalizza(validaModelloTesserino(JSON.stringify(modello))), modello));
        const facce = T.facciate(modello, dati);
        verifica(`${nome}: il numero di facciate`, facce.length === (v === 'fronte' ? 1 : 2), facce.length);
        const problemi = [];
        for (const d of facce) {
            const presenti = T.ELEMENTI.filter(e => !e.fascia && d.forme.some(f => f.elemento === e.id));
            presenti.forEach((a, i) => presenti.slice(i + 1).forEach(b => {
                const p = d.posizioni[a.id], q = d.posizioni[b.id];
                const sx = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x), sy = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y);
                if (sx > 1.5 && sy > 1.5) problemi.push(`${d.facciata}: ${a.id} su ${b.id}`);
            }));
            const fondi = d.forme.filter(f => f.tipo === 'rett' && f.sfondo).reverse();
            for (const f of d.forme.filter(x => x.tipo === 'testo' && x.elemento !== 'codice')) {
                const cx = f.x + f.w / 2, cy = f.y + f.h / 2;
                const sotto = fondi.find(r => cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h);
                if (contrasto(f.colore, sotto.colore) < 4.5) problemi.push(`${d.facciata}: ${f.elemento} si distingue poco`);
                if (f.corpo < 5) problemi.push(`${d.facciata}: ${f.elemento} troppo piccolo`);
            }
        }
        verifica(`${nome}: niente sovrapposizioni, scritte leggibili`, problemi.length === 0, problemi);
    }
}

console.log(falliti ? `\n${falliti} prove fallite` : '\nTutto a posto');
process.exit(falliti ? 1 : 0);
