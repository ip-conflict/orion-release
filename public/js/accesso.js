// Il codice è nell'indirizzo; il server lo scambia con una sessione da esterno che finisce con
// l'emergenza.

document.addEventListener('DOMContentLoaded', async () => {
    const $ = (id) => document.getElementById(id);
    const contenuto = $('contenuto');
    // Dopo # il codice non arriva al server né ai suoi registri; ?c= resta per i link già consegnati.
    const codice = new URLSearchParams(window.location.hash.slice(1)).get('c')
        || new URLSearchParams(window.location.search).get('c') || '';
    if (codice) history.replaceState(null, '', '/accesso.html');

    const aggiungi = (tag, testo, classe) => {
        const e = document.createElement(tag);
        if (testo) e.textContent = testo;
        if (classe) e.className = classe;
        contenuto.appendChild(e);
        return e;
    };

    try {
        const marchio = await fetch('/api/branding').then(r => r.json());
        if (marchio.marchioUrl) { $('logo').src = `${marchio.marchioUrl}?v=${marchio.marchioVersion}`; $('logo').hidden = false; }
    } catch { /* senza logo si entra lo stesso */ }

    if (!codice) {
        $('titolo').textContent = 'Manca il codice';
        aggiungi('p', 'Inquadra di nuovo il QR che ti hanno dato al centro operativo, o apri il link completo.', 'errore');
        return;
    }

    let dati;
    try {
        const risposta = await fetch('/api/accesso-temporaneo', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ codice })
        });
        dati = await risposta.json().catch(() => ({}));
        if (!risposta.ok) throw new Error(dati.message || `Errore ${risposta.status}`);
    } catch (e) {
        $('titolo').textContent = 'Accesso non riuscito';
        aggiungi('p', e.message, 'errore');
        return;
    }

    try {
        localStorage.setItem('userId', String(dati.userId));
        localStorage.setItem('userRole', dati.role);
        localStorage.setItem('userRuoli', JSON.stringify(dati.ruoli || [dati.role]));
        localStorage.setItem('userPermessi', JSON.stringify(dati.permessi || []));
        localStorage.setItem('username', dati.username);
    } catch { /* senza localStorage alcune pagine chiedono di nuovo l'accesso */ }

    const nome = [dati.nome, dati.cognome].filter(Boolean).join(' ');
    $('titolo').textContent = `Ciao ${dati.nome || nome || ''}`.trim();
    aggiungi('p', `Sei dentro ORION${dati.ente ? ` come ${dati.ente}` : ''} per l'emergenza in corso. ` +
        "L'accesso finisce da solo quando l'emergenza viene chiusa.");
    // Prima l'app, poi la mappa: con la mappa in cima si toccava quella e la proposta non si vedeva.
    const android = navigator.userAgentData?.platform === 'Android' || /Android/i.test(navigator.userAgent || '');
    let offerta = null;
    if (android) {
        try {
            const r = await fetch('/api/app/offerta', { headers: { Authorization: `Bearer ${dati.token}` } });
            if (r.ok) offerta = await r.json();
        } catch { /* senza app si usa il web */ }
    }
    const mappa = document.createElement('a');
    mappa.href = '/centro-operativo.html';
    if (!offerta?.disponibile) {
        mappa.className = 'pulsante';
        mappa.textContent = 'Apri la mappa del centro operativo';
        contenuto.appendChild(mappa);
        return;
    }

    const app = aggiungi('div', null, 'app');
    const titolo = document.createElement('strong');
    titolo.textContent = "Meglio con l'app Orion Mobile";
    app.appendChild(titolo);
    const perche = document.createElement('p');
    perche.className = 'piccolo';
    perche.textContent = 'Se sei in una squadra, il centro operativo ti vede sulla mappa anche con il telefono in tasca, e ricevi gli interventi.';
    app.appendChild(perche);
    if (typeof passiInstallaApp === 'function') app.appendChild(passiInstallaApp('codice'));
    const scarica = document.createElement('a');
    scarica.className = 'pulsante secondario';
    scarica.href = offerta.scarica;
    scarica.textContent = `Scarica Orion Mobile${offerta.versione ? ` ${offerta.versione}` : ''}`;
    app.appendChild(scarica);
    const apri = document.createElement('a');
    apri.className = 'pulsante';
    apri.href = `orionmobile://accesso?server=${encodeURIComponent(window.location.origin)}&c=${encodeURIComponent(codice)}`;
    apri.textContent = "Apri nell'app";
    app.appendChild(apri);
    mappa.className = 'pulsante secondario';
    mappa.textContent = 'Continua sul web';
    contenuto.appendChild(mappa);
});
