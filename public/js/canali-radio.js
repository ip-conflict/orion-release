// La pagina Canali radio: il proprio stato, gli inviti, i canali di cui si fa parte e, per chi li gestisce,
// tutti gli altri. Qui non si ascolta niente: i messaggi si sentono dall'app, solo dai membri.
(() => {
    const $ = (id) => document.getElementById(id);
    const NOMI_STATO = { in_ascolto: 'in ascolto', non_disturbare: 'non disturbare', assente: 'assente' };
    let dati = null;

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
        try {
            await azione();
            if (riuscito) notifica(riuscito, 'successo');
        } catch (e) {
            notifica(e.message, 'errore');
        }
        carica();
    }

    function fino(pulsante) {
        if (pulsante.dataset.ore) return new Date(Date.now() + Number(pulsante.dataset.ore) * 3600_000).toISOString();
        const d = new Date();
        if (pulsante.dataset.fino === 'stasera') { d.setHours(20, 0, 0, 0); if (d <= new Date()) d.setDate(d.getDate() + 1); }
        else if (pulsante.dataset.fino === 'domattina') { d.setDate(d.getDate() + 1); d.setHours(7, 0, 0, 0); }
        else return null;
        return d.toISOString();
    }

    function disegnaStato() {
        const m = dati.mio;
        $('cr-stato-testo').textContent = m.stato === 'non_disturbare'
            ? `Non disturbare${m.stato_fino ? ` fino a ${quando(m.stato_fino)}` : ', finché non lo togli'}: i messaggi dei canali restano da ascoltare.`
            : m.stato === 'assente' ? 'Assente: dai canali non ricevi niente, e l\'app non tiene la radio accesa.' : 'In ascolto.';
        $('cr-stati').querySelectorAll('button').forEach(b => b.classList.toggle('attivo', b.dataset.stato === m.stato && !b.dataset.ore && !b.dataset.fino && (m.stato !== 'non_disturbare' || !m.stato_fino)));
    }

    function disegnaInviti() {
        $('cr-inviti').hidden = !dati.inviti.length;
        $('cr-elenco-inviti').replaceChildren(...dati.inviti.map(i => el('li', {},
            el('span', { class: 'cr-nome' }, el('strong', { testo: i.canale }), i.invitato_da ? ` · invito di ${i.invitato_da}` : ''),
            bottone('Accetta', () => prova(() => fetchApi(`/api/voce/inviti/${i.id}/risposta`, { method: 'POST', body: JSON.stringify({ accetta: true }) }), `Sei nel canale ${i.canale}.`), ''),
            bottone('Rifiuta', () => prova(() => fetchApi(`/api/voce/inviti/${i.id}/risposta`, { method: 'POST', body: JSON.stringify({ accetta: false }) }), 'Invito rifiutato.')))));
    }

    async function invita(c, select) {
        const id = Number(select.value);
        if (!id) return;
        await prova(() => fetchApi(`/api/voce/canali-permanenti/${c.id}/inviti`, { method: 'POST', body: JSON.stringify({ user_id: id }) }), 'Invito mandato: entra quando accetta.');
    }

    function schedaCanale(c) {
        const segni = [];
        if (c.finito) segni.push(el('span', { class: 'cr-segno finito', testo: c.chiuso_il ? 'chiuso' : 'scaduto' }));
        if (c.sono_responsabile) segni.push(el('span', { class: 'cr-segno resp', testo: 'responsabile' }));
        if (dati.mio.casa === c.id) segni.push(el('span', { class: 'cr-segno ascolto', testo: 'casa' }));
        const azioni = [];
        if (c.sono_membro && !c.finito && dati.mio.casa !== c.id) {
            azioni.push(bottone('Fai casa', () => prova(() => fetchApi('/api/voce/mia-casa', { method: 'PUT', body: JSON.stringify({ canale_id: c.id }) }), `${c.nome} è il tasto grande dell'app.`)));
        }
        if (c.sono_membro) {
            azioni.push(bottone('Esci', () => {
                if (confirm(`Uscire da ${c.nome}? Per rientrare servirà un nuovo invito.`)) {
                    prova(() => fetchApi(`/api/voce/canali-permanenti/${c.id}/membri/${dati.io}`, { method: 'DELETE' }), `Sei uscito da ${c.nome}.`);
                }
            }));
        }
        if (c.gestisco && !c.finito) {
            azioni.push(c.trascrizione === false
                ? bottone('Accendi la trascrizione', () => prova(() => fetchApi(`/api/voce/canali-permanenti/${c.id}/trascrizione`, { method: 'PUT', body: JSON.stringify({ attiva: true }) }),
                    'Trascrizione accesa: i messaggi ancora tenuti si trascrivono di nuovo.'))
                : bottone('Spegni la trascrizione', () => {
                    if (confirm(`Spegnere la trascrizione di ${c.nome}? Nessuno vedrà più il testo dei messaggi e quelli già trascritti si cancellano; l'audio resta.`)) {
                        prova(() => fetchApi(`/api/voce/canali-permanenti/${c.id}/trascrizione`, { method: 'PUT', body: JSON.stringify({ attiva: false }) }), 'Trascrizione spenta.');
                    }
                }));
        }
        if (dati.puo_creare && !c.finito) {
            azioni.push(bottone('Chiudi il canale', () => {
                if (confirm(`Chiudere ${c.nome}? I membri lo perdono subito; i messaggi si cancellano alla fine della loro durata.`)) {
                    prova(() => fetchApi(`/api/voce/canali-permanenti/${c.id}/chiudi`, { method: 'POST' }), 'Canale chiuso.');
                }
            }));
        }
        const membri = el('ul', { class: 'cr-elenco' }, c.membri.map(m => el('li', {},
            el('span', { class: 'cr-nome', testo: m.nome }),
            m.responsabile ? el('span', { class: 'cr-segno resp', testo: 'responsabile' }) : null,
            m.dispositivo ? el('span', { class: 'cr-segno', testo: 'dispositivo radio' }) : null,
            el('span', { class: `cr-segno ${m.stato === 'in_ascolto' ? 'ascolto' : 'nondist'}`, testo: NOMI_STATO[m.stato] }),
            dati.puo_creare && !c.finito && !m.dispositivo ? bottone(m.responsabile ? 'Togli responsabile' : 'Fai responsabile', () =>
                prova(() => fetchApi(`/api/voce/canali-permanenti/${c.id}/membri/${m.id}`, { method: 'PUT', body: JSON.stringify({ responsabile: !m.responsabile }) }))) : null,
            c.gestisco && !c.finito && m.id !== dati.io ? bottone('Togli', () => {
                if (confirm(`Togliere ${m.nome} da ${c.nome}?`)) prova(() => fetchApi(`/api/voce/canali-permanenti/${c.id}/membri/${m.id}`, { method: 'DELETE' }));
            }) : null)));
        const scheda = el('section', { class: 'cr-scheda', 'data-canale': String(c.id) },
            el('div', { class: 'cr-testa' }, el('h2', { testo: c.nome }), segni, azioni),
            el('p', { class: 'cr-nota', testo: `Messaggi tenuti ${c.conservazione_giorni} giorni${c.scade_il ? ` · scade il ${quando(c.scade_il)}` : ''} · trascrizione ${c.trascrizione === false ? 'spenta' : 'accesa'}.${!c.sono_membro ? ' Non ne fai parte: vedi chi c\'è, non senti i messaggi.' : ''}` }),
            el('h3', { testo: `Membri (${c.membri.length})` }), membri);
        if (c.gestisco && !c.finito) {
            if (c.inviti.length) {
                scheda.append(el('h3', { testo: 'Inviti in attesa' }), el('ul', { class: 'cr-elenco' }, c.inviti.map(i => el('li', {},
                    el('span', { class: 'cr-nome', testo: i.nome }),
                    bottone('Ritira', () => prova(() => fetchApi(`/api/voce/canali-permanenti/${c.id}/inviti/${i.id}`, { method: 'DELETE' })))))));
            }
            const scelta = el('select', { 'aria-label': `Persona da invitare in ${c.nome}` }, el('option', { value: '', testo: 'Invita una persona…' }));
            scelta.addEventListener('focus', async () => {
                if (scelta.dataset.caricato) return;
                scelta.dataset.caricato = '1';
                const { persone } = await fetchApi(`/api/voce/persone-invitabili?canale=${c.id}`);
                scelta.append(...persone.map(p => el('option', { value: String(p.id), testo: `${p.nome}${p.esterno ? ' (esterno)' : ''}` })));
            }, { once: true });
            scheda.append(el('div', { class: 'cr-azioni' }, scelta, bottone('Invita', () => invita(c, scelta), '')));
        }
        return scheda;
    }

    async function carica() {
        try {
            dati = await fetchApi('/api/voce/canali-permanenti');
        } catch (e) {
            if (/spenti/.test(e.message) || e.status === 404) {
                $('cr-spento').hidden = false;
                $('cr-pagina').hidden = true;
                return;
            }
            notifica(e.message, 'errore');
            return;
        }
        dati.io = Number(localStorage.getItem('userId')) || (await fetchApi('/api/users/me').catch(() => ({}))).id;
        $('cr-spento').hidden = true;
        $('cr-pagina').hidden = false;
        $('cr-nuovo').hidden = !dati.puo_creare;
        disegnaStato();
        disegnaInviti();
        $('cr-canali').replaceChildren(...(dati.canali.length ? dati.canali.map(schedaCanale)
            : [el('section', { class: 'cr-scheda', testo: 'Non sei in nessun canale. Ci si entra accettando un invito di chi gestisce i canali o del responsabile di un canale.' })]));
    }

    $('cr-stati').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-stato]');
        if (!b) return;
        prova(() => fetchApi('/api/voce/mio-stato', { method: 'PUT', body: JSON.stringify({ stato: b.dataset.stato, fino: b.dataset.stato === 'non_disturbare' ? fino(b) : null }) }), 'Stato cambiato.');
    });

    $('cr-form-nuovo').addEventListener('submit', (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const scade = f.get('scade_il');
        prova(async () => {
            await fetchApi('/api/voce/canali-permanenti', { method: 'POST', body: JSON.stringify({
                nome: f.get('nome'), conservazione_giorni: Number(f.get('conservazione_giorni')), scade_il: scade ? new Date(scade).toISOString() : null
            }) });
            e.target.reset();
        }, 'Canale creato: ora invita le persone.');
    });

    carica();
})();
