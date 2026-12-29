(() => {
    const $ = (id) => document.getElementById(id);
    let dati = null;
    let collegatiPrimaDelQr = null;

    function el(tag, attributi = {}, ...figli) {
        const e = document.createElement(tag);
        for (const [k, v] of Object.entries(attributi)) {
            if (v == null || v === false) continue;
            if (k === 'class') e.className = v;
            else if (k === 'testo') e.textContent = v;
            else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
            else e.setAttribute(k, v === true ? '' : v);
        }
        for (const f of figli.flat()) if (f != null && f !== false) e.append(f);
        return e;
    }
    const bottone = (testo, azione, classe = 'button-secondary') => el('button', { type: 'button', class: `button-style ${classe} btn-piccolo`, onclick: azione, testo });
    const quando = (d) => new Date(d).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

    async function prova(azione, riuscito) {
        let esito = null;
        try {
            esito = await azione();
            if (riuscito) notifica(riuscito, 'successo');
        } catch (e) {
            notifica(e.message, 'errore');
        }
        await carica();
        return esito;
    }
    const manda = (percorso, method, corpo) => fetchApi(`/api/dispositivi-radio${percorso}`, { method, body: JSON.stringify(corpo ?? {}) });

    // Il valore è "squadra:5" o "persona:12", vuoto se non è di nessuno.
    function sceltaAssegnazione(select, attuale = null) {
        const valore = attuale ? `${attuale.tipo}:${attuale.id}` : '';
        const gruppo = (titolo, voci) => (voci.length ? el('optgroup', { label: titolo }, voci) : null);
        const persona = (p) => el('option', { value: `persona:${p.id}`, testo: p.nome });
        select.replaceChildren(...[
            el('option', { value: '', testo: 'Nessuno' }),
            gruppo('Squadre', dati.squadre.map(s => el('option', { value: `squadra:${s.id}`, testo: [s.nome_radio, s.nome].filter(Boolean).join(' · ') }))),
            gruppo('Volontari', dati.persone.filter(p => !p.esterno).map(persona)),
            gruppo('Esterni', dati.persone.filter(p => p.esterno).map(persona))
        ].filter(Boolean));
        select.value = valore;
        return select;
    }
    function assegnazioneDa(valore) {
        const [tipo, id] = String(valore || '').split(':');
        return tipo ? { tipo, id: Number(id) } : { tipo: null };
    }

    const caselle = (scelti) => (dati.canali.length
        ? el('div', { class: 'dr-caselle', role: 'group', 'aria-label': 'Canali permanenti' }, el('span', { class: 'cr-nota', testo: 'Canali permanenti:' }), dati.canali.map(c =>
            el('label', {}, el('input', { type: 'checkbox', value: String(c.id), checked: scelti.includes(c.id) }), c.nome)))
        : el('p', { class: 'cr-nota', testo: 'Non ci sono canali permanenti: fuori dalle emergenze la radio non avrà canali.' }));
    const sceltiIn = (box) => [...box.querySelectorAll('input[type="checkbox"]:checked')].map(c => Number(c.value));

    function mostraQr({ id, nome, link, indirizzo, codice, scade_il }) {
        const prima = dati.dispositivi.find(d => d.id === id);
        collegatiPrimaDelQr = { id, collegato_il: prima?.collegato_il || null };
        $('dr-qr-titolo').textContent = `Collega ${nome}`;
        $('dr-qr-indirizzo').textContent = indirizzo;
        $('dr-qr-codice').textContent = codice;
        $('dr-qr-scade').textContent = `QR e codice valgono una volta sola, fino alle ${new Date(scade_il).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}.`;
        $('dr-qr-immagine').replaceChildren();
        new QRCode($('dr-qr-immagine'), { text: link, width: 240, height: 240, correctLevel: QRCode.CorrectLevel.M });
        $('dr-qr').showModal();
    }

    const doveParla = (d) => {
        if (!d.assegnazione) return 'Non è assegnato: durante un\'emergenza la radio non ha canali di squadra.';
        if (d.assegnazione.tipo === 'squadra') return `Durante un'emergenza usa il canale di ${d.assegnazione.nome}.`;
        return d.squadra ? `Segue ${d.assegnazione.nome}, ora in ${d.squadra}.` : `Segue la squadra di ${d.assegnazione.nome}, che adesso non è in nessuna squadra.`;
    };

    function schedaDispositivo(d) {
        const segno = d.radio_accesa ? ['ascolto', 'radio accesa'] : d.collegato ? ['', 'radio spenta'] : d.qr_in_attesa ? ['nondist', 'codice in attesa'] : ['finito', 'non collegato'];
        const azioni = dati.gestisce ? [
            bottone('Nuovo codice', async () => {
                if (d.collegato && !confirm(`Collegare un altro telefono come ${d.nome}? Quello di adesso smette quando il nuovo si collega.`)) return;
                const r = await prova(() => manda(`/${d.id}/codice`, 'POST'));
                if (r) mostraQr(r);
            }),
            d.collegato || d.qr_in_attesa ? bottone('Scollega', () => {
                if (confirm(`Scollegare ${d.nome}? La radio si spegne in pochi secondi e per riaverla serve un nuovo codice.`)) prova(() => manda(`/${d.id}/scollega`, 'POST'), `${d.nome} è scollegato.`);
            }) : null,
            bottone('Elimina', () => {
                if (confirm(`Eliminare ${d.nome}? I messaggi che ha già detto restano.`)) prova(() => manda(`/${d.id}`, 'DELETE'), `${d.nome} è eliminato.`);
            })
        ] : [];
        const scelta = sceltaAssegnazione(el('select', { 'aria-label': `A chi è assegnato ${d.nome}` }), d.assegnazione);
        scelta.addEventListener('change', () => prova(() => manda(`/${d.id}/assegnazione`, 'PUT', assegnazioneDa(scelta.value)), 'Assegnazione salvata.'));
        const notizie = [d.modello, d.collegato_il ? `collegato il ${quando(d.collegato_il)}` : null, d.ultimo_accesso ? `ultimo segnale ${quando(d.ultimo_accesso)}` : null,
            d.creato_da ? `creato da ${d.creato_da}` : null].filter(Boolean).join(' · ');
        const scheda = el('section', { class: 'cr-scheda', 'data-dispositivo': String(d.id) },
            el('div', { class: 'cr-testa' }, el('h2', { testo: d.nome }), el('span', { class: `cr-segno ${segno[0]}`, testo: segno[1] }), azioni),
            notizie ? el('p', { class: 'cr-nota', testo: notizie }) : null,
            el('h3', { testo: 'Assegnato a' }), el('div', { class: 'cr-azioni' }, scelta), el('p', { class: 'cr-nota', testo: doveParla(d) }));
        if (dati.gestisce) {
            const nome = el('input', { type: 'text', maxlength: '40', value: d.nome, 'aria-label': 'Nome del dispositivo' });
            const canali = caselle(d.canali);
            scheda.append(el('details', {}, el('summary', { testo: `Nome e canali permanenti (${d.canali.length})` }),
                el('div', { class: 'cr-campi' }, el('label', {}, 'Nome ', nome)), canali,
                bottone('Salva', () => prova(() => manda(`/${d.id}`, 'PUT', { nome: nome.value, canali: sceltiIn(canali) }), 'Dispositivo salvato.'), '')));
        }
        return scheda;
    }

    async function carica() {
        try {
            dati = await fetchApi('/api/dispositivi-radio');
        } catch (e) {
            notifica(e.message, 'errore');
            return;
        }
        $('dr-pagina').hidden = false;
        $('dr-nuovo').hidden = !dati.gestisce;
        $('dr-elenco').replaceChildren(...(dati.dispositivi.length ? dati.dispositivi.map(schedaDispositivo)
            : [el('section', { class: 'cr-scheda', testo: dati.gestisce ? 'Nessun dispositivo: creane uno qui sopra.' : 'Nessun dispositivo. Li crea un amministratore.' })]));
    }

    function preparaNuovo() {
        sceltaAssegnazione($('dr-assegna-nuovo'));
        $('dr-canali-nuovo').replaceChildren(caselle([]));
    }

    // La finestra si chiude da sola appena il telefono si collega.
    setInterval(async () => {
        if (!$('dr-qr').open || !collegatiPrimaDelQr) return;
        const aggiornati = await fetchApi('/api/dispositivi-radio').catch(() => null);
        const d = aggiornati?.dispositivi.find(x => x.id === collegatiPrimaDelQr?.id);
        if (!d?.collegato || d.collegato_il === collegatiPrimaDelQr.collegato_il) return;
        $('dr-qr').close();
        notifica(`${d.nome} è collegato.`, 'successo');
        carica();
    }, 3000);
    $('dr-qr').addEventListener('close', () => {
        collegatiPrimaDelQr = null;
        $('dr-qr-immagine').replaceChildren();
        $('dr-qr-codice').textContent = '';
    });
    $('dr-qr-chiudi').addEventListener('click', () => $('dr-qr').close());

    $('dr-form-nuovo').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const r = await prova(() => manda('', 'POST', { nome: f.get('nome'), canali: sceltiIn($('dr-canali-nuovo')), assegnazione: assegnazioneDa(f.get('assegnazione')) }));
        if (!r) return;
        e.target.reset();
        preparaNuovo();
        mostraQr(r);
    });

    carica().then(() => { if (dati?.gestisce) preparaNuovo(); });
})();
