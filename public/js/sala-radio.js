// La pagina Sala radio: chi mi sta parlando, chi mi sentirà se premo. Il collegamento e l'audio
// sono quelli di voce-co.js; qui c'è solo la vista. Il disegno è spiegato nel piano L8.2.

import {
    apriCanaleDiretto, barraAscolto, chiudiDiretto, iconaAscolto, titoloAscolto, mostraTrascrizioni, mostraStatistiche, rigaTempi, chiediTempi, testoDi, confermaRicevuto, disegna, el, icona, iniziaTrasmissione, motore,
    nomeCanale, ora, riascolta, ricordaMessaggio, rilascia, sala, secondi, stato, usaVista
} from '/js/voce-co.js';
import { sosAperti, sosDaPrendere } from '/js/sos.js';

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

let dati = { squadre: [], coordinatori: [], capisquadra: [], recenti: [], rubrica: [], permanenti: [] };
let scelto = null;
let emergenzaVista;
let firmaPresenze = '';
let caricamento = null;
let ultimaVoce = null;

const $ = (id) => document.getElementById(id);
const tipoDi = (canale) => canale === 'generale' ? 'generale' : canale === 'avvisi' ? 'avviso' : canale?.startsWith('squadra:') ? 'squadra'
    : canale?.startsWith('permanente:') ? 'permanente' : 'diretto';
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
const permanenteDi = (canale) => (dati.permanenti || []).find(c => c.canale === canale);
const nomeScelto = (canale) => squadraDi(canale)?.nome_radio || permanenteDi(canale)?.nome || personaDi(canale)?.nome || nomeCanale(canale);
// Prima che il collegamento dica com'è, vale quello che ha detto l'elenco della sala.
const inEmergenza = () => !!stato.emergenza || (!stato.collegato && dati.emergenza === true);
const quando = (iso) => new Date(iso).toLocaleString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const NOMI_STATO = { in_ascolto: 'in ascolto', non_disturbare: 'non disturbare', assente: 'assente' };
const NON_RAGGIUNGIBILE = {
    senza_app: 'senza ORION Mobile',
    scollegata: 'app non collegata da più di 2 minuti',
    assente: 'radio spenta (Assente)',
    non_disturbare: 'radio in Non disturbare',
    telefono_muto: 'telefono in Non disturbare o silenzioso'
};

