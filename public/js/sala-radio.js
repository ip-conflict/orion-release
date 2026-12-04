// La pagina Sala radio: chi mi sta parlando, chi mi sentirà se premo. Il collegamento e l'audio
// sono quelli di voce-co.js; qui c'è solo la vista. Il disegno è spiegato nel piano L8.2.

import {
    apriCanaleDiretto, chiudiDiretto, chiudiSos, prendiInCarico, silenziaEmergenza, confermaRicevuto, disegna, el, icona, iniziaTrasmissione, motore,
    nomeCanale, ora, riascolta, ricordaMessaggio, rilascia, sala, secondi, stato, usaVista
} from '/js/voce-co.js';

const CHIAVE = 'orion.sala-radio';
// Un clic di passaggio sul riquadro non deve aprire il microfono.
const RITARDO_RIQUADRO_MS = 300;
const AGGIORNA_SALA_MS = 30_000;
const STORICO_MOSTRATO = 60;

const leggiImpostazioni = () => {
    try { return { coda: 'subito', lato: -0.7, livello: 0.67, volume: 1, tema: 'dark', ...JSON.parse(localStorage.getItem(CHIAVE) || '{}') }; } catch { return { coda: 'subito', lato: -0.7, livello: 0.67, volume: 1, tema: 'dark' }; }
};
const impostazioni = leggiImpostazioni();
const salva = () => {
    try { localStorage.setItem(CHIAVE, JSON.stringify(impostazioni)); } catch { /* vale per questa pagina */ }
};

let dati = { squadre: [], coordinatori: [], capisquadra: [], recenti: [], rubrica: [] };
let scelto = null;
let firmaPresenze = '';
let caricamento = null;
let ultimaVoce = null;

const $ = (id) => document.getElementById(id);
const tipoDi = (canale) => canale === 'generale' ? 'generale' : canale === 'avvisi' ? 'avviso' : canale?.startsWith('squadra:') ? 'squadra' : 'diretto';
const maiuscola = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
const lettera = (nome) => String(nome || '?').trim().charAt(0).toUpperCase();
const sigla = (nome) => String(nome || '?').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join('');
const breve = (nome) => {
    const parti = String(nome || '').trim().split(/\s+/);
    return parti.length > 1 ? `${parti[0][0]}. ${parti.slice(1).join(' ')}` : parti[0] || '';
};
const persone = () => [...dati.coordinatori, ...dati.capisquadra, ...dati.recenti, ...dati.rubrica];
const personaDi = (canale) => persone().find(p => `diretto:${p.id}` === canale);
const squadraDi = (canale) => dati.squadre.find(s => s.canale === canale);
const nomeScelto = (canale) => squadraDi(canale)?.nome_radio || personaDi(canale)?.nome || nomeCanale(canale);
const parlaOra = (canale) => stato.parola[canale] || (motore.attuale?.meta.canale === canale ? motore.attuale.meta.autore : null);
const daSentire = (canale) => [...stato.messaggi.values()].filter(m => m.canale === canale && !m.da_sala && !m.riprodotto_in_sala && !m.ricevuto_da
    && m.autore?.id !== stato.utente?.id).length;

function avviso(testo, tipo = 'info', durata) {
    const tipi = { success: 'successo', error: 'errore', warning: 'attenzione' };
    window.notifica?.(testo, tipi[tipo] || 'info', durata);
}

function applicaSuono() {
    sala.coda = impostazioni.coda;
    motore.impostaVolume(Number(impostazioni.volume));
    motore.posizione = (meta) => {
        if (meta.priorita === 'emergenza' || meta.canale === 'generale' || meta.canale === 'avvisi') return null;
        return { lato: Number(impostazioni.lato), volume: Number(impostazioni.livello) };
    };
    // "Solo quando nessuno parla": aspetta finché qualcun altro ha la parola; il SOS non aspetta mai.
    // Un SOS non preso in carico ferma la coda: prima si risponde a lui.
    motore.trattieni = (voce) => voce.meta.priorita !== 'emergenza' && !voce.riascolto && (stato.emergenze.size > 0
        || (impostazioni.coda === 'silenzio' && Object.values(stato.parola).some(chi => chi && chi.nome !== voce.meta.autore?.nome)));
}

