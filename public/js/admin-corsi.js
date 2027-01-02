(function () {
    const $ = (id) => document.getElementById(id);
    if (!$('corsi-scelta')) return;

    const LONTANE_SUBITO = 4;
    const AVVISI = [['sempre', 'Sempre'], ['emergenza', 'Solo in emergenza'], ['mai', 'Nessuno']];
    const SALITE = [20, 30, 50, 100];

    let catalogo = [];
    let scelte = [];
    let luogo = null;
    let massimo = 30;
    let mappa = null, cerchio = null, casa = null, pallini = null;
    let tutteLeLontane = false;
    let pronta = false;

    function el(tag, attributi = {}, ...figli) {
        const e = document.createElement(tag);
        Object.entries(attributi).forEach(([k, v]) => {
            if (k === 'testo') e.textContent = v;
            else if (k.startsWith('su')) e.addEventListener(k.slice(2).toLowerCase(), v);
            else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v);
        });
        e.append(...figli.flat().filter(f => f !== null && f !== undefined));
        return e;
    }
    const conVirgola = (n) => (n === null || n === undefined ? '' : Number(n).toFixed(2).replace('.', ','));
    const senzaAccenti = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const scelta = (codice) => scelte.find(s => s.codice === codice);
    const raggio = () => Number($('corsi-raggio').value);
    const km = (s) => (luogo ? L.latLng(luogo.lat, luogo.lon).distanceTo([s.lat, s.lon]) / 1000 : null);

    function esito(testo, errore = false) {
        $('corsi-esito').textContent = testo;
        $('corsi-esito').style.color = errore ? 'var(--danger-text)' : '';
    }
    const daSalvare = () => esito('Modifiche non salvate.');

    function cambia(st) {
        if (scelta(st.codice)) scelte = scelte.filter(s => s.codice !== st.codice);
        else if (scelte.length >= massimo) return esito(`Si possono scegliere al massimo ${massimo} stazioni.`, true);
        else scelte.push({ codice: st.codice, nome: st.nome.slice(0, 60), attenzione: null, allarme: null, salita_cm: null, avvisi: 'sempre', soglie_fonte: null, salto_il: null });
        daSalvare();
        disegna();
    }

    function riga(st) {
        const distanza = km(st);
        return el('label', { class: 'corsi-riga' },
            el('input', { type: 'checkbox', checked: !!scelta(st.codice), suChange: () => cambia(st) }),
            el('span', { class: 'corsi-nome', testo: st.nome }),
            el('span', { class: 'corsi-tenue', testo: [st.quota === null ? null : `${st.quota} m di quota`, distanza === null ? null : `${Math.round(distanza)} km`].filter(Boolean).join(', ') }));
    }

    function disegnaElenco() {
        const cercato = senzaAccenti($('corsi-cerca').value).trim();
        const ordinate = [...catalogo].sort((a, b) => (luogo ? km(a) - km(b) : a.nome.localeCompare(b.nome)));
        const gruppo = (titolo, righe, inPiu) => [el('h4', { testo: titolo }), ...righe.map(riga), inPiu];
        const vuoto = (testo) => el('p', { class: 'modulo-spiega', testo });
        if (cercato) {
            const trovate = ordinate.filter(s => senzaAccenti(`${s.nome} ${s.comune || ''}`).includes(cercato));
            $('corsi-elenco').replaceChildren(...(trovate.length ? gruppo('Trovate', trovate) : [vuoto('Nessuna stazione con questo nome.')]).filter(Boolean));
            return;
        }
        if (!luogo) return $('corsi-elenco').replaceChildren(vuoto('Manca il centro della mappa: clicca sulla mappa qui accanto, o cerca un fiume.'));
        const vicine = ordinate.filter(s => km(s) <= raggio());
        const fiumi = new Set(vicine.map(s => s.fiume));
        const lontane = ordinate.filter(s => km(s) > raggio() && (fiumi.has(s.fiume) || scelta(s.codice)));
        const mostrate = tutteLeLontane ? lontane : lontane.filter((s, i) => i < LONTANE_SUBITO || scelta(s.codice));
        const altre = lontane.length - mostrate.length;
        $('corsi-elenco').replaceChildren(...[
            ...(vicine.length ? gruppo('Vicine', vicine) : [vuoto(`Nessuna stazione entro ${raggio()} km.`)]),
            ...(mostrate.length ? gruppo('Più lontane, stessi fiumi', mostrate) : []),
            altre ? el('button', { type: 'button', class: 'corsi-altre', testo: `Mostra le altre ${altre}`, suClick: () => { tutteLeLontane = true; disegnaElenco(); } }) : null
        ].filter(Boolean));
    }

    function disegnaMappa() {
        pallini.clearLayers();
        for (const st of catalogo) {
            const dentro = !!scelta(st.codice);
            L.circleMarker([st.lat, st.lon], { radius: dentro ? 8 : 6, color: '#fff', weight: 2, fillColor: dentro ? '#2376b4' : '#8a94a0', fillOpacity: 1, bubblingMouseEvents: false })
                .bindTooltip(el('span', { testo: st.nome }), { direction: 'top' }).on('click', () => cambia(st)).addTo(pallini);
        }
        cerchio?.remove();
        casa?.remove();
        if (!luogo) return;
        cerchio = L.circle([luogo.lat, luogo.lon], { radius: raggio() * 1000, color: '#2376b4', weight: 2, dashArray: '6 5', fillOpacity: 0.06, interactive: false }).addTo(mappa);
        casa = L.circleMarker([luogo.lat, luogo.lon], { radius: 5, color: '#fff', weight: 2, fillColor: '#c2410c', fillOpacity: 1, interactive: false }).addTo(mappa);
    }

    function campoMetri(s, chiave, nome) {
        return el('label', {}, nome, el('input', {
            type: 'text', inputmode: 'decimal', value: s.testi?.[chiave] ?? conVirgola(s[chiave]), placeholder: 'nessuna', 'data-campo': chiave, size: 6,
            suInput: (e) => { (s.testi ||= {})[chiave] = e.target.value; daSalvare(); }
        }));
    }
    function tendina(s, chiave, nome, voci) {
        return el('label', {}, nome, el('select', {
            'data-campo': chiave, suChange: (e) => { s[chiave] = chiave === 'salita_cm' ? (Number(e.target.value) || null) : e.target.value; daSalvare(); }
        }, ...voci.map(([v, t]) => el('option', { value: v ?? '', selected: (s[chiave] ?? '') === (v ?? ''), testo: t }))));
    }

    const nomeDi = (codice) => catalogo.find(c => c.codice === codice)?.nome || codice;
    function daMonte(s) {
        if (s.previsione_da) return `Previsione a due ore: guarda anche ${nomeDi(s.previsione_da)}, a monte.`;
        if (!s.a_monte) return 'La previsione da monte si prepara dopo il salvataggio.';
        if (!s.a_monte.length) return "Previsione a due ore: conta solo la salita dell'ultima ora, non c'è una stazione a monte da guardare.";
        return `Previsione a due ore: per ora conta solo la salita dell'ultima ora. ORION raccoglie anche ${s.a_monte.map(nomeDi).join(', ')}, a monte, e le userà quando almeno due piene avranno mostrato che servono. Piene raccolte: ${s.piene}.`;
    }

    function disegnaScelte() {
        if (!scelte.length) return $('corsi-scelte').replaceChildren(el('p', { class: 'modulo-spiega', testo: 'Nessuna, per ora: spuntatele qui sopra. Nessuna si accende da sola.' }));
        $('corsi-scelte').replaceChildren(...scelte.map(s => {
            const fonte = catalogo.find(c => c.codice === s.codice)?.nome || s.nome;
            const ufficiali = [
                s.soglie_fonte?.livello ? `Soglie di ARPAV: ${s.soglie_fonte.livello.map(conVirgola).join(', ')} m.` : null,
                s.soglie_fonte?.portata ? `Soglie della Regione in portata: ${s.soglie_fonte.portata.join(', ')} m³/s. ORION le usa quando ARPAV dà la portata.` : null,
                s.salto_il ? `Il ${new Date(s.salto_il).toLocaleDateString('it-IT')} il livello ha fatto un salto: se lo zero dello strumento è cambiato, le soglie vanno riviste.` : null,
                daMonte(s)
            ].filter(Boolean);
            const salite = [...new Set([...SALITE, ...(s.salita_cm ? [s.salita_cm] : [])])].sort((a, b) => a - b);
            return el('fieldset', { class: 'corsi-stazione', 'data-codice': s.codice }, el('legend', { testo: fonte }),
                el('div', { class: 'corsi-campi' },
                    el('label', { class: 'corsi-largo' }, 'Nome in sala', el('input', { type: 'text', maxlength: 60, value: s.nome, 'data-campo': 'nome', suInput: (e) => { s.nome = e.target.value; daSalvare(); } })),
                    campoMetri(s, 'attenzione', 'Attenzione (m)'), campoMetri(s, 'allarme', 'Allarme (m)'),
                    tendina(s, 'salita_cm', 'Salita in 1 ora', [[null, 'Spenta'], ...salite.map(c => [c, `+${c} cm`])]),
                    tendina(s, 'avvisi', 'Avvisi', AVVISI)),
                ...ufficiali.map(testo => el('p', { class: 'modulo-spiega', testo })));
        }));
    }

    function disegna() {
        disegnaElenco();
        disegnaMappa();
        disegnaScelte();
    }

    function sposta(lat, lon, nome) {
        luogo = { lat, lon };
        $('corsi-luogo').textContent = nome;
        tutteLeLontane = false;
        disegnaElenco();
        disegnaMappa();
        mappa.fitBounds(cerchio.getBounds());
    }

    async function preparaMappa(centro) {
        mappa = L.map('corsi-mappa').setView(centro ? [centro.lat, centro.lon] : [45.6, 11.9], centro ? 10 : 7);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap, dati ARPAV' }).addTo(mappa);
        pallini = L.layerGroup().addTo(mappa);
        mappa.on('click', (e) => sposta(e.latlng.lat, e.latlng.lng, 'Punto scelto sulla mappa'));
        // Dentro un pannello appena mostrato Leaflet misura zero.
        new ResizeObserver(() => {
            mappa.invalidateSize();
            if (cerchio && mappa.getSize().x) mappa.fitBounds(cerchio.getBounds());
        }).observe($('corsi-mappa'));
        const { creaRicerca } = await import('/js/mappa-strumenti.js');
        creaRicerca(mappa, { position: 'topright', cercaLocale: () => [], suScelta: (r) => sposta(r.lat, r.lng, r.nome.split(',')[0]) });
    }

    async function trovaComune(comune) {
        const { cercaIndirizzi } = await import('/js/mappa-strumenti.js');
        const [trovato] = await cercaIndirizzi(`${comune}, Veneto`);
        return trovato ? { lat: trovato.lat, lon: trovato.lng } : null;
    }

    const copiaScelte = (dati) => {
        scelte = dati.scelte;
        massimo = dati.massimo;
        $('corsi-origine').value = dati.soglie_origine;
        $('corsi-storico').hidden = !dati.storico_dal;
        if (dati.storico_dal) $('corsi-storico-dal').textContent = `Misure conservate dal ${new Date(dati.storico_dal).toLocaleDateString('it-IT')}, per due anni, anche se togliete una stazione.`;
    };

    async function apri() {
        const dati = await fetchApi('/api/corsi-acqua/impostazioni').catch(() => null);
        $('corsi-scelta').hidden = !dati?.attivo;
        if (!dati?.attivo || pronta) return;
        pronta = true;
        copiaScelte(dati);
        if (!mappa) await preparaMappa(dati.centro);
        try {
            catalogo = (await fetchApi('/api/corsi-acqua/catalogo')).stazioni;
        } catch (e) {
            pronta = false;
            esito(e.message, true);
        }
        disegna();
        if (dati.centro) sposta(dati.centro.lat, dati.centro.lon, 'Centro della mappa');
        if (!dati.comune) return;
        const punto = await trovaComune(dati.comune).catch(() => null);
        if (punto) sposta(punto.lat, punto.lon, `${dati.comune}, dal bollettino di allerta`);
    }

    function soglia(s, chiave) {
        const testo = (s.testi?.[chiave] ?? conVirgola(s[chiave])).trim().replace(',', '.');
        if (!testo) return null;
        if (!/^-?\d+(\.\d+)?$/.test(testo)) throw new Error(`${s.nome}: "${testo}" non è un livello in metri.`);
        return Number(testo);
    }

    $('corsi-salva').addEventListener('click', async () => {
        const bottone = $('corsi-salva');
        bottone.disabled = true;
        try {
            const stazioni = scelte.map(s => ({
                codice: s.codice, nome: s.nome, attenzione: soglia(s, 'attenzione'), allarme: soglia(s, 'allarme'), salita_cm: s.salita_cm, avvisi: s.avvisi
            }));
            esito('Salvo e leggo le misure…');
            const dati = await fetchApi('/api/corsi-acqua/stazioni', { method: 'PUT', body: JSON.stringify({ stazioni, soglie_origine: $('corsi-origine').value }) });
            copiaScelte(dati);
            disegna();
            esito(dati.stato.errore ? `Salvate. Misure non lette: ${dati.stato.errore}.` : 'Stazioni salvate.', !!dati.stato.errore);
        } catch (e) {
            esito(e.message, true);
        } finally {
            bottone.disabled = false;
        }
    });
    $('corsi-raggio').addEventListener('change', () => {
        tutteLeLontane = false;
        disegnaElenco();
        disegnaMappa();
        if (cerchio) mappa.fitBounds(cerchio.getBounds());
    });
    $('corsi-cerca').addEventListener('input', disegnaElenco);
    $('corsi-origine').addEventListener('input', daSalvare);
    document.addEventListener('modulo-cambiato', (e) => { if (e.detail.chiave === 'corsi_enabled') apri(); });
    // La mappa e la ricerca del Comune partono solo da chi apre le Funzioni sperimentali.
    new IntersectionObserver((voci, osserva) => {
        if (!voci.some(v => v.isIntersecting)) return;
        osserva.disconnect();
        apri();
    }).observe($('blocco-corsi'));
})();
