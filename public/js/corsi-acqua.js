// Corsi d'acqua nel centro operativo: la pastiglia Fiumi, i pallini sulla mappa e la scheda di una stazione.

const STILE = `
.ca-blocco { position: relative; flex-shrink: 0; }
.ca-pastiglia { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 50px; border: 1px solid var(--border-color); background: var(--surface-color); color: var(--text-muted); font: inherit; font-size: .8rem; font-weight: 600; cursor: pointer; white-space: nowrap; }
.ca-pastiglia:hover { background: var(--secondary-bg-color); color: var(--text-color); }
.ca-pastiglia.attenzione { background: var(--warning-soft-bg); border-color: #d97706; color: var(--warning-text); }
.ca-pastiglia.allarme { background: var(--danger-soft-bg); border-color: #c62828; color: var(--danger-text); }
.ca-punto { width: 10px; height: 10px; border-radius: 50%; display: inline-block; flex-shrink: 0; background: var(--ca-colore); }
.ca-sotto { --ca-colore: #2376b4; } .ca-attenzione { --ca-colore: #d97706; } .ca-allarme { --ca-colore: #c62828; } .ca-senza_soglia { --ca-colore: #5f6b76; } .ca-ferma { --ca-colore: #94a3b8; }
.ca-pannello { position: fixed; z-index: 4100; width: min(440px, calc(100vw - 16px)); box-sizing: border-box; max-height: 70dvh; overflow-y: auto; padding: 6px 16px 12px; background: var(--surface-color); color: var(--text-color); border: 1px solid var(--border-color); border-radius: 12px; box-shadow: 0 10px 30px rgba(0,0,0,.25); }
.ca-riga { display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px 0; border: 0; border-bottom: 1px solid var(--border-light-color); background: transparent; color: inherit; font: inherit; font-size: .9rem; text-align: left; cursor: pointer; }
.ca-riga:hover .ca-nome { text-decoration: underline; }
.ca-nome { flex: 1; min-width: 0; font-weight: 600; }
.ca-nome small { display: block; font-weight: 400; color: var(--text-muted); }
.ca-livello { font-weight: 700; white-space: nowrap; }
.ca-freccia { width: 1.1em; text-align: center; font-weight: 700; }
.ca-filo { width: 84px; height: 26px; flex-shrink: 0; color: var(--ca-colore); }
.ca-piede { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding-top: 10px; font-size: .8rem; color: var(--text-muted); }
.ca-collegamento { border: 0; background: transparent; padding: 0; color: var(--link-color); font: inherit; font-weight: 600; cursor: pointer; }
.ca-segnaposto { position: relative; width: 0; height: 0; }
.ca-segnaposto .ca-punto { position: absolute; left: -9px; top: -9px; width: 18px; height: 18px; box-sizing: border-box; border: 3px solid #fff; box-shadow: 0 1px 4px rgba(0,0,0,.55); cursor: pointer; }
.ca-cartello { position: absolute; left: 13px; top: -19px; display: none; padding: 2px 9px; border-radius: 10px; background: var(--ca-colore); border: 2px solid #fff; box-shadow: 0 1px 4px rgba(0,0,0,.45); color: #fff; font-size: .82rem; font-weight: 700; line-height: 1.25; white-space: nowrap; cursor: pointer; }
.ca-cartello small { display: block; font-weight: 500; font-size: .7rem; }
.ca-ferma .ca-cartello, .ca-ferma.ca-stato { background: #5f6b76; }
.ca-attenzione .ca-cartello, .ca-attenzione.ca-stato { background: #b45309; }
.ca-vicino .ca-cartello { display: block; }
.ca-scheda { width: min(320px, calc(100vw - 90px)); box-sizing: border-box; max-height: 60dvh; overflow-y: auto; padding: 14px 16px; background: var(--surface-color); color: var(--text-color); border: 1px solid var(--border-color); border-radius: 12px; box-shadow: 0 6px 20px rgba(0,0,0,.25); font-family: inherit; font-size: .85rem; line-height: 1.45; }
.ca-scheda header { display: flex; gap: 8px; align-items: flex-start; }
.ca-scheda h3 { margin: 0; flex: 1; font-size: 1.05rem; }
.ca-chiudi { border: 0; background: transparent; color: inherit; font-size: 1.5rem; line-height: 1; cursor: pointer; padding: 0 6px; }
.ca-scheda p { margin: 4px 0 0; }
.ca-tenue { color: var(--text-muted); }
.ca-grande { font-size: 1.8rem; font-weight: 700; margin-right: 8px; }
.ca-stato { display: inline-block; padding: 2px 9px; border-radius: 50px; font-size: .78rem; font-weight: 700; background: var(--ca-colore); color: #fff; }
.ca-verifica { padding: 6px 9px; border-radius: 8px; background: var(--warning-soft-bg); color: var(--warning-text); }
.ca-grafico { display: block; width: 100%; height: auto; margin-top: 8px; color: var(--text-muted); }
.ca-breve { display: none; }
@media (max-width: 1740px) { .ca-esteso { display: none; } .ca-breve:not(:empty) { display: inline; } body > header:has(.ca-blocco:not([hidden])) > div { gap: 12px !important; } }
@media (min-width: 761px) and (max-width: 1300px) {
    body > header:has(.ca-blocco:not([hidden])) { height: auto !important; min-height: 60px; flex-wrap: wrap !important; row-gap: 6px; padding: 6px 20px !important; }
    body > header:has(.ca-blocco:not([hidden])) > div { flex-wrap: wrap; }
    body:has(.ca-blocco:not([hidden])) #contenitore-avvisi { top: calc(var(--fondo-testata, 112px) + 6px) !important; }
    body > header:has(.ca-blocco:not([hidden])) > div:last-child { margin-left: auto; }
}
@media (max-width: 768px) { .ca-testo.ca-testo { display: none; } }
`;
const SVG = 'http://www.w3.org/2000/svg';
const COLORI = { attenzione: '#d97706', allarme: '#c62828', linea: '#2376b4' };
const STATI = { sotto: 'Sotto soglia', attenzione: 'Sopra attenzione', allarme: 'In allarme', senza_soglia: 'Senza soglia', ferma: 'Dati fermi' };
const FRECCE = { su: ['↑', 'in salita'], giu: ['↓', 'in discesa'], ferma: ['→', 'stabile'] };
const AVVERTENZA = 'Dati non convalidati, non sostituiscono i bollettini ufficiali.';
const ZOOM_CARTELLI = 12;
const MEMORIA_VISTI = 'orion.corsi.visti';
const MEMORIA_MAPPA = 'orion.corsi.mappa';

