// Gli XML degli idrometri come quelli di ARPAV, con la piena vera del 20 dicembre 2026 spostata a oggi.
//   node tests/arpav-finto.mjs 3093        poi ORION_FIUMI_URL=http://127.0.0.1:3093

import http from 'http';
import { fileURLToPath } from 'url';

const ORA = 3600000;
// Misure ARPAV (CC BY 4.0), una l'ora, l'ultima alle 18 del 20 dicembre.
export const PIENA = {
    277: [-0.38, -0.38, -0.38, -0.38, -0.38, -0.38, -0.38, -0.37, -0.36, -0.36, -0.34, -0.33, -0.32, -0.23, -0.11, 0.34, 1.06, 1.55, 1.45, 1.47, 1.63, 1.90, 2.09],
    634: [0.58, 0.58, 0.58, 0.58, 0.58, 0.58, 0.59, 0.59, 0.60, 0.60, 0.61, 0.63, 0.65, 0.67, 0.78, 0.92, 1.29, 1.65, 1.65, 1.64, 1.67, 1.76, 1.82],
    686: [0.17, 0.17, 0.17, 0.17, 0.17, 0.18, 0.20, 0.23, 0.25, 0.28, 0.30, 0.36, 0.46, 0.60, 0.68, 0.89, 1.00, 0.98, 0.92, 0.90, 0.90, 0.91, 0.89],
    649: [0.32, 0.32, 0.32, 0.32, 0.32, 0.32, 0.32, 0.33, 0.32, 0.32, 0.32, 0.33, 0.33, 0.33, 0.33, 0.33, 0.34, 0.34, 0.39, 0.45, 0.48, 0.48, 0.51],
    // Il salto vero del Sonna a Feltre, 19 dicembre 2026.
    66: [4.35, 4.26, 4.32, 4.37, 4.35, 4.26, 1.22, -0.26]
};
const STAZIONI = [
    [6, 'Cordevole a Saviner', 11.98688899, 46.44264642, 1014, 'ROCCA PIETORE'], [61, 'Cordevole di Visdende a Cima Canale', 12.63080725, 46.6020538, 1246, 'SANTO STEFANO DI CADORE'],
    [66, 'Sonna a Feltre', 11.91326105, 46.0116682, 251, 'FELTRE'], [271, 'Piave a Belluno Ponte Vittoria', 12.21858643, 46.13422168, 333, 'BELLUNO'],
    [277, 'Cordevole a Ponte Mas', 12.12522031, 46.15431312, 363, 'SOSPIROLO'], [287, 'Bacchiglione a Bovolenta', 11.9389414, 45.27243536, 1, 'BOVOLENTA'],
    [634, 'Cordevole a Sass Muss', 12.11705908, 46.13963302, 343, 'SEDICO'], [649, 'Cordevole ad Agordo', 12.02103012, 46.28697726, 590, 'TAIBON AGORDINO'],
    [686, 'Mis a Gena (Sospirolo)', 12.04088762, 46.18813962, 426, 'SOSPIROLO'],
    [595, "Bacchiglione a Ponte San Nicolo'", 11.9, 45.35, 10, "PONTE SAN NICOLO'"]
];
const GUARDIE = { 287: [5.5, 6.5, 7.0] };

const istante = (ms) => new Date(ms + ORA).toISOString().replace(/\D/g, '').slice(0, 12);
const cdata = (t) => `<![CDATA[${t}]]>`;
const anagrafica = ([id, nome, x, y, quota, comune]) => `<IDSTAZ>${id}</IDSTAZ><NOME>${cdata(nome)}</NOME><X>${x}</X><Y>${y}</Y><QUOTA>${quota}</QUOTA><TIPOSTAZ>IDRO</TIPOSTAZ><PROVINCIA>BL</PROVINCIA><COMUNE>${cdata(comune)}</COMUNE>`;
const involucro = (dentro) => Buffer.from(`<?xml version="1.0" encoding="ISO-8859-1"?>\n<CONTENITORE><NOTE>${cdata('ARPAV non assume responsabilità alcuna')}</NOTE>${dentro}</CONTENITORE>`, 'latin1');

// Un punto ogni dieci minuti fra un'ora e l'altra, come i file veri.
export function ogniDieciMinuti(orarie, fine = Date.now()) {
    const ultimo = Math.floor(fine / 600000) * 600000;
    const passi = (orarie.length - 1) * 6;
    return Array.from({ length: passi + 1 }, (_, i) => {
        const h = Math.min(Math.floor(i / 6), orarie.length - 2), q = (i - h * 6) / 6;
        return [ultimo - (passi - i) * 600000, Number((orarie[h] * (1 - q) + orarie[h + 1] * q).toFixed(2))];
    });
}

export function fileStazione(id, { livelli = [], portate = [], ogni = 10 } = {}) {
    const sensore = (tipo, unita, misure, guardie = []) => `<SENSORE><ID>1</ID><PARAMNM>x</PARAMNM><TYPE>${tipo}</TYPE><UNITNM>${unita}</UNITNM><FREQ>${ogni}</FREQ>${guardie.map((g, i) => `<GUARDIA${i + 1}>${g}</GUARDIA${i + 1}>`).join('')}${misure.map(([t, v]) => `<DATI ISTANTE="${istante(t)}"><VM>${v === null ? '>>' : v}</VM></DATI>`).join('')}</SENSORE>`;
    return involucro(`<STAZIONE>${anagrafica(STAZIONI.find(s => s[0] === Number(id)) || [id, 'A monte', 11.9, 45.3, 10, 'PROVA'])}${sensore('LIVIDRO', 'm', livelli, GUARDIE[id])}${portate.length ? sensore('PORTATA', 'm3/s', portate) : ''}</STAZIONE>`);
}
export const fileElenco = () => Buffer.from(involucro(STAZIONI.map(s => `<STAZIONE>${anagrafica(s)}<LINKSTAZ>x</LINKSTAZ></STAZIONE>`).join('')));

export async function servi(porta) {
    const file = new Map(Object.entries(PIENA).map(([id, v]) => [String(id), fileStazione(id, { livelli: ogniDieciMinuti(v) })]));
    file.set('271', fileStazione(271, { livelli: ogniDieciMinuti([0.5, 0.6, 0.7]), portate: ogniDieciMinuti([280, 290, 293]) }));
    const stato = { guasto: false, richieste: [] };
    const server = http.createServer((req, res) => {
        stato.richieste.push(req.url);
        const nome = /^\/(\w+)\.xml$/.exec(req.url)?.[1];
        const corpo = nome === 'stazioni_idro' ? fileElenco() : file.get(String(Number(nome)));
        if (stato.guasto || !corpo) { res.writeHead(stato.guasto ? 503 : 404); return res.end(); }
        res.writeHead(200, { 'Content-Type': 'text/xml' });
        res.end(corpo);
    });
    await new Promise((fatto, no) => server.once('error', no).listen(porta, '127.0.0.1', fatto));
    return { stato, pubblica: (id, dati) => file.set(String(id), fileStazione(id, dati)), chiudi: () => server.close() };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const porta = Number(process.argv[2] || 3093);
    await servi(porta);
    console.log(`ARPAV finto su http://127.0.0.1:${porta}`);
}
