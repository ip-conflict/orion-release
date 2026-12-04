// Il collegamento personale con il bot Telegram dell'associazione, dal profilo.
(() => {
    const $ = (id) => document.getElementById(id);
    const scheda = $('telegram-profilo');
    if (!scheda) return;

    async function carica() {
        let d;
        try {
            d = await fetchApi('/api/telegram/mio');
        } catch {
            return;
        }
        scheda.hidden = !d.configurato;
        if (!d.configurato) return;
        $('telegram-stato').textContent = d.collegato
            ? `Collegato a @${d.bot} dal ${new Date(d.collegato_il).toLocaleDateString('it-IT')}. Puoi scollegarti anche scrivendo /stop al bot.`
            : `Non collegato. Il collegamento apre Telegram sul bot @${d.bot}: premi Avvia.`;
        $('telegram-categorie').hidden = !d.collegato;
        $('telegram-categorie').querySelectorAll('input').forEach(c => { c.checked = d.categorie.includes(c.value); });
        $('telegram-collega').hidden = d.collegato;
        $('telegram-scollega').hidden = !d.collegato;
    }

    // Il codice vale dieci minuti: si prepara al clic, non al caricamento della pagina.
    $('telegram-collega').addEventListener('click', async (e) => {
        e.preventDefault();
        // La finestra si apre subito, al clic: aperta dopo l'attesa il browser la bloccherebbe.
        const finestra = window.open('', '_blank');
        if (finestra) finestra.opener = null;
        try {
            const { link } = await fetchApi('/api/telegram/mio/codice', { method: 'POST' });
            if (finestra) finestra.location = link; else location.href = link;
            $('telegram-stato').textContent = 'In Telegram premi Avvia: poi torna qui e ricarica la pagina.';
        } catch (err) {
            finestra?.close();
            notifica(err.message, 'errore');
        }
    });

    $('telegram-scollega').addEventListener('click', async () => {
        try {
            await fetchApi('/api/telegram/mio', { method: 'DELETE' });
            notifica('Telegram scollegato.', 'successo');
        } catch (err) {
            notifica(err.message, 'errore');
        }
        carica();
    });

    $('telegram-categorie').addEventListener('change', async () => {
        const categorie = [...$('telegram-categorie').querySelectorAll('input:checked')].map(c => c.value);
        try {
            await fetchApi('/api/telegram/mio', { method: 'PUT', body: JSON.stringify({ categorie }) });
            notifica('Scelta salvata.', 'successo');
        } catch (err) {
            notifica(err.message, 'errore');
        }
    });

    carica();
})();