function el(tag, attributi = {}, ...figli) {
    const e = document.createElement(tag);
    Object.entries(attributi).forEach(([k, v]) => {
        if (k === 'testo') e.textContent = v;
        else if (k === 'suClick') e.addEventListener('click', v);
        else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v);
    });
    e.append(...figli.flat().filter(Boolean));
    return e;
}
function svg(tag, attributi = {}, ...figli) {
    const e = document.createElementNS(SVG, tag);
    Object.entries(attributi).forEach(([k, v]) => e.setAttribute(k, v));
    e.append(...figli.flat().filter(Boolean));
    return e;
}

const virgola = (n, cifre = 2) => Number(n).toFixed(cifre).replace('.', ',');
const metri = (n) => (n === null || n === undefined ? 'nessuna misura' : `${virgola(n)} m`);
const oggi = (d) => new Date(d).toDateString() === new Date().toDateString();
const ora = (d) => new Date(d).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const quando = (d) => (oggi(d) ? ora(d) : `${ora(d)} del ${new Date(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'numeric' })}`);
const freccia = (st) => {
    const [segno, detto] = (st.stato !== 'ferma' && FRECCE[st.tendenza]) || ['', ''];
    return el('span', { class: 'ca-freccia', role: detto ? 'img' : null, 'aria-label': detto || null, title: detto || null, testo: segno });
};
const leggi = (chiave) => { try { return JSON.parse(localStorage.getItem(chiave)); } catch { return null; } };
const scrivi = (chiave, valore) => { try { localStorage.setItem(chiave, JSON.stringify(valore)); } catch { /* memoria del browser piena o negata */ } };