function nonRaggiungibili(s) {
    const lontani = s.membri.filter(m => m.non_raggiungibile);
    if (!lontani.length) return null;
    return el('span', {
        class: 'sr-non-raggiungibili',
        title: 'Non raggiungibili: ' + lontani.map(m => `${m.nome} (${NON_RAGGIUNGIBILE[m.non_raggiungibile] || m.non_raggiungibile})`).join(', ')
    }, icona('triangle-exclamation'), ` ${lontani.length}`);
}
function radioDella(s) {
    const sue = (dati.dispositivi || []).filter(d => d.squadra_id === s.id);
    if (!sue.length) return null;
    return el('span', { class: 'sr-telefoni', title: `Dispositivi radio: ${sue.map(d => `${d.nome} (${d.collegato ? 'acceso' : 'spento'})`).join(', ')}` },
        icona('walkie-talkie'), ` ${sue.filter(d => d.collegato).length}/${sue.length}`);
}
const onda = () => el('span', { class: 'sr-onda', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'), el('i'));

function canaleDiCasa() {
    const permanenti = [...stato.canali.values()].filter(c => c.tipo === 'permanente');
    return (permanenti.find(c => c.primo_piano) || permanenti[0])?.id || null;
}
// Senza scelta si guarda il Generale in emergenza, il canale di casa fuori.
const canaleMostrato = () => scelto?.canale || (inEmergenza() ? 'generale' : canaleDiCasa());
// Il tasto grande, la barra e il pedale: il Generale in emergenza, fuori il canale permanente che si sta guardando.
const canaleDelTasto = () => (inEmergenza() ? 'generale' : canaleMostrato());
sala.canaleTasto = canaleDelTasto;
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
    motore.trattieni = (voce) => voce.meta.priorita !== 'emergenza' && !voce.riascolto && (sosDaPrendere().length > 0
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
        chiediTempi(messaggi.map(m => m.id));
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
    const canale = canaleMostrato();
    if (canale) caricaStorico(canale);
    disegna();
}

// Il rilascio si ascolta sul documento: mentre si tiene premuto la pagina si ridisegna.
function tieniPremuto(bottone, canale, { ritardo = 0, priorita } = {}) {
    bottone.addEventListener('contextmenu', (e) => e.preventDefault());
    bottone.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || bottone.disabled) return;
        e.preventDefault();
        let partita = false;
        const via = () => { partita = true; iniziaTrasmissione(typeof canale === 'function' ? canale() : canale, { priorita }); };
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

function disegnaTiParla() {
    const box = $('sr-ti-parla');
    const tx = stato.tx;
    const voce = motore.attuale;
    const poi = motore.coda[0]?.meta;
    const dopo = poi ? el('span', { class: 'sr-poi', testo: `Poi: ${poi.autore?.nome || ''}${poi.nome_radio ? ` (${poi.nome_radio})` : ''}${motore.coda.length > 1 ? ` e altri ${motore.coda.length - 1}` : ''}` }) : null;
    if (tx) {
        const trascorso = Math.floor((Date.now() - tx.dal) / 1000);
        box.className = 'sr-ti-parla sr-tu';
        const dove = tx.canale === 'generale' ? 'SUL GENERALE' : tipoDi(tx.canale) === 'permanente' ? nomeScelto(tx.canale).toUpperCase() : `SOLO ${nomeScelto(tx.canale).toUpperCase()}`;
        box.replaceChildren(...[pillola(tx.canale, dove),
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
            el('button', { type: 'button', class: 'sr-icona', title: 'Pausa', 'aria-label': 'Pausa', onclick: () => motore.pausa() }, icona('pause')),
            el('button', { type: 'button', class: 'sr-icona', title: 'Stop', 'aria-label': 'Stop', onclick: () => motore.stop() }, icona('stop')),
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
    const conSos = sosAperti().some(x => x.squadra_id === s.id);
    const accesi = s.membri.filter(m => m.collegato).length;
    return el('li', {},
        el('div', { class: `sr-riga sr-squadra sr-senza-canale${conSos ? ' sr-con-sos' : ''}`, title: 'Le squadre parlano tutte sul Generale' },
            el('span', { class: 'sr-lettera', testo: lettera(s.nome_radio) }),
            el('span', { class: 'sr-riga-testo' },
                el('strong', { testo: s.nome_radio }),
                el('span', { class: 'sr-tenue', testo: [maiuscola(s.stato), s.dove].filter(Boolean).join(' · ') })),
            nonRaggiungibili(s),
            radioDella(s),
            el('span', { class: 'sr-telefoni', title: 'Telefoni con la voce accesa / membri della squadra' }, icona('mobile-screen'), ` ${accesi}/${s.membri.length}`)));
}

function rigaSquadra(s) {
    if (!s.canale) return rigaSquadraSenzaCanale(s);
    const conSos = sosAperti().some(x => x.squadra_id === s.id);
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
            nonRaggiungibili(s),
            radioDella(s),
            p?.membri != null ? el('span', { class: 'sr-telefoni', title: 'Telefoni con la voce accesa / membri della squadra' }, icona('mobile-screen'), ` ${p.in_ascolto}/${p.membri}`) : null));
}

function rigaPermanente(c) {
    const parla = parlaOra(c.canale);
    const n = daSentire(c.canale);
    const accesi = c.membri.filter(m => m.collegato).length;
    const sotto = parla ? `Parla ${parla.nome}` : c.scade_il ? `Scade ${quando(c.scade_il)}` : `${c.membri.length} ${c.membri.length === 1 ? 'membro' : 'membri'}`;
    return el('li', {},
        el('button', { type: 'button', class: `sr-riga sr-permanente${canaleMostrato() === c.canale && (scelto || !inEmergenza()) ? ' sr-scelta' : ''}${parla ? ' sr-in-onda' : ''}`,
            dataset: { canale: c.canale }, onclick: () => scegli(c.canale) },
            el('span', { class: 'sr-lettera sr-lettera-permanente', testo: lettera(c.nome) }),
            el('span', { class: 'sr-riga-testo' }, el('strong', { testo: c.nome }), el('span', { class: 'sr-tenue', testo: sotto })),
            parla ? onda() : null,
            n ? el('span', { class: 'sr-da-sentire', title: 'Messaggi che nessuna postazione ha ascoltato', testo: String(n) }) : null,
            el('span', { class: 'sr-telefoni', title: 'Collegati / membri del canale' }, icona('mobile-screen'), ` ${accesi}/${c.membri.length}`)));
}

function rigaMembro(m, canale) {
    const parla = stato.parola[canale]?.nome === m.nome;
    const dove = m.collegato === 'web' ? 'web' : m.collegato === 'app' ? `app · ${NOMI_STATO[m.stato] || m.stato}` : 'non collegato';
    return el('li', {},
        el('div', { class: `sr-riga sr-persona sr-senza-canale${parla ? ' sr-in-onda' : ''}` },
            el('span', { class: 'sr-sigla', testo: sigla(m.nome) }),
            el('span', { class: 'sr-riga-testo' },
                el('strong', { testo: m.nome }),
                el('span', { class: 'sr-tenue', testo: [m.responsabile ? 'responsabile' : null, m.dispositivo ? 'dispositivo radio' : null, dove, m.in_pausa ? 'in squadra: in pausa' : null].filter(Boolean).join(' · ') })),
            parla ? onda() : null,
            el('span', { class: `sr-pallino${m.collegato ? ' acceso' : ''}` })));
}

function membriDelCanale(c) {
    if (!c) return [el('p', { class: 'sr-vuoto', testo: 'Nessun canale scelto.' })];
    const altri = c.membri.filter(m => m.id !== stato.utente?.id);
    const gruppo = (titolo, elenco) => (elenco.length ? el('div', { class: 'sr-gruppo' }, el('h3', { testo: titolo }), el('ul', { class: 'sr-elenco' }, elenco.map(m => rigaMembro(m, c.canale)))) : null);
    const collegati = altri.filter(m => m.collegato);
    const spenti = altri.filter(m => !m.collegato);
    const gruppi = [gruppo('Collegati', collegati), gruppo(`Non collegati (${spenti.length})`, spenti)].filter(Boolean);
    return gruppi.length ? gruppi : [el('p', { class: 'sr-vuoto', testo: 'Nel canale ci sei solo tu.' })];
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
                el('span', { class: 'sr-tenue', testo: [p.squadra, p.collegato === 'app' ? 'app' : p.collegato === 'web' ? 'web' : 'non collegato'].filter(Boolean).join(' · ') }),
                p.non_raggiungibile ? el('span', { class: 'sr-non-raggiungibile', testo: `Non raggiungibile: ${NON_RAGGIUNGIBILE[p.non_raggiungibile] || p.non_raggiungibile}` }) : null),
            parla ? el('span', { class: 'sr-onda', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'), el('i')) : null,
            el('span', { class: `sr-pallino${p.collegato ? ' acceso' : ''}`, title: p.collegato ? 'Ha la voce accesa' : 'Non ha la voce accesa' })));
}

function gruppoDispositivi() {
    const elenco = dati.dispositivi || [];
    if (!elenco.length) return null;
    return el('div', { class: 'sr-gruppo' }, el('h3', { testo: 'Dispositivi radio' }), el('ul', { class: 'sr-elenco' }, elenco.map(d => el('li', {},
        el('div', { class: 'sr-riga sr-persona sr-senza-canale', dataset: { dispositivo: String(d.id) } },
            el('span', { class: 'sr-sigla' }, icona('walkie-talkie')),
            el('span', { class: 'sr-riga-testo' },
                el('strong', { testo: d.nome }),
                el('span', { class: 'sr-tenue', testo: [d.squadra || 'senza squadra', d.collegato ? 'acceso' : 'spento'].join(' · ') })),
            el('span', { class: `sr-pallino${d.collegato ? ' acceso' : ''}` }))))));
}

function gruppoPersone(titolo, elenco) {
    if (!elenco.length) return null;
    return el('div', { class: 'sr-gruppo' }, el('h3', { testo: titolo }), el('ul', { class: 'sr-elenco' }, elenco.map(rigaPersona)));
}

// Su un permanente sente in diretta chi è collegato e in ascolto (una postazione web sente sempre), tranne chi è in squadra durante l'emergenza.
function chiAscolta(canale) {
    const c = permanenteDi(canale);
    if (c) return c.membri.filter(m => m.collegato && m.id !== stato.utente?.id && !m.in_pausa && (m.collegato === 'web' || m.stato === 'in_ascolto')).map(m => m.nome);
    const s = squadraDi(canale);
    if (s) return s.membri.filter(m => m.collegato).map(m => m.nome);
    const p = personaDi(canale);
    return p?.collegato ? [p.nome] : [];
}

function infoPermanente(c) {
    if (!c) return el('div', { class: 'sr-riquadro-vuoto', testo: 'Scegli un canale a sinistra.' });
    const scade = c.scade_il ? `, fino a ${quando(c.scade_il)}` : '';
    return el('div', { class: 'sr-info-canale' },
        el('div', { class: 'sr-riquadro-testa' },
            el('strong', { testo: `${c.nome} · ${c.membri.length} ${c.membri.length === 1 ? 'membro' : 'membri'}` }),
            c.responsabile || dati.gestisce_canali ? el('a', { class: 'sr-bottone sr-piccolo', href: '/canali-radio.html', target: '_blank', rel: 'noopener' }, icona('gear'), ' Gestisci') : null),
        el('p', { testo: `Messaggi tenuti ${c.conservazione_giorni} giorni${scade}. Chi non è collegato o è Assente li trova da ascoltare quando torna.` }));
}

function disegnaRiquadro() {
    const box = $('sr-riquadro');
    if (!inEmergenza()) {
        box.replaceChildren(infoPermanente(permanenteDi(canaleMostrato())));
        return;
    }
    if (!scelto) {
        box.replaceChildren(el('div', { class: 'sr-riquadro-vuoto', testo: dati.canali_squadra === false
            ? 'Sei sul Generale: ti sentono tutti con il tasto grande in basso. Le squadre sono tutte qui; per parlare solo a una persona o su un tuo canale permanente, sceglilo.'
            : 'Sei sul Generale: ti sentono tutti con il tasto grande in basso. Per parlare solo a una squadra, a una persona o su un tuo canale permanente, sceglilo.' }));
        return;
    }
    const { canale } = scelto;
    const nome = nomeScelto(canale);
    const tipo = tipoDi(canale);
    const pronto = stato.canali.get(canale)?.parla && stato.collegato;
    const ascoltano = chiAscolta(canale);
    const mio = stato.tx?.canale === canale;
    const permanente = tipo === 'permanente';
    const testa = el('div', { class: 'sr-riquadro-testa' },
        el('strong', { testo: permanente ? `PARLI SU ${nome.toUpperCase()}` : `PARLI SOLO ${tipo === 'squadra' ? 'AD' : 'CON'} ${nome.toUpperCase()}` }),
        tipo === 'diretto' ? el('button', { type: 'button', class: 'sr-bottone sr-piccolo', title: 'Chiude il canale diretto: dal suo telefono sparisce',
            onclick: () => { chiudiDiretto(canale); lasciaScelta(); setTimeout(caricaSala, 800); } }, 'Chiudi il diretto') : null,
        el('button', { type: 'button', class: 'sr-bottone sr-piccolo', id: 'sr-riquadro-chiudi', onclick: lasciaScelta }, icona('xmark'), ' Chiudi'));
    let sotto;
    if (mio) sotto = stato.tx.concesso ? (permanente ? `Stai parlando su ${nome}` : `Stai parlando · ti sente solo ${nome}`) : 'Aspetto la parola…';
    else if (scelto.apertura || !stato.canali.has(canale)) sotto = 'Apro il canale…';
    else if (!ascoltano.length) sotto = tipo === 'squadra' || permanente ? 'Nessuno ha la voce accesa: il messaggio resta da ascoltare' : `${nome} non ha la voce accesa: il messaggio resta da ascoltare`;
    else if (tipo === 'diretto') sotto = `Ti sente solo ${nome}`;
    else sotto = `Ti sentono in ${ascoltano.length}: ${ascoltano.slice(0, 3).map(breve).join(', ')}${ascoltano.length > 3 ? '…' : ''}`;
    const tasto = el('button', { type: 'button', id: 'sr-riquadro-tasto', class: `sr-riquadro-tasto sr-${tipo}${mio ? ' sr-premuto' : ''}`, disabled: !pronto && !mio, dataset: { canale } },
        el('span', { class: 'sr-microfono' }, icona('microphone')),
        el('span', { class: 'sr-riquadro-testo' },
            el('strong', { testo: mio ? 'Stai parlando' : permanente ? `Tieni premuto qui per parlare su ${nome}` : `Tieni premuto qui per parlare solo ${tipo === 'squadra' ? 'ad' : 'con'} ${nome}` }),
            el('span', { testo: sotto })));
    tieniPremuto(tasto, canale, { ritardo: RITARDO_RIQUADRO_MS });
    box.replaceChildren(...[testa, tasto, permanente
        ? el('p', { class: 'sr-nota', testo: 'Con l\'emergenza aperta chi è in squadra non sente i canali permanenti: i messaggi aspettano dietro al traffico dell\'emergenza.' }) : null].filter(Boolean));
}

function rigaStorico(m) {
    const azioni = [el('button', { type: 'button', class: 'sr-icona', title: titoloAscolto(m), 'aria-label': titoloAscolto(m), disabled: m.stato === 'in_arrivo', onclick: () => riascolta(m) }, iconaAscolto(m))];
    if (motore.attuale?.id === m.id || motore.inPausa?.id === m.id) azioni.push(el('button', { type: 'button', class: 'sr-icona', title: 'Stop', 'aria-label': 'Stop', onclick: () => motore.stop() }, icona('stop')));
    if (!m.da_sala && !m.ricevuto_da && m.autore?.id !== stato.utente?.id && tipoDi(m.canale) !== 'permanente') {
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
        testoDi(m) ? el('p', { class: 'sr-trascrizione', title: 'Trascrizione automatica: può contenere errori', testo: testoDi(m) }) : null,
        barraAscolto(m),
        rigaTempi(m));
}

function disegnaStorico() {
    const canale = canaleMostrato();
    $('sr-storico-titolo').textContent = !canale ? 'Storico' : canale === 'generale' ? 'Storico del Generale' : `Storico di ${nomeScelto(canale)}`;
    const detto = (m) => new Date(m.registrato_il).getTime() || Infinity;
    const messaggi = [...stato.messaggi.values()].filter(m => m.canale === canale && m.stato !== 'in_diretta')
        .sort((a, b) => detto(b) - detto(a) || b.id - a.id).slice(0, STORICO_MOSTRATO);
    const firma = `${canale}|${stato.versione}|${motore.attuale?.id || ''}|${motore.inPausa?.id || ''}`;
    const lista = $('sr-storico');
    if (lista.dataset.firma === firma) return;
    lista.dataset.firma = firma;
    lista.replaceChildren(...(messaggi.length ? messaggi.map(rigaStorico) : [el('li', { class: 'sr-vuoto', testo: 'Nessun messaggio su questo canale.' })]));
}

function disegnaTastoPermanente(b) {
    const canale = canaleDelTasto();
    const mio = !!canale && stato.tx?.canale === canale;
    b.classList.add('sr-tasto-permanente');
    b.classList.toggle('sr-premuto', mio);
    b.disabled = !stato.collegato || !stato.canali.get(canale)?.parla;
    if (!canale) return b.replaceChildren(icona('microphone'), el('strong', { testo: ' NESSUN CANALE' }));
    const nome = nomeScelto(canale).toUpperCase();
    const ascoltano = chiAscolta(canale).length;
    b.replaceChildren(...(mio
        ? [icona('microphone'), el('strong', { testo: stato.tx.concesso ? ` STAI PARLANDO SU ${nome}` : ' ASPETTO LA PAROLA…' }), el('span', { testo: ` · ${Math.floor((Date.now() - stato.tx.dal) / 1000)} s` })]
        : [icona('microphone'), el('strong', { testo: ` PARLA SU ${nome}` }),
            el('span', { testo: ascoltano ? ` · Ti sentono in ${ascoltano}` : ' · Nessuno in ascolto: resta da ascoltare' })]));
}

function disegnaGenerale() {
    const b = $('sr-generale');
    if (!inEmergenza()) return disegnaTastoPermanente(b);
    b.classList.remove('sr-tasto-permanente');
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
    // Aprendo o chiudendo un'emergenza cambia tutta la sala: elenchi, canale mostrato e tasto grande.
    if ((e?.id ?? null) !== emergenzaVista) {
        const primaVolta = emergenzaVista === undefined;
        emergenzaVista = e?.id ?? null;
        if (!primaVolta) {
            scelto = null;
            caricaSala();
        }
        const canale = canaleMostrato();
        if (canale) caricaStorico(canale);
    }
    $('sr-emergenza').textContent = e ? `${e.codice || ''}${e.simulazione ? ' · SIMULAZIONE' : ''}` : 'Nessuna emergenza aperta · canali permanenti';
    $('sr-emergenza').classList.toggle('sr-simulazione', !!e?.simulazione);
    const c = $('sr-collegamento');
    c.className = `sr-collegamento${stato.collegato ? ' acceso' : ''}`;
    c.textContent = stato.collegato ? 'Collegata' : 'Non collegata: usa la radio';
    $('sr-in-ascolto').textContent = String(dati.rubrica.filter(p => p.collegato).length);
    $('sr-avviso-btn').hidden = !stato.canali.get('avvisi')?.parla;
    $('sr-rubrica-btn').hidden = !e;

    const firma = JSON.stringify(stato.presenze);
    if (firma !== firmaPresenze) {
        firmaPresenze = firma;
        caricaSala();
    }
    // Un diretto chiuso da un'altra postazione sparisce dai canali: dopo qualche secondo si lascia la scelta.
    if (scelto && !scelto.apertura && !stato.canali.has(scelto.canale) && Date.now() - scelto.dal > 5000) scelto = null;
    if (motore.uscita && motore.uscita.gain.value !== Number(impostazioni.volume)) motore.impostaVolume(Number(impostazioni.volume));

    disegnaTiParla();
    const permanenti = dati.permanenti || [];
    if (!inEmergenza()) {
        $('sr-titolo-squadre').textContent = 'I miei canali permanenti';
        $('sr-squadre').replaceChildren(...(permanenti.length ? permanenti.map(rigaPermanente) : [el('li', { class: 'sr-vuoto', testo: 'Non fai parte di nessun canale permanente.' })]),
            el('li', { class: 'sr-nota sr-nota-permanenti', testo: 'Qui ci sono solo i canali di cui fai parte: gli altri si gestiscono da Canali radio, ma non si sentono.' }));
        const c = permanenteDi(canaleMostrato());
        $('sr-titolo-persone').textContent = c ? `Membri di ${c.nome}` : 'Membri';
        $('sr-persone').replaceChildren(...membriDelCanale(c));
    } else {
        $('sr-titolo-squadre').textContent = 'Canali';
        $('sr-titolo-persone').textContent = 'Persone';
        $('sr-squadre').replaceChildren(rigaGenerale(), ...(dati.squadre.length ? dati.squadre.map(rigaSquadra) : [el('li', { class: 'sr-vuoto', testo: 'Nessuna squadra composta.' })]),
            ...(permanenti.length ? [el('li', { class: 'sr-gruppo sr-gruppo-permanenti' },
                el('h3', {}, icona('house'), ' I miei canali permanenti'),
                el('p', { class: 'sr-nota sr-nota-permanenti', testo: 'Aspettano dietro al traffico dell\'emergenza. Chi è in squadra non li sente finché l\'emergenza è aperta.' }),
                el('ul', { class: 'sr-elenco' }, permanenti.map(rigaPermanente)))] : []));
        const giaIn = new Set([...dati.coordinatori, ...dati.capisquadra, ...dati.recenti].map(p => p.id));
        const fuori = scelto && tipoDi(scelto.canale) === 'diretto' ? personaDi(scelto.canale) : null;
        $('sr-persone').replaceChildren(...[
            gruppoPersone('Coordinatori', dati.coordinatori),
            gruppoPersone('Capisquadra', dati.capisquadra),
            gruppoPersone('Recenti', [...(fuori && !giaIn.has(fuori.id) ? [fuori] : []), ...dati.recenti]),
            gruppoDispositivi()
        ].filter(Boolean));
        if (!$('sr-persone').children.length) $('sr-persone').append(el('p', { class: 'sr-vuoto', testo: 'Nessun coordinatore o caposquadra in squadra. Le altre persone sono nella rubrica.' }));
    }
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
    emergenzaVista = undefined;
    caricaSala();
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
        else if (!(d.ruolo?.sala || d.ruolo?.coordinatore)) mostraVuota('La sala radio è per chi fa la sala: serve il ruolo Operatore radio, Coordinatore o la squadra Sala operativa.');
        else if (!d.emergenza) mostraVuota('Nessuna emergenza aperta e nessun canale permanente di cui fai parte. La sala radio si accende da sola quando si apre un\'emergenza; per parlare anche fuori, entra in un canale da Canali radio e ricarica la pagina.');
        else mostraVuota('Nella radio di questa emergenza non hai canali.');
    }
});

function preparaComandi() {
    applicaSuono();
    tieniPremuto($('sr-generale'), canaleDelTasto);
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
        $('sr-trascrizioni').checked = stato.trascrizioni;
        $('sr-statistiche').checked = stato.statistiche;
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
        if (t.id === 'sr-trascrizioni') return mostraTrascrizioni(t.checked);
        if (t.id === 'sr-statistiche') return mostraStatistiche(t.checked);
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
