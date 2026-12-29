// La pagina del QR "Orion Mobile" del profilo: porta solo l'indirizzo. Dal QR di un
// dispositivo radio arriva anche il codice, dopo # perché non finisca nei registri del server.

document.addEventListener('DOMContentLoaded', async () => {
    const $ = (id) => document.getElementById(id);
    $('indirizzo').textContent = window.location.host;

    let impostazioni = {};
    try {
        const [marchio, valori] = await Promise.all([
            fetch('/api/branding').then(r => r.json()),
            fetch('/api/branding/settings').then(r => r.json())
        ]);
        if (marchio.logoUrl) { $('logo').src = `${marchio.logoUrl}?v=${marchio.logoVersion}`; $('logo').hidden = false; }
        impostazioni = valori || {};
    } catch { /* senza logo e nome la pagina serve lo stesso */ }
    if (impostazioni.association_name) $('titolo').textContent = `Orion Mobile per ${impostazioni.association_name}`;

    const android = navigator.userAgentData?.platform === 'Android' || /Android/i.test(navigator.userAgent || '');
    if (!android) {
        $('altrove').hidden = false;
        return;
    }

    const codice = /^#d=([A-Za-z0-9_-]{20,64})$/.exec(window.location.hash)?.[1];
    const parametri = new URLSearchParams(window.location.search);
    const daInstallare = parametri.get('installa') === '1';
    parametri.set('installa', '1');
    // Il codice non va nella riserva: resterebbe nella cronologia. Dopo l'installazione si inquadra di nuovo il QR.
    const riserva = `${window.location.origin}${window.location.pathname}?${parametri}`;
    const dentro = codice ? `dispositivo?server=${encodeURIComponent(window.location.origin)}&d=${codice}` : `server?u=${encodeURIComponent(window.location.origin)}`;
    if (codice) {
        $('apri').textContent = 'Collega come dispositivo radio';
        window.history.replaceState(null, '', window.location.pathname);
    }
    // Con il pacchetto nominato il link arriva solo a Orion Mobile; senza app Chrome apre la riserva.
    $('apri').href = `intent://${dentro}#Intent;scheme=orionmobile;package=it.orion.app;S.browser_fallback_url=${encodeURIComponent(riserva)};end`;
    $('apri').hidden = false;

    let apk = false;
    if (String(impostazioni.app_android_enabled) !== 'false') {
        try {
            apk = (await fetch('/app/orion.apk', { method: 'HEAD' })).ok;
        } catch { /* senza APK resta solo il pulsante per aprire l'app */ }
    }
    if (!apk) return;
    const installa = $('installa');
    const titolo = document.createElement('strong');
    titolo.textContent = daInstallare ? "L'app non c'è ancora su questo telefono" : "Non hai ancora l'app?";
    installa.appendChild(titolo);
    if (typeof passiInstallaApp === 'function') installa.appendChild(passiInstallaApp('indirizzo'));
    const scarica = document.createElement('a');
    scarica.className = 'pulsante secondario';
    scarica.href = '/app/orion.apk';
    scarica.setAttribute('download', 'orion.apk');
    scarica.textContent = 'Scarica Orion Mobile';
    installa.appendChild(scarica);
    installa.hidden = false;
});
