// Le chiavi fisse dei droni dell'associazione, nelle Impostazioni dell'amministratore.
(function () {
    const $ = (id) => document.getElementById(id);
    function el(tag, attr = {}, ...figli) {
        const e = document.createElement(tag);
        for (const [k, v] of Object.entries(attr)) {
            if (k === 'testo') e.textContent = v;
            else if (k.startsWith('su')) e.addEventListener(k.slice(2).toLowerCase(), v);
            else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v);
        }
        figli.flat().forEach(f => f && e.append(f));
        return e;
    }
    const quando = (d) => (d ? new Date(d).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : null);
    const ESITI = { in_onda: 'accettato', doppione: 'respinto, già in onda', massimo: 'respinto, troppi droni in onda', nessuna_emergenza: 'respinto, nessuna emergenza aperta', spento: 'respinto, modulo spento' };

    async function carica() {
        const blocco = $('drone-fisse');
        if (!blocco) return;
        let dati;
        try { dati = await fetchApi('/api/drone/chiavi-fisse'); } catch { blocco.hidden = true; return; }
        if (!dati?.configurato) { blocco.hidden = true; return; }
        blocco.hidden = false;
        const elenco = $('drone-fisse-elenco');
        if (!dati.chiavi.length) { elenco.replaceChildren(el('p', { class: 'dr-nota', style: 'margin: 0; font-size: .85rem; color: var(--text-muted);', testo: 'Nessuna chiave fissa.' })); return; }
        elenco.replaceChildren(...dati.chiavi.map(k => {
            const ultimo = k.ultimo_tentativo_il
                ? `ultimo collegamento ${quando(k.ultimo_tentativo_il)}${k.ultimo_tentativo_ip ? ` da ${k.ultimo_tentativo_ip}` : ''}: ${ESITI[k.ultimo_tentativo_esito] || k.ultimo_tentativo_esito}`
                : 'mai usata';
            return el('div', { style: 'display: flex; align-items: center; gap: 8px; padding: 8px 0; border-top: 1px solid var(--border-color);' },
                el('span', { style: 'flex: 1;' }, el('strong', { testo: k.nome }),
                    el('small', { style: 'display: block; color: var(--text-muted);', testo: `data il ${quando(k.creata_il)} · ${ultimo}` })),
                el('button', { type: 'button', class: 'button-style button-secondary button-small', testo: 'Rigenera', title: 'La chiave attuale smette di valere e se ne dà una nuova, da reinserire sul radiocomando', suClick: () => rigenera(k) }),
                el('button', { type: 'button', class: 'button-style button-secondary button-small', testo: 'Togli', title: 'La chiave smette di valere e la diretta, se c\'è, si ferma', suClick: () => togli(k) }));
        }));
    }

    function mostra(k) {
        const qr = el('div', { style: 'display: flex; justify-content: center; padding: 6px; background: #fff; border-radius: 6px; width: fit-content;' });
        if (typeof QRCode !== 'undefined') new QRCode(qr, { text: k.indirizzo, width: 180, height: 180, correctLevel: QRCode.CorrectLevel.M });
        const copia = (testo) => navigator.clipboard?.writeText(testo).then(() => notifica('Copiato.', 'successo')).catch(() => {});
        const codice = (testo) => el('code', { style: 'word-break: break-all; font-size: .85rem; background: var(--secondary-bg-color); padding: 4px 6px; border-radius: 4px;', testo });
        $('drone-fisse-scheda').replaceChildren(el('div', { style: 'display: grid; gap: 6px; padding: 10px; border: 1px dashed var(--border-color); border-radius: 8px;' },
            el('strong', { testo: `Chiave fissa per ${k.nome}` }),
            el('p', { style: 'margin: 0; font-size: .85rem; color: var(--text-muted);', testo: 'Si vede solo adesso. In DJI Pilot 2: Diretta (Live Stream) › RTMP personalizzato, e si incolla l\'indirizzo completo, o lo si inquadra. Resta sul radiocomando per le prossime emergenze.' }),
            qr,
            el('span', { testo: 'Indirizzo completo' }), codice(k.indirizzo),
            el('button', { type: 'button', class: 'button-style button-secondary button-small', testo: 'Copia l\'indirizzo', suClick: () => copia(k.indirizzo) }),
            el('span', { testo: 'Se l\'app chiede server e chiave separati' }), codice(`${k.server}  ·  ${k.chiave}`),
            k.indirizzo_srt ? el('span', { testo: 'In SRT, per OBS, Larix e gli encoder' }) : null,
            k.indirizzo_srt ? codice(k.indirizzo_srt) : null,
            el('button', { type: 'button', class: 'button-style button-secondary button-small', testo: 'Nascondi', suClick: () => $('drone-fisse-scheda').replaceChildren() })));
    }

    async function rigenera(k) {
        if (!confirm(`Rigenerare la chiave di ${k.nome}? Quella attuale smette subito di valere: se sta trasmettendo la diretta si ferma, e sul radiocomando va inserita la nuova.`)) return;
        try { mostra(await fetchApi(`/api/drone/chiavi-fisse/${k.id}/rigenera`, { method: 'POST' })); carica(); } catch (e) { notifica(e.message, 'errore'); }
    }

    async function togli(k) {
        if (!confirm(`Togliere la chiave fissa di ${k.nome}? Smette di valere subito e in tutte le prossime emergenze; le riprese già fatte restano.`)) return;
        try { await fetchApi(`/api/drone/chiavi-fisse/${k.id}`, { method: 'DELETE' }); $('drone-fisse-scheda').replaceChildren(); carica(); } catch (e) { notifica(e.message, 'errore'); }
    }

    document.addEventListener('DOMContentLoaded', () => {
        const nome = $('drone-fisse-nome');
        async function dai() {
            try {
                mostra(await fetchApi('/api/drone/chiavi-fisse', { method: 'POST', body: JSON.stringify({ nome: nome.value }) }));
                nome.value = '';
                carica();
            } catch (err) { notifica(err.message, 'errore'); }
        }
        $('drone-fisse-dai')?.addEventListener('click', dai);
        // Invio nel nome manderebbe il form delle impostazioni che lo contiene.
        nome?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); dai(); } });
        carica();
    });
})();