function filo(punti) {
    const disegno = svg('svg', { class: 'ca-filo', viewBox: '0 0 84 26', 'aria-hidden': 'true' });
    if (punti.length < 2) return disegno;
    const t0 = punti[0][0], dt = punti.at(-1)[0] - t0 || 1;
    const valori = punti.map(p => p[1]);
    const medio = (Math.min(...valori) + Math.max(...valori)) / 2;
    // Almeno mezzo metro di scala: senza, due centimetri sembrerebbero una piena.
    const meta = Math.max(0.25, (Math.max(...valori) - Math.min(...valori)) / 2);
    const d = punti.map(([t, v], i) => `${i ? 'L' : 'M'}${(1 + 82 * (t - t0) / dt).toFixed(1)} ${(13 - 11 * (v - medio) / meta).toFixed(1)}`).join('');
    disegno.append(svg('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    return disegno;
}

const sogliaDi = (st, quale) => {
    const sue = [[st[quale], 'vostra'], [st.soglie_fonte?.livello?.[quale === 'attenzione' ? 0 : 1], 'ARPAV']];
    return sue.filter(([v]) => v !== null && v !== undefined);
};

function grafico(misure, st) {
    const punti = misure.filter(m => m.livello !== null).map(m => [new Date(m.istante).getTime(), m.livello]);
    if (punti.length < 2) return el('p', { class: 'ca-tenue', testo: 'Il grafico arriva con le prossime misure.' });
    const L0 = 34, R = 290, A = 10, B = 130;
    const soglie = ['attenzione', 'allarme'].flatMap(q => sogliaDi(st, q).map(([v, chi]) => ({ q, v, chi })));
    const tutti = [...punti.map(p => p[1]), ...soglie.map(s => s.v)];
    const ampiezza = Math.max(0.5, Math.max(...tutti) - Math.min(...tutti));
    const passo = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20].find(p => ampiezza / p <= 5) || 50;
    const basso = Math.floor(Math.min(...tutti) / passo) * passo, alto = Math.max(basso + passo, Math.ceil(Math.max(...tutti) / passo + 0.3) * passo);
    const fine = punti.at(-1)[0], inizio = fine - 48 * 3600000;
    const x = (t) => L0 + (R - L0) * (t - inizio) / (fine - inizio);
    const y = (v) => B - (B - A) * (v - basso) / (alto - basso);
    const g = svg('svg', { class: 'ca-grafico', viewBox: '0 0 300 150', role: 'img', 'aria-label': `Livello nelle ultime 48 ore: da ${metri(Math.min(...punti.map(p => p[1])))} a ${metri(Math.max(...punti.map(p => p[1])))}` });
    const scritta = (testo, px, py, altro = {}) => { const s = svg('text', { x: px, y: py, 'font-size': 9, fill: 'currentColor', ...altro }); s.textContent = testo; return s; };
    for (let i = 0; basso + i * passo <= alto + 1e-9; i++) {
        const v = basso + i * passo;
        g.append(svg('line', { x1: L0, x2: R, y1: y(v), y2: y(v), stroke: 'currentColor', 'stroke-opacity': 0.2 }), scritta(virgola(v, 1), L0 - 4, y(v) + 3, { 'text-anchor': 'end' }));
    }
    const mezzogiorno = new Date(inizio);
    mezzogiorno.setMinutes(0, 0, 0);
    for (let t = mezzogiorno.getTime(); t <= fine; t += 3600000) {
        const d = new Date(t);
        if (t < inizio || d.getHours() % 12 || x(t) > R - 14) continue;
        g.append(svg('line', { x1: x(t), x2: x(t), y1: B, y2: B + 3, stroke: 'currentColor' }),
            scritta(d.getHours() ? '12:00' : d.toLocaleDateString('it-IT', { day: 'numeric', month: 'numeric' }), x(t), B + 13, { 'text-anchor': 'middle' }));
    }
    for (const s of soglie) {
        g.append(svg('line', { x1: L0, x2: R, y1: y(s.v), y2: y(s.v), stroke: COLORI[s.q], 'stroke-width': 1.5, 'stroke-dasharray': '5 3' }),
            scritta(`${s.q} ${virgola(s.v)} m${s.chi === 'ARPAV' ? ' (ARPAV)' : ''}`, L0 + 4, y(s.v) - 3, { style: `fill:${COLORI[s.q]}`, 'font-weight': 700 }));
    }
    // Dove mancano più di due ore la linea si spezza: un tratto dritto sarebbe inventato.
    const d = punti.filter(([t]) => t >= inizio).map(([t, v], i, a) => `${i && t - a[i - 1][0] <= 7200000 ? 'L' : 'M'}${x(t).toFixed(1)} ${y(v).toFixed(1)}`).join('');
    g.append(svg('path', { d, fill: 'none', stroke: COLORI.linea, 'stroke-width': 2, 'stroke-linejoin': 'round' }),
        svg('circle', { cx: x(fine), cy: y(punti.at(-1)[1]), r: 3.5, fill: COLORI.linea }));
    return g;
}

export function aggiungiCorsiAcqua(map, controllo, { mostraAvviso }) {
    document.head.append(el('style', { testo: STILE }));
    const strato = L.layerGroup();
    const segnaposti = new Map();
    const mostrati = new Map();
    let dati = null;
    let nelControllo = false;
    let blocco = null, pastiglia = null, pannello = null;
    let scheda = null, aperta = null;

    const contenitore = map.getContainer();
    const guardaZoom = () => contenitore.classList.toggle('ca-vicino', map.getZoom() >= ZOOM_CARTELLI);
    map.on('zoomend', guardaZoom);
    guardaZoom();
    let staAggiornando = false;
    map.on('overlayadd overlayremove', (e) => {
        if (e.layer !== strato || staAggiornando) return;
        scrivi(MEMORIA_MAPPA, e.type === 'overlayadd');
        if (e.type === 'overlayremove') chiudiScheda();
    });

    function accendiStrato(acceso) {
        if (acceso === nelControllo) return;
        nelControllo = acceso;
        staAggiornando = true;
        if (acceso) {
            controllo.addOverlay(strato, "Corsi d'acqua");
            if (leggi(MEMORIA_MAPPA) !== false) strato.addTo(map);
        } else {
            strato.remove();
            controllo.removeLayer(strato);
            chiudiScheda();
        }
        staAggiornando = false;
    }

    function icona(st) {
        const descrizione = `${st.nome}: ${metri(st.livello)}, ${STATI[st.stato].toLowerCase()}`;
        return L.divIcon({
            className: '', iconSize: [0, 0],
            html: el('div', { class: `ca-segnaposto ca-${st.stato}`, title: descrizione },
                el('span', { class: 'ca-punto' }),
                el('span', { class: 'ca-cartello' }, metri(st.livello), ' ', freccia(st), el('small', { testo: st.nome })))
        });
    }

    function disegnaMappa() {
        const presenti = new Set(dati.stazioni.map(s => s.id));
        for (const [id, m] of segnaposti) if (!presenti.has(id)) { m.remove(); strato.removeLayer(m); segnaposti.delete(id); }
        for (const st of dati.stazioni) {
            let m = segnaposti.get(st.id);
            if (!m) {
                m = L.marker([st.lat, st.lon], { icon: icona(st), keyboard: true, alt: st.nome, zIndexOffset: -200 }).on('click', () => apriScheda(st.id));
                segnaposti.set(st.id, m);
                strato.addLayer(m);
            } else {
                m.setLatLng([st.lat, st.lon]).setIcon(icona(st));
            }
        }
    }

    function riassunto() {
        const quante = (s) => dati.stazioni.filter(st => st.stato === s).length;
        const ferme = quante('ferma');
        const coda = ferme ? `, ${ferme} ${ferme === 1 ? 'ferma' : 'ferme'}` : '';
        if (quante('allarme')) return ['allarme', `${quante('allarme')} in allarme${coda}`, quante('allarme')];
        if (quante('attenzione')) return ['attenzione', `${quante('attenzione')} sopra attenzione${coda}`, quante('attenzione')];
        if (ferme === dati.stazioni.length) {
            const ultima = ultimaMisura();
            return ['ferma', ultima ? `dati fermi dalle ${quando(ultima)}` : 'nessuna misura', 'fermi'];
        }
        const vicine = dati.stazioni.filter(st => st.stime.length).length;
        if (vicine) return ['sotto', `${vicine} verso la soglia${coda}`, `↑ ${vicine}`];
        if (quante('sotto')) return ['sotto', `sotto soglia${coda}`];
        return ['senza_soglia', `senza soglie${coda}`];
    }
    const ultimaMisura = () => dati.stazioni.map(s => s.istante).filter(Boolean).sort().at(-1);

    function disegnaPastiglia() {
        const visibile = dati.attivo && dati.stazioni.length > 0;
        if (!visibile) { chiudiPannello(); if (blocco) blocco.hidden = true; return; }
        if (!blocco) {
            pastiglia = el('button', { type: 'button', class: 'ca-pastiglia', id: 'fiumi-btn', 'aria-expanded': 'false', suClick: () => (pannello ? chiudiPannello() : apriPannello()) });
            blocco = el('div', { class: 'ca-blocco' }, pastiglia);
            (document.getElementById('allerta-btn') || document.getElementById('emergency-status-display'))?.after(blocco);
        }
        blocco.hidden = false;
        const [stato, testo, breve = ''] = riassunto();
        pastiglia.className = `ca-pastiglia ${stato}`;
        pastiglia.title = `Fiumi: ${testo}`;
        pastiglia.setAttribute('aria-label', `Fiumi: ${testo}`);
        const onde = svg('svg', { viewBox: '0 0 24 24', width: 16, height: 16, 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round' },
            ...[7, 12, 17].map(y => svg('path', { d: `M3 ${y}q2.25-3 4.5 0t4.5 0 4.5 0 4.5 0` })));
        pastiglia.replaceChildren(onde, el('span', { class: 'ca-testo', testo: 'Fiumi' }), el('span', { class: `ca-punto ca-${stato}` }), el('span', { class: 'ca-testo ca-esteso', testo }), el('span', { class: 'ca-testo ca-breve', testo: breve }));
    }

    function riempiPannello() {
        const ultima = ultimaMisura();
        const ordine = ['allarme', 'attenzione', 'sotto', 'senza_soglia', 'ferma'];
        const righe = [...dati.stazioni].sort((a, b) => ordine.indexOf(a.stato) - ordine.indexOf(b.stato)).map(st => el('button', {
            type: 'button', class: `ca-riga ca-${st.stato}`, suClick: () => { chiudiPannello(); mostraSullaMappa([st]); apriScheda(st.id); }
        },
        el('span', { class: 'ca-punto', title: STATI[st.stato] }),
        el('span', { class: 'ca-nome' }, st.nome, nota(st) ? el('small', { testo: nota(st) }) : null),
        filo(st.andamento), el('span', { class: 'ca-livello', testo: st.livello === null ? '-' : metri(st.livello) }), freccia(st)));
        pannello.replaceChildren(...righe, el('div', { class: 'ca-piede' },
            el('span', { testo: `${ultima ? `Misure delle ${quando(ultima)}` : 'Nessuna misura'} · ARPAV, non convalidate` }),
            el('button', { type: 'button', class: 'ca-collegamento', testo: 'Mostra sulla mappa', suClick: () => { chiudiPannello(); mostraSullaMappa(dati.stazioni); } }),
            dati.stato.errore ? el('span', { testo: `Ultima lettura non riuscita: ${dati.stato.errore}.` }) : null));
    }
    const fraseStima = ({ quale, soglia, alle, probabilita }, daMonte) => `${new Date(alle) <= new Date()
        ? `${daMonte ? '' : 'a questo ritmo '}può aver già superato ${quale} (${metri(soglia)})`
        : `${daMonte ? '' : 'a questo ritmo '}supera ${quale} (${metri(soglia)}) verso le ${quando(alle)}`}, probabilità circa ${probabilita}%`;
    const nota = (st) => (st.stato === 'ferma' ? (st.istante ? `fermo dalle ${quando(st.istante)}` : 'nessuna misura')
        : st.salto_il ? 'dato da verificare' : st.stime.length ? fraseStima(st.stime.at(-1), st.previsione) : null);

    function apriPannello() {
        pannello = el('div', { class: 'ca-pannello', role: 'dialog', 'aria-label': "Corsi d'acqua" });
        riempiPannello();
        // Nel corpo della pagina: la testata taglia quello che ne esce.
        document.body.append(pannello);
        const p = pastiglia.getBoundingClientRect();
        pannello.style.top = `${p.bottom + 8}px`;
        pannello.style.left = `${Math.max(8, Math.min(p.left, window.innerWidth - pannello.offsetWidth - 8))}px`;
        pastiglia.setAttribute('aria-expanded', 'true');
    }
    function chiudiPannello() {
        pannello?.remove();
        pannello = null;
        pastiglia?.setAttribute('aria-expanded', 'false');
    }

    function mostraSullaMappa(stazioni) {
        if (!map.hasLayer(strato)) strato.addTo(map);
        if (stazioni.length === 1) map.setView([stazioni[0].lat, stazioni[0].lon], Math.max(map.getZoom(), 13));
        else map.fitBounds(stazioni.map(s => [s.lat, s.lon]), { padding: [60, 60], maxZoom: 14 });
    }

    function chiudiScheda() {
        scheda?.remove();
        scheda = null;
        aperta = null;
    }
    async function apriScheda(id) {
        chiudiScheda();
        aperta = id;
        const corpo = el('section', { class: 'ca-scheda', 'aria-label': "Stazione del corso d'acqua" });
        L.DomEvent.disableClickPropagation(corpo);
        L.DomEvent.disableScrollPropagation(corpo);
        scheda = L.control({ position: 'topleft' });
        scheda.onAdd = () => corpo;
        scheda.addTo(map);
        await riempiScheda(corpo, id);
    }
    async function riempiScheda(corpo, id) {
        const st = dati.stazioni.find(s => s.id === id);
        if (!st) return chiudiScheda();
        const posto = el('div', {}, el('p', { class: 'ca-tenue', testo: 'Carico le ultime 48 ore…' }));
        const cm = st.variazione_3h === null ? null : Math.round(st.variazione_3h * 100);
        const ufficiali = st.soglie_fonte?.portata;
        const proprie = st.attenzione !== null || st.allarme !== null;
        corpo.replaceChildren(...[
            el('header', {}, el('h3', { testo: st.nome }), el('button', { type: 'button', class: 'ca-chiudi', 'aria-label': 'Chiudi la scheda', testo: '×', suClick: chiudiScheda })),
            el('p', { class: 'ca-tenue', testo: `${st.nome === st.nome_fonte ? '' : `${st.nome_fonte}. `}Livello sopra lo zero di questa stazione.` }),
            el('p', {}, el('span', { class: 'ca-grande', testo: metri(st.livello) }), el('span', { class: `ca-stato ca-${st.stato}`, testo: STATI[st.stato] })),
            cm === null || st.stato === 'ferma' ? null : el('p', {}, freccia(st), ` ${cm > 0 ? '+' : ''}${cm} cm in 3 ore`),
            st.istante ? el('p', { class: 'ca-tenue', testo: `Misura delle ${quando(st.istante)}${dati.stato.ultimo_controllo ? `, letta alle ${ora(dati.stato.ultimo_controllo)}` : ''}.` }) : null,
            st.salto_il ? el('p', { class: 'ca-verifica', testo: `Dato da verificare: salto improvviso alle ${quando(st.salto_il)}. Può essere lo strumento, oppure una piena vera.` }) : null,
            st.stime.length ? el('p', { class: 'ca-verifica', testo: `Stima: ${st.stime.map(s => fraseStima(s, st.previsione)).join('; ')}. ${st.previsione ? 'Conta quello che arriva da monte' : "Conta la salita dell'ultima ora"}, non la pioggia attesa. La probabilità viene dai casi simili già misurati.` }) : null,
            st.previsione ? el('p', { class: 'ca-tenue', testo: `Previsione: ${metri(st.previsione.fra_un_ora)} fra un'ora e ${metri(st.previsione.fra_due_ore)} fra due, guardando a monte ${st.previsione.da}.` }) : null,
            el('p', {}, el('strong', { testo: 'Ultime 48 ore' })), posto,
            proprie ? el('p', {}, el('strong', { testo: 'Soglie vostre' }), dati.soglie_origine ? `: ${dati.soglie_origine}` : '.') : null,
            ufficiali ? el('p', { testo: `Soglie della Regione in portata: ${ufficiali.join(', ')} m³/s. ${st.portata === null ? 'Adesso ARPAV non dà la portata.' : `Portata adesso: ${Math.round(st.portata)} m³/s.`}` }) : null,
            el('p', { class: 'ca-tenue' }, 'Fonte: ', el('a', { href: 'https://www.arpa.veneto.it/', target: '_blank', rel: 'noopener noreferrer', testo: 'ARPAV' }), ` (CC BY 4.0). ${AVVERTENZA}`)].filter(Boolean));
        try {
            const { misure } = await fetchApi(`/api/corsi-acqua/stazioni/${st.id}/misure`);
            posto.replaceChildren(grafico(misure, st));
        } catch {
            posto.replaceChildren(el('p', { class: 'ca-tenue', testo: 'Grafico non disponibile adesso.' }));
        }
    }

    function avvisa() {
        const visti = leggi(MEMORIA_VISTI) || {};
        const gruppi = new Map();
        for (const s of dati.stazioni.filter(s => s.da_avvisare)) {
            const chiave = `${s.fiume}|${s.da_avvisare.grado}`;
            gruppi.set(chiave, [...(gruppi.get(chiave) || []), s]);
        }
        for (const [chiave, avviso] of mostrati) if (!gruppi.has(chiave)) { avviso.chiudi(); mostrati.delete(chiave); }
        for (const [chiave, gruppo] of gruppi) {
            const firma = (s) => `${s.da_avvisare.grado}:${s.da_avvisare.dal}`;
            const firme = gruppo.map(s => `${s.id}:${firma(s)}`).join();
            if (gruppo.every(s => visti[s.id] === firma(s)) || mostrati.get(chiave)?.firme === firme) continue;
            mostrati.get(chiave)?.chiudi();
            const allarme = gruppo[0].da_avvisare.grado === 2;
            const cosa = allarme ? 'in allarme' : 'sopra attenzione';
            const segnaVisti = () => {
                const ora = leggi(MEMORIA_VISTI) || {};
                gruppo.forEach(s => { ora[s.id] = firma(s); });
                scrivi(MEMORIA_VISTI, ora);
            };
            const chiudi = mostraAvviso({
                titolo: gruppo.length === 1 ? `${gruppo[0].nome} ${cosa}` : `${gruppo[0].fiume} ${cosa} in ${gruppo.length} stazioni`,
                testo: `${gruppo.map(s => `${s.nome} ${metri(s.livello)}`).join('. ')}. Misura delle ${quando(gruppo[0].istante)}, ARPAV.`,
                urgente: allarme, chiudiCon: 'Ho visto', suChiusura: segnaVisti,
                azione: { testo: 'Vedi sulla mappa', fai: () => mostraSullaMappa(gruppo) }
            });
            mostrati.set(chiave, { firme, chiudi });
        }
    }

    async function carica() {
        try {
            dati = await fetchApi('/api/corsi-acqua');
        } catch {
            return;
        }
        dati.stazioni ||= [];
        accendiStrato(dati.attivo && dati.stazioni.length > 0);
        disegnaMappa();
        disegnaPastiglia();
        if (pannello) riempiPannello();
        if (scheda) riempiScheda(scheda.getContainer(), aperta);
        avvisa();
    }

    document.addEventListener('click', (e) => { if (pannello && !pannello.contains(e.target) && !blocco.contains(e.target)) chiudiPannello(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pannello) chiudiPannello(); });
    document.addEventListener('ws:corsi_aggiornati', carica);
    document.addEventListener('ws:emergency_status_change', carica);
    // Senza messaggi dal server i dati invecchiano: la pastiglia deve poter dire "dati fermi" da sola.
    setInterval(carica, 10 * 60 * 1000);
    carica();
}
