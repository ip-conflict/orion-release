// I passi dicono le scritte esatte che compaiono sul telefono (Android 8 e successivi, Chrome).
// Con play l'app si prende dal Play Store, altrimenti dal server.

(function () {
    function passiInstallaApp(ultimo, play = false) {
        const server = window.location.host;
        const passi = play ? [
            "Tocca il pulsante qui sotto: si apre la pagina di ORION sul Play Store.",
            "Tocca «Installa», o «Aggiorna» se l'app c'è già, e aspetta che finisca.",
        ] : [
            "Tocca il pulsante qui sotto per scaricarla. Se Chrome avvisa che il file potrebbe essere dannoso, tocca «Scarica comunque»: è l'app della tua associazione, solo che non passa dal Play Store.",
            "Apri il file orion.apk dalla notifica del download (o dall'app File, cartella Download).",
            "La prima volta Android dice che per sicurezza non può installare app da questa fonte: tocca «Impostazioni», attiva «Consenti da questa fonte» e torna indietro.",
            "Tocca «Installa». Se Play Protect dice che non conosce l'app, tocca «Installa comunque» (oppure «Altri dettagli» e poi «Installa comunque»)."
        ];
        passi.push(ultimo === 'codice'
            ? "Torna in questa pagina e tocca «Apri nell'app»: entri senza password."
            : ultimo === 'attiva'
                ? "Torna in questa pagina e tocca «Continua nell'app». Oppure apri l'app, tocca «È la prima volta?» e scrivi il codice dell'invito."
                : ultimo === 'indirizzo'
                    ? "Torna in questa pagina e tocca «Apri in Orion Mobile»: l'indirizzo si scrive da solo, poi accedi con il tuo nome utente e la tua password."
                    : `Apri Orion Mobile, scrivi l'indirizzo del server, ${server}, e accedi con il tuo nome utente e la tua password.`);
        const ol = document.createElement('ol');
        ol.className = 'passi-installa-app';
        passi.forEach(t => {
            const li = document.createElement('li');
            li.textContent = t;
            ol.appendChild(li);
        });
        return ol;
    }

    function pulsanteInstallaApp(canale, classe, testoApk) {
        const a = document.createElement('a');
        a.className = classe;
        // Lo Store ripassa l'indirizzo all'app appena installata. Mai un codice o un token: passa da Google.
        a.href = canale.play
            ? `${canale.scarica}&referrer=${encodeURIComponent(`orion=${encodeURIComponent(window.location.host)}`)}`
            : canale.scarica;
        a.rel = 'noreferrer';
        if (!canale.play) a.setAttribute('download', 'orion.apk');
        a.textContent = canale.play ? 'Apri il Play Store' : testoApk;
        return a;
    }

    if (!document.getElementById('stile-installa-app')) {
        const stile = document.createElement('style');
        stile.id = 'stile-installa-app';
        stile.textContent = `
.passi-installa-app { margin: 0.25rem 0 0.75rem; padding-left: 1.3rem; font-size: 0.88rem; line-height: 1.45; }
.passi-installa-app li { margin-bottom: 0.4rem; }
.passi-installa-app li.ora { font-weight: 600; }`;
        document.head.appendChild(stile);
    }

    window.passiInstallaApp = passiInstallaApp;
    window.pulsanteInstallaApp = pulsanteInstallaApp;
})();