async function caricaSala() {
    if (caricamento) return caricamento;
    caricamento = fetchApi('/api/voce/sala')
        .then(d => { dati = d; disegna(); })
        .catch(e => console.warn('[Sala radio] Elenco non aggiornato:', e.message))
        .finally(() => { caricamento = null; });
    return caricamento;
}

async function caricaStorico(canale) {
    try {
        const { messaggi } = await fetchApi(`/api/voce/messaggi?canale=${encodeURIComponent(canale)}&limite=${STORICO_MOSTRATO}`);
        for (const m of messaggi) ricordaMessaggio(m);
        disegna();
    } catch (e) {
        console.warn('[Sala radio] Storico non caricato:', e.message);
    }
}

async function scegli(canale, persona = null) {
    if (persona && !stato.canali.has(canale)) {
        if (!persona.diretto) {
            avviso(`Con ${persona.nome} non si può aprire un canale diretto: non è in una squadra.`, 'error', 5000);
            return;
        }
        scelto = { canale: `diretto:${persona.id}`, apertura: true, dal: Date.now() };
        disegna();
        try {
            scelto = { canale: await apriCanaleDiretto(persona.id), dal: Date.now() };
            caricaSala();
        } catch (e) {
            scelto = null;
            avviso(e.message, 'error', 6000);
        }
    } else {
        scelto = { canale, dal: Date.now() };
    }
    if (scelto) caricaStorico(scelto.canale);
    disegna();
}

function lasciaScelta() {
    scelto = null;
    caricaStorico('generale');
    disegna();
}

// Il rilascio si ascolta sul documento: mentre si tiene premuto la pagina si ridisegna.
function tieniPremuto(bottone, canale, { ritardo = 0, priorita } = {}) {
    bottone.addEventListener('contextmenu', (e) => e.preventDefault());
    bottone.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || bottone.disabled) return;
        e.preventDefault();
        let partita = false;
        const via = () => { partita = true; iniziaTrasmissione(canale, { priorita }); };
        const attesa = ritardo ? setTimeout(via, ritardo) : (via(), null);
        const lascia = () => {
            document.removeEventListener('pointerup', lascia, true);
            document.removeEventListener('pointercancel', lascia, true);
            clearTimeout(attesa);
            if (partita) rilascia();
        };
        document.addEventListener('pointerup', lascia, true);
        document.addEventListener('pointercancel', lascia, true);
    });
}

function pillola(canale, testo) {
    return el('span', { class: `sr-pillola sr-${tipoDi(canale)}`, testo });
}

function disegnaSos(box) {
    const aperti = [...stato.emergenze.values()];
    const { meta, dettagli, ascoltata } = aperti[0];
    box.className = 'sr-ti-parla sr-sos';
    box.replaceChildren(...[
        pillola(meta.canale, 'SOS'),
        el('span', { class: 'sr-lettera', testo: lettera(meta.nome_radio || meta.autore?.squadra || meta.autore?.nome) }),
        el('span', { class: 'sr-sos-testo' },
            el('strong', { testo: `${meta.autore?.nome || 'Sconosciuto'}${meta.autore?.squadra ? ` · ${meta.autore.squadra}` : ''}` }),
            el('span', { testo: [`alle ${ora(meta.registrato_il)}`, dettagli?.telefono, meta.trascrizione ? `«${meta.trascrizione}»` : null].filter(Boolean).join(' · ') })),
        aperti.length > 1 ? el('span', { class: 'sr-poi', testo: `e altri ${aperti.length - 1} SOS` }) : null,
        el('button', { type: 'button', class: 'sr-bottone', disabled: !meta.durata_ms, onclick: () => { silenziaEmergenza(meta.id); riascolta(meta); } }, icona('play'), ' Ascolta'),
        ascoltata ? null : el('button', { type: 'button', class: 'sr-bottone', title: 'Ferma l\'allarme di questa postazione: resta un richiamo ogni 30 secondi', onclick: () => { silenziaEmergenza(meta.id); disegna(); } }, icona('bell-slash'), ' Silenzia'),
        el('button', { type: 'button', id: 'sr-prendo', class: 'sr-bottone sr-prendo', onclick: (e) => { e.currentTarget.disabled = true; prendiInCarico(meta.id); } }, icona('hand'), ' Prendo in carico')
    ].filter(Boolean));
}

