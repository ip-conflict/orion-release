document.addEventListener('DOMContentLoaded', () => {
    const $ = (id) => document.getElementById(id);

    function voceStato(etichetta, valore, gravita) {
        const riquadro = document.createElement('div');
        riquadro.className = 'voce-stato';
        const e = document.createElement('span');
        e.className = 'etichetta';
        e.textContent = etichetta;
        const v = document.createElement('span');
        v.className = `valore${gravita ? ' ' + gravita : ''}`;
        v.textContent = valore;
        riquadro.append(e, v);
        return riquadro;
    }

    function esitoTelegram(testo, tipo = '') {
        $('esito-telegram').textContent = testo;
        $('esito-telegram').className = `nota${tipo ? ` ${tipo}` : ''}`;
    }

    async function caricaTelegram() {
        const box = $('stato-telegram');
        try {
            const d = await fetchApi('/api/sistema/telegram');
            box.replaceChildren(voceStato('Bot', d.configurato ? `@${d.bot}` : 'non configurato'));
            if (d.configurato) {
                box.append(voceStato('Gruppo', d.gruppo_perso ? 'il bot è stato tolto dal gruppo: aggiungilo di nuovo e ricollega'
                    : d.gruppo ? `${d.gruppo.titolo || 'collegato'}` : 'non collegato', d.gruppo_perso || !d.gruppo ? 'attenzione' : null));
                box.append(voceStato('Persone collegate', String(d.persone)));
                if (d.ultimo_errore) box.append(voceStato('Ultimo errore', `${d.ultimo_errore.testo} (${new Date(d.ultimo_errore.il).toLocaleString('it-IT')})`, 'attenzione'));
            }
            $('telegram-token').placeholder = d.configurato ? 'salvato: scrivilo solo per cambiare bot' : '123456789:AA…';
            $('btn-codice-telegram').hidden = !d.configurato;
            $('btn-scollega-telegram').hidden = !d.configurato;
            $('guida-telegram').open = !d.configurato;
        } catch (e) {
            box.replaceChildren(voceStato('Telegram', e.message, 'attenzione'));
        }
    }

    $('btn-salva-telegram').addEventListener('click', async () => {
        const token = $('telegram-token').value.trim();
        if (!token) return esitoTelegram('Incolla il codice che ti ha dato @BotFather.', 'ko');
        esitoTelegram('Controllo il codice con Telegram…');
        try {
            const r = await fetchApi('/api/sistema/telegram', { method: 'PUT', body: JSON.stringify({ token }) });
            $('telegram-token').value = '';
            esitoTelegram(`Bot @${r.bot} configurato: ora collega il gruppo.`, 'ok');
        } catch (e) {
            esitoTelegram(e.message, 'ko');
        }
        caricaTelegram();
    });

    $('btn-codice-telegram').addEventListener('click', async () => {
        try {
            const r = await fetchApi('/api/sistema/telegram/codice-gruppo', { method: 'POST' });
            const p = $('comando-telegram');
            p.hidden = false;
            p.replaceChildren('Scrivi nel gruppo, entro dieci minuti: ', Object.assign(document.createElement('code'), { textContent: r.comando }));
        } catch (e) {
            esitoTelegram(e.message, 'ko');
        }
    });

    $('btn-scollega-telegram').addEventListener('click', async () => {
        if (!confirm('Scollegare Telegram? Il gruppo e le persone non riceveranno più niente finché non lo configuri di nuovo.')) return;
        try {
            await fetchApi('/api/sistema/telegram', { method: 'DELETE' });
            $('comando-telegram').hidden = true;
            esitoTelegram('Telegram scollegato.', 'ok');
        } catch (e) {
            esitoTelegram(e.message, 'ko');
        }
        caricaTelegram();
    });

    caricaTelegram();
});