function disegnaSosPresi() {
    const presi = stato.sos.filter(x => x.presa);
    $('sr-sos-presi').replaceChildren(...presi.map(x => el('div', { class: 'sr-sos-preso' },
        icona('triangle-exclamation'),
        el('span', { testo: `SOS di ${x.autore?.nome || ''}${x.autore?.squadra ? ` (${x.autore.squadra})` : ''} · preso in carico da ${x.presa.nome} alle ${ora(x.presa.il)}` }),
        x.mia ? el('button', { type: 'button', class: 'sr-bottone sr-piccolo', onclick: () => chiudiSos(x) }, icona('check'), ' Chiudi l\'SOS') : null)));
}

function disegnaTiParla() {
    const box = $('sr-ti-parla');
    if (stato.emergenze.size && !stato.tx) return disegnaSos(box);
    const tx = stato.tx;
    const voce = motore.attuale;
    const poi = motore.coda[0]?.meta;
    const dopo = poi ? el('span', { class: 'sr-poi', testo: `Poi: ${poi.autore?.nome || ''}${poi.nome_radio ? ` (${poi.nome_radio})` : ''}${motore.coda.length > 1 ? ` e altri ${motore.coda.length - 1}` : ''}` }) : null;
    if (tx) {
        const trascorso = Math.floor((Date.now() - tx.dal) / 1000);
        box.className = 'sr-ti-parla sr-tu';
        box.replaceChildren(...[pillola(tx.canale, tx.canale === 'generale' ? 'SUL GENERALE' : `SOLO ${nomeScelto(tx.canale).toUpperCase()}`),
            el('strong', { testo: tx.concesso ? 'Stai parlando' : 'Aspetto la parola…' }),
            el('span', { class: 'sr-livello', style: `--livello: ${Math.min(1, (tx.livello || 0) * 6)}` }),
            el('span', { class: 'sr-secondi', testo: tx.concesso ? `${trascorso} s` : '' }), dopo].filter(Boolean));
        return;
    }
    if (voce) {
        const m = voce.meta;
        ultimaVoce = m;
        const canale = m.canale;
        box.className = `sr-ti-parla sr-parla${m.priorita === 'emergenza' ? ' sr-sos' : ''}`;
        box.replaceChildren(...[
            pillola(canale, m.priorita === 'emergenza' ? 'SOS' : canale === 'generale' ? 'SUL GENERALE' : canale === 'avvisi' ? 'AVVISO' : nomeScelto(canale).toUpperCase()),
            el('span', { class: 'sr-lettera', testo: lettera(m.nome_radio || m.autore?.squadra || m.autore?.nome) }),
            el('strong', { testo: `${m.autore?.nome || 'Sconosciuto'}${m.autore?.squadra && !m.da_sala ? ` · ${m.autore.squadra}` : m.da_sala ? ' · sala' : ''}` }),
            el('span', { class: 'sr-onda', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'), el('i')),
            el('span', { class: 'sr-secondi', testo: m.durata_ms ? secondi(m.durata_ms) : 'in diretta' }),
            dopo].filter(Boolean));
        return;
    }
    box.className = 'sr-ti-parla';
    const ultimo = ultimaVoce;
    box.replaceChildren(...[el('strong', { testo: 'Silenzio radio' }),
        ultimo ? el('span', { class: 'sr-tenue', testo: `Ultimo: ${ultimo.autore?.nome || ''}${ultimo.nome_radio ? ` (${ultimo.nome_radio})` : ''} alle ${ora(ultimo.registrato_il)}` }) : null,
        dopo].filter(Boolean));
}

// In cima ai canali: tocca per tornare al Generale, che è anche quello che si vede quando non si è scelto niente.
function rigaGenerale() {
    const parla = parlaOra('generale');
    const n = daSentire('generale');
    return el('li', {},
        el('button', { type: 'button', class: `sr-riga sr-canale-generale${scelto ? '' : ' sr-scelta'}${parla ? ' sr-in-onda' : ''}`, dataset: { canale: 'generale' },
            title: 'Il Generale: lo storico di tutti, e si parla con il tasto grande in basso', onclick: lasciaScelta },
            el('span', { class: 'sr-lettera sr-lettera-generale' }, icona('tower-broadcast')),
            el('span', { class: 'sr-riga-testo' },
                el('strong', { testo: 'Generale' }),
                el('span', { class: 'sr-tenue', testo: parla ? `Parla ${parla.nome}` : 'Tutte le squadre e la sala' })),
            parla ? el('span', { class: 'sr-onda', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'), el('i')) : null,
            n ? el('span', { class: 'sr-da-sentire', title: 'Messaggi che nessuna postazione ha ascoltato', testo: String(n) }) : null));
}

// Senza canali di squadra la squadra si vede (stato, dove, chi ha la voce accesa) ma non si sceglie: si parla sul Generale.
function rigaSquadraSenzaCanale(s) {
    const conSos = stato.sos.some(x => x.autore?.squadra === s.nome_radio);
    const accesi = s.membri.filter(m => m.collegato).length;
    return el('li', {},
        el('div', { class: `sr-riga sr-squadra sr-senza-canale${conSos ? ' sr-con-sos' : ''}`, title: 'Le squadre parlano tutte sul Generale' },
            el('span', { class: 'sr-lettera', testo: lettera(s.nome_radio) }),
            el('span', { class: 'sr-riga-testo' },
                el('strong', { testo: s.nome_radio }),
                el('span', { class: 'sr-tenue', testo: [maiuscola(s.stato), s.dove].filter(Boolean).join(' · ') })),
            el('span', { class: 'sr-telefoni', title: 'Telefoni con la voce accesa / membri della squadra' }, icona('mobile-screen'), ` ${accesi}/${s.membri.length}`)));
}

function rigaSquadra(s) {
    if (!s.canale) return rigaSquadraSenzaCanale(s);
    const conSos = [...stato.emergenze.values()].some(e => e.meta.canale === s.canale) || stato.sos.some(x => x.autore?.squadra === s.nome_radio);
    const parla = parlaOra(s.canale);
    const p = stato.presenze[s.canale];
    const n = daSentire(s.canale);
    return el('li', {},
        el('button', { type: 'button', class: `sr-riga sr-squadra${scelto?.canale === s.canale ? ' sr-scelta' : ''}${parla ? ' sr-in-onda' : ''}${conSos ? ' sr-con-sos' : ''}`, dataset: { canale: s.canale },
            onclick: () => scegli(s.canale) },
            el('span', { class: 'sr-lettera', testo: lettera(s.nome_radio) }),
            el('span', { class: 'sr-riga-testo' },
                el('strong', { testo: s.nome_radio }),
                el('span', { class: 'sr-tenue', testo: parla ? `Parla ${parla.nome}` : [maiuscola(s.stato), s.dove].filter(Boolean).join(' · ') })),
            parla ? el('span', { class: 'sr-onda', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'), el('i')) : null,
            n ? el('span', { class: 'sr-da-sentire', title: 'Messaggi che nessuna postazione ha ascoltato', testo: String(n) }) : null,
            p?.membri != null ? el('span', { class: 'sr-telefoni', title: 'Telefoni con la voce accesa / membri della squadra' }, icona('mobile-screen'), ` ${p.in_ascolto}/${p.membri}`) : null));
}

function rigaPersona(p) {
    const canale = `diretto:${p.id}`;
    const parla = stato.parola[canale];
    return el('li', {},
        el('button', { type: 'button', class: `sr-riga sr-persona${scelto?.canale === canale ? ' sr-scelta' : ''}${parla ? ' sr-in-onda' : ''}`, dataset: { persona: String(p.id) },
            title: p.diretto ? `Parla solo con ${p.nome}` : 'Non è in una squadra: niente canale diretto',
            disabled: !p.diretto, onclick: () => scegli(canale, p) },
            el('span', { class: 'sr-sigla', testo: sigla(p.nome) }),
            el('span', { class: 'sr-riga-testo' },
                el('strong', { testo: p.nome }),
                el('span', { class: 'sr-tenue', testo: [p.squadra, p.collegato === 'app' ? 'app' : p.collegato === 'web' ? 'web' : 'non collegato'].filter(Boolean).join(' · ') })),
            parla ? el('span', { class: 'sr-onda', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'), el('i')) : null,
            el('span', { class: `sr-pallino${p.collegato ? ' acceso' : ''}`, title: p.collegato ? 'Ha la voce accesa' : 'Non ha la voce accesa' })));
}

function gruppoPersone(titolo, elenco) {
    if (!elenco.length) return null;
    return el('div', { class: 'sr-gruppo' }, el('h3', { testo: titolo }), el('ul', { class: 'sr-elenco' }, elenco.map(rigaPersona)));
}

function chiAscolta(canale) {
    const s = squadraDi(canale);
    if (s) return s.membri.filter(m => m.collegato).map(m => m.nome);
    const p = personaDi(canale);
    return p?.collegato ? [p.nome] : [];
}

function disegnaRiquadro() {
    const box = $('sr-riquadro');
    if (!scelto) {
        box.replaceChildren(el('div', { class: 'sr-riquadro-vuoto', testo: dati.canali_squadra === false
            ? 'Sei sul Generale: ti sentono tutti con il tasto grande in basso. Le squadre sono tutte qui; per parlare solo a una persona, sceglila.'
            : 'Sei sul Generale: ti sentono tutti con il tasto grande in basso. Per parlare solo a una squadra o a una persona, sceglila.' }));
        return;
    }
    const { canale } = scelto;
    const nome = nomeScelto(canale);
    const tipo = tipoDi(canale);
    const pronto = stato.canali.get(canale)?.parla && stato.collegato;
    const ascoltano = chiAscolta(canale);
    const mio = stato.tx?.canale === canale;
    const testa = el('div', { class: 'sr-riquadro-testa' },
        el('strong', { testo: `PARLI SOLO ${tipo === 'squadra' ? 'AD' : 'CON'} ${nome.toUpperCase()}` }),
        tipo === 'diretto' ? el('button', { type: 'button', class: 'sr-bottone sr-piccolo', title: 'Chiude il canale diretto: dal suo telefono sparisce',
            onclick: () => { chiudiDiretto(canale); lasciaScelta(); setTimeout(caricaSala, 800); } }, 'Chiudi il diretto') : null,
        el('button', { type: 'button', class: 'sr-bottone sr-piccolo', id: 'sr-riquadro-chiudi', onclick: lasciaScelta }, icona('xmark'), ' Chiudi'));
    let sotto;
    if (mio) sotto = stato.tx.concesso ? `Stai parlando · ti sente solo ${nome}` : 'Aspetto la parola…';
    else if (scelto.apertura || !stato.canali.has(canale)) sotto = 'Apro il canale…';
    else if (!ascoltano.length) sotto = tipo === 'squadra' ? 'Nessuno ha la voce accesa: il messaggio resta da ascoltare' : `${nome} non ha la voce accesa: il messaggio resta da ascoltare`;
    else if (tipo === 'diretto') sotto = `Ti sente solo ${nome}`;
    else sotto = `Ti sentono in ${ascoltano.length}: ${ascoltano.slice(0, 3).map(breve).join(', ')}${ascoltano.length > 3 ? '…' : ''}`;
    const tasto = el('button', { type: 'button', id: 'sr-riquadro-tasto', class: `sr-riquadro-tasto sr-${tipo}${mio ? ' sr-premuto' : ''}`, disabled: !pronto && !mio, dataset: { canale } },
        el('span', { class: 'sr-microfono' }, icona('microphone')),
        el('span', { class: 'sr-riquadro-testo' },
            el('strong', { testo: mio ? 'Stai parlando' : `Tieni premuto qui per parlare solo ${tipo === 'squadra' ? 'ad' : 'con'} ${nome}` }),
            el('span', { testo: sotto })));
    tieniPremuto(tasto, canale, { ritardo: RITARDO_RIQUADRO_MS });
    box.replaceChildren(testa, tasto);
}

function rigaStorico(m) {
    const azioni = [el('button', { type: 'button', class: 'sr-icona', title: 'Riascolta', 'aria-label': 'Riascolta', disabled: m.stato === 'in_arrivo', onclick: () => riascolta(m) }, icona('play'))];
    if (!m.da_sala && !m.ricevuto_da && m.autore?.id !== stato.utente?.id) {
        azioni.push(el('button', { type: 'button', class: 'sr-bottone sr-piccolo', title: 'Conferma a chi ha parlato che la sala ha ricevuto', onclick: () => confermaRicevuto(m.id) }, icona('check'), ' Ricevuto'));
    }
    const segni = [];
    if (m.priorita === 'emergenza') segni.push(el('span', { class: 'sr-segno sr-sos', testo: 'SOS' }));
    if (m.ricevuto_da) segni.push(el('span', { class: 'sr-segno', testo: `ricevuto da ${m.ricevuto_da}` }));
    else if (!m.da_sala && !m.riprodotto_in_sala) segni.push(el('span', { class: 'sr-segno sr-da-ascoltare', testo: 'da ascoltare' }));
    return el('li', { class: `${m.da_sala ? 'sr-da-sala' : ''}${motore.attuale?.id === m.id ? ' sr-suona' : ''}`.trim() },
        el('div', { class: 'sr-storico-testa' },
            el('span', { class: 'sr-ora', testo: ora(m.registrato_il) }),
            el('strong', { testo: m.autore?.nome || 'Sconosciuto' }),
            el('span', { class: 'sr-tenue', testo: m.da_sala ? 'sala' : m.autore?.squadra || '' }),
            el('span', { class: 'sr-tenue', testo: m.durata_ms ? secondi(m.durata_ms) : '' }),
            segni, el('span', { class: 'sr-azioni' }, azioni)),
        m.trascrizione ? el('p', { class: 'sr-trascrizione', title: 'Trascrizione automatica: può contenere errori', testo: m.trascrizione }) : null);
}

function disegnaStorico() {
    const canale = scelto?.canale || 'generale';
    $('sr-storico-titolo').textContent = canale === 'generale' ? 'Storico del Generale' : `Storico di ${nomeScelto(canale)}`;
    const detto = (m) => new Date(m.registrato_il).getTime() || Infinity;
    const messaggi = [...stato.messaggi.values()].filter(m => m.canale === canale && m.stato !== 'in_diretta')
        .sort((a, b) => detto(b) - detto(a) || b.id - a.id).slice(0, STORICO_MOSTRATO);
    const firma = `${canale}|${stato.versione}|${motore.attuale?.id || ''}`;
    const lista = $('sr-storico');
    if (lista.dataset.firma === firma) return;
    lista.dataset.firma = firma;
    lista.replaceChildren(...(messaggi.length ? messaggi.map(rigaStorico) : [el('li', { class: 'sr-vuoto', testo: 'Nessun messaggio su questo canale.' })]));
}

function disegnaGenerale() {
    const b = $('sr-generale');
    const mio = stato.tx?.canale === 'generale';
    b.classList.toggle('sr-premuto', mio);
    b.disabled = !stato.collegato || !stato.canali.get('generale')?.parla;
    const testo = mio
        ? [icona('microphone'), el('strong', { testo: stato.tx.concesso ? ' STAI PARLANDO SUL GENERALE' : ' ASPETTO LA PAROLA…' }), el('span', { testo: ` · ${Math.floor((Date.now() - stato.tx.dal) / 1000)} s` })]
        : [icona('microphone'), el('strong', { testo: ' PARLA SUL GENERALE' }), el('span', { testo: ' · Ti sentono tutti' })];
    b.replaceChildren(...testo);
}

function disegnaRubrica() {
    const cercato = $('sr-rubrica-cerca').value.trim().toLowerCase();
    const trovati = dati.rubrica.filter(p => !cercato || [p.nome, p.squadra, p.ruolo].some(t => t?.toLowerCase().includes(cercato)));
    const accesi = trovati.filter(p => p.collegato);
    const spenti = trovati.filter(p => !p.collegato);
    const riga = (p) => el('li', {}, el('button', { type: 'button', class: 'sr-riga sr-persona', disabled: !p.diretto, dataset: { persona: String(p.id) },
        title: p.diretto ? `Parla solo con ${p.nome}` : 'Non è in una squadra: niente canale diretto',
        onclick: () => { $('sr-rubrica').hidden = true; scegli(`diretto:${p.id}`, p); } },
        el('span', { class: 'sr-sigla', testo: sigla(p.nome) }),
        el('span', { class: 'sr-riga-testo' }, el('strong', { testo: p.nome }),
            el('span', { class: 'sr-tenue', testo: [p.ruolo, p.squadra, p.collegato].filter(Boolean).join(' · ') })),
        el('span', { class: `sr-pallino${p.collegato ? ' acceso' : ''}` })));
    $('sr-rubrica-elenco').replaceChildren(
        ...(accesi.length ? accesi.map(riga) : [el('li', { class: 'sr-vuoto', testo: cercato ? 'Nessuno in ascolto con questo nome.' : 'Nessuno in ascolto.' })]),
        spenti.length ? el('li', {}, el('details', { class: 'sr-spenti' }, el('summary', { testo: `Non collegati (${spenti.length})` }), el('ul', { class: 'sr-elenco' }, spenti.map(riga)))) : '');
}

function disegnaVista() {
    $('sr-pagina').hidden = false;
    $('sr-vuota').hidden = true;
    const e = stato.emergenza;
    $('sr-emergenza').textContent = e ? `${e.codice || ''}${e.simulazione ? ' · SIMULAZIONE' : ''}` : '';
    $('sr-emergenza').classList.toggle('sr-simulazione', !!e?.simulazione);
    const c = $('sr-collegamento');
    c.className = `sr-collegamento${stato.collegato ? ' acceso' : ''}`;
    c.textContent = stato.collegato ? 'Collegata' : 'Non collegata: usa la radio';
    $('sr-in-ascolto').textContent = String(dati.rubrica.filter(p => p.collegato).length);
    $('sr-avviso-btn').hidden = !stato.canali.get('avvisi')?.parla;

    const firma = JSON.stringify(stato.presenze);
    if (firma !== firmaPresenze) {
        firmaPresenze = firma;
        caricaSala();
    }
    // Un diretto chiuso da un'altra postazione sparisce dai canali: dopo qualche secondo si lascia la scelta.
    if (scelto && !scelto.apertura && !stato.canali.has(scelto.canale) && Date.now() - scelto.dal > 5000) scelto = null;
    if (motore.uscita && motore.uscita.gain.value !== Number(impostazioni.volume)) motore.impostaVolume(Number(impostazioni.volume));

    disegnaTiParla();
    disegnaSosPresi();
    $('sr-squadre').replaceChildren(rigaGenerale(), ...(dati.squadre.length ? dati.squadre.map(rigaSquadra) : [el('li', { class: 'sr-vuoto', testo: 'Nessuna squadra composta.' })]));
    const giaIn = new Set([...dati.coordinatori, ...dati.capisquadra, ...dati.recenti].map(p => p.id));
    const fuori = scelto && tipoDi(scelto.canale) === 'diretto' ? personaDi(scelto.canale) : null;
    $('sr-persone').replaceChildren(...[
        gruppoPersone('Coordinatori', dati.coordinatori),
        gruppoPersone('Capisquadra', dati.capisquadra),
        gruppoPersone('Recenti', [...(fuori && !giaIn.has(fuori.id) ? [fuori] : []), ...dati.recenti])
    ].filter(Boolean));
    if (!$('sr-persone').children.length) $('sr-persone').append(el('p', { class: 'sr-vuoto', testo: 'Nessun coordinatore o caposquadra in squadra. Le altre persone sono nella rubrica.' }));
    disegnaRiquadro();
    disegnaStorico();
    disegnaGenerale();
    if (!$('sr-rubrica').hidden) disegnaRubrica();
    const avviso = $('sr-avviso-tasto');
    if (!avviso.firstChild) {
        const b = el('button', { type: 'button', id: 'sr-avviso-tasto-parla', class: 'sr-riquadro-tasto sr-avviso' },
            el('span', { class: 'sr-microfono' }, icona('bullhorn')),
            el('span', { class: 'sr-riquadro-testo' }, el('strong', { testo: 'Tieni premuto per l\'avviso a tutti' })));
        tieniPremuto(b, 'avvisi', { ritardo: RITARDO_RIQUADRO_MS, priorita: 'alta' });
        avviso.append(b);
    }
    avviso.firstChild.classList.toggle('sr-premuto', stato.tx?.canale === 'avvisi');
}

function mostraVuota(testo) {
    $('sr-pagina').hidden = true;
    $('sr-rubrica').hidden = true;
    const v = $('sr-vuota');
    v.hidden = false;
    v.replaceChildren(icona('tower-broadcast'), el('p', { testo }));
}

function prepara() {
    caricaSala();
    caricaStorico('generale');
    clearInterval(prepara.giro);
    prepara.giro = setInterval(caricaSala, AGGIORNA_SALA_MS);
    return $('sr-pagina');
}

usaVista({
    fasce: $('sr-fasce'),
    feedback: avviso,
    prepara,
    disegna: disegnaVista,
    smonta() {
        clearInterval(prepara.giro);
        scelto = null;
    },
    verificata(d) {
        if (d?.attiva && (d.ruolo?.sala || d.ruolo?.coordinatore)) return;
        if (!d) mostraVuota('Non riesco a sapere se la voce è attiva: riprovo da solo.');
        else if (d.modulo_spento) mostraVuota('Orion Voice è spenta. La accende un amministratore dalle impostazioni.');
        else if (!d.emergenza) mostraVuota('Nessuna emergenza aperta: la sala radio si accende da sola quando se ne apre una.');
        else mostraVuota('La sala radio è per chi fa la sala: serve il ruolo Operatore radio, Coordinatore o la squadra COC.');
    }
});

function preparaComandi() {
    applicaSuono();
    tieniPremuto($('sr-generale'), 'generale');
    $('sr-generale').replaceChildren(icona('microphone'), el('strong', { testo: ' PARLA SUL GENERALE' }), el('span', { testo: ' · Ti sentono tutti' }));
    $('sr-rubrica-btn').addEventListener('click', () => {
        const r = $('sr-rubrica');
        r.hidden = !r.hidden;
        if (!r.hidden) {
            caricaSala();
            disegnaRubrica();
            $('sr-rubrica-cerca').focus();
        }
    });
    $('sr-rubrica-chiudi').addEventListener('click', () => { $('sr-rubrica').hidden = true; });
    $('sr-rubrica-cerca').addEventListener('input', disegnaRubrica);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('sr-rubrica').hidden = true; });
    $('sr-avviso-btn').addEventListener('click', () => $('sr-avviso').showModal());
    $('sr-schermo-btn').addEventListener('click', () => {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else document.documentElement.requestFullscreen?.().catch(() => {});
    });

    const dialogo = $('sr-impostazioni');
    $('sr-impostazioni-btn').addEventListener('click', () => {
        dialogo.querySelectorAll('input[name="sr-coda"]').forEach(r => { r.checked = r.value === impostazioni.coda; });
        dialogo.querySelectorAll('input[name="sr-tema"]').forEach(r => { r.checked = r.value === impostazioni.tema; });
        $('sr-lato').value = String(impostazioni.lato);
        $('sr-livello').value = String(impostazioni.livello);
        $('sr-volume').value = String(impostazioni.volume);
        dialogo.showModal();
    });
    dialogo.addEventListener('change', (e) => {
        const t = e.target;
        if (t.name === 'sr-coda') impostazioni.coda = t.value;
        if (t.name === 'sr-tema') {
            impostazioni.tema = t.value;
            document.documentElement.dataset.theme = t.value;
        }
        if (t.id === 'sr-lato') impostazioni.lato = Number(t.value);
        salva();
        applicaSuono();
    });
    dialogo.addEventListener('input', (e) => {
        if (e.target.id === 'sr-livello') impostazioni.livello = Number(e.target.value);
        if (e.target.id === 'sr-volume') impostazioni.volume = Number(e.target.value);
        salva();
        applicaSuono();
    });
    document.addEventListener('fullscreenchange', () => {
        $('sr-schermo-btn').replaceChildren(icona(document.fullscreenElement ? 'compress' : 'expand'));
    });
}

preparaComandi();
