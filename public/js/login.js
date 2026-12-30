
const loginForm = document.getElementById('login-form');
const forgotForm = document.getElementById('forgot-password-form');
const showForgotBtn = document.getElementById('show-forgot-password');
const showLoginBtn = document.getElementById('show-login');

async function loadLoginBranding() {
    console.log("Caricamento branding per la pagina di login...");
    try {
        const settings = await fetch('/api/branding/settings').then(res => res.json());
        const associationNameElement = document.getElementById('association-name-display');
        if (associationNameElement && settings && settings.association_name) {
            associationNameElement.textContent = settings.association_name;
            document.title = `Accesso - ${settings.association_name}`;
        }

        const logoInfo = await fetch('/api/branding').then(res => res.json());
        const logoElement = document.getElementById('login-logo');
        if (logoElement && logoInfo && logoInfo.marchioUrl) {
            logoElement.src = `${logoInfo.marchioUrl}?v=${logoInfo.marchioVersion}`;
            logoElement.style.display = 'block';
        } else if (logoElement) {
            logoElement.style.display = 'none';
        }

    } catch (error) {
        console.error("Errore nel caricamento del branding per il login:", error);
    }
}

const ULTIMO_UTENTE = 'orion.ultimoUtente';

// conferma: dopo la configurazione iniziale si resta su un riquadro con il messaggio del server
// finché la persona non preme "Entra", invece di far ricomparire il modulo d'accesso.
async function entra(data, username, avviso = '', { conferma = false } = {}) {
    const messageDiv = document.getElementById('login-message');
    if (!data || !data.userId || !data.role) {
        console.error("ERRORE CRITICO: La risposta API di login non contiene userId o userRole!", data);
        mostraVista(loginForm);
        if (messageDiv) {
            messageDiv.textContent = 'Errore: Dati utente incompleti ricevuti dal server. Contattare assistenza.';
            messageDiv.className = 'messaggio messaggio-errore';
        }
        abilitaAccesso(true);
        return;
    }
    try {
        localStorage.setItem('userId', data.userId.toString());
        localStorage.setItem('userRole', data.role);
        localStorage.setItem('userRuoli', JSON.stringify(Array.isArray(data.ruoli) && data.ruoli.length ? data.ruoli : [data.role]));
        localStorage.setItem('userPermessi', JSON.stringify(Array.isArray(data.permessi) ? data.permessi : []));
        localStorage.setItem('username', data.username || username.toLowerCase());
        // "Esci" non toglie il nome proposto, "Non sei tu?" sì.
        localStorage.setItem(ULTIMO_UTENTE, data.username || username.toLowerCase());
    } catch (storageError) {
        console.error("Errore durante il salvataggio in localStorage:", storageError);
        avviso = avviso || "Attenzione: impossibile salvare le informazioni utente. Alcune funzionalità potrebbero non essere disponibili.";
    }
    const destinazioneConfermata = conferma ? paginaChiesta() || await primaPagina(data) : null;
    if (conferma) {
        mostraVista(document.getElementById('primo-accesso-fatto'));
        document.getElementById('paf-messaggio').textContent = avviso || 'Accesso riuscito.';
        const pulsante = document.getElementById('paf-entra');
        pulsante.onclick = () => { window.location.href = destinazioneConfermata; };
        pulsante.focus();
        return;
    }
    mostraVista(loginForm);
    if (messageDiv) {
        messageDiv.textContent = avviso || 'Accesso riuscito: apro ORION…';
        messageDiv.className = avviso ? 'messaggio messaggio-avviso' : 'messaggio messaggio-ok';
    }
    const destinazione = paginaChiesta() || await primaPagina(data);
    const vaiAlCentroOperativo = () => { window.location.href = destinazione; };
    const proposta = await proponiApp(data.token, vaiAlCentroOperativo);
    if (!proposta) setTimeout(vaiAlCentroOperativo, avviso ? 4000 : 500);
}

// Solo indirizzi di questo stesso server.
function paginaChiesta() {
    const chiesta = new URLSearchParams(window.location.search).get('redirect');
    if (!chiesta || !chiesta.startsWith('/') || chiesta.startsWith('//') || chiesta.startsWith('/\\')) return null;
    try {
        const url = new URL(chiesta, window.location.origin);
        if (url.origin !== window.location.origin) return null;
        if (url.pathname === '/' || url.pathname === '/login.html' || url.pathname === '/index.html') return null;
        return url.pathname + url.search + url.hash;
    } catch { return null; }
}

async function primaPagina(data) {
    const ruoli = Array.isArray(data.ruoli) && data.ruoli.length ? data.ruoli : [data.role];
    if (ruoli.includes('admin') || ruoli.includes('esterno')) return '/centro-operativo.html';
    // Chi fa solo la radio entra direttamente in sala, con o senza emergenza.
    const soloRadio = ruoli.includes('operatore_radio') && ruoli.every(r => r === 'operatore_radio' || r === 'volontario');
    if (soloRadio) {
        const voce = await fetch('/api/branding/settings').then(r => r.json()).catch(() => ({}));
        if (String(voce.voce_enabled) === 'true') return '/sala-radio.html';
    }
    try {
        const r = await fetch('/api/emergencies/status', { headers: data.token ? { Authorization: `Bearer ${data.token}` } : {}, credentials: 'same-origin' });
        const stato = await r.json();
        if (stato?.active || stato?.emergency) return '/centro-operativo.html';
    } catch { return '/centro-operativo.html'; }
    const moduli = await fetch('/api/branding/settings').then(r => r.json()).catch(() => ({}));
    const segreteria = (() => { try { const c = moduli.segreteria_config; return (typeof c === 'string' ? JSON.parse(c) : c)?.enabled === true; } catch { return false; } })();
    if (ruoli.includes('segreteria') && segreteria) return '/admin-segreteria.html';
    if (ruoli.includes('magazziniere') && String(moduli.magazzino_enabled) === 'true') return '/magazzino.html';
    return '/profile.html';
}

function abilitaAccesso(si) {
    document.getElementById('username').disabled = !si;
    document.getElementById('password').disabled = !si;
    loginForm.querySelector('button[type=submit]').disabled = !si;
}

const VISTE = ['login-form', 'forgot-password-form', 'mfa-form', 'mfa-telefono', 'mfa-scegli', 'mfa-attiva-form', 'mfa-codici', 'primo-accesso-fatto'];
function mostraVista(vista) {
    if (vista?.id !== 'mfa-telefono') fermaAttesaTelefono();
    for (const id of VISTE) {
        const el = document.getElementById(id);
        if (!el) continue;
        const si = el === vista;
        if (id === 'login-form' || id === 'forgot-password-form') el.style.display = si ? '' : 'none';
        else el.hidden = !si;
    }
}

let sfidaMfa = null;
let usernameMfa = '';
let attesaTelefono = null;
// Metodi che la persona ha, saputi solo dopo la password giusta.
let metodiMfa = { telefono: false, app: false, riserva: true };

// L'ultimo metodo usato si ricorda su questo browser, per persona: il server non lo sa e
// accetta comunque tutti i metodi che la persona ha. Il codice di riserva non si ricorda,
// è un ripiego.
const chiaveMetodo = (username) => `orion.mfaMetodo.${String(username || '').toLowerCase()}`;
function ultimoMetodo(username) {
    try { return localStorage.getItem(chiaveMetodo(username)); } catch { return null; }
}
function ricordaMetodo(username, metodo) {
    try { localStorage.setItem(chiaveMetodo(username), metodo); } catch { /* si ripropone quello di serie */ }
}

function messaggioMfa(id, testo, errore = true) {
    const el = document.getElementById(id);
    el.textContent = testo || '';
    el.classList.toggle('errore', !!errore);
}

function tornaAllAccesso(testo) {
    sfidaMfa = null;
    fermaAttesaTelefono();
    mostraVista(loginForm);
    abilitaAccesso(true);
    document.getElementById('password').value = '';
    const messageDiv = document.getElementById('login-message');
    if (messageDiv) {
        messageDiv.textContent = testo || '';
        messageDiv.className = 'messaggio messaggio-errore';
    }
    document.getElementById('password').focus();
}

function chiediMfa(data, username) {
    sfidaMfa = data.sfida;
    // Il server rimanda lo username anche a chi è entrato con l'email.
    usernameMfa = data.username || username;
    if (data.mfa === 'attivazione') {
        OrionMfa.disegnaQr(document.getElementById('mfa-attiva-qr'), data.uri, data.segreto);
        document.getElementById('mfa-attiva-codice').value = '';
        messaggioMfa('mfa-attiva-messaggio', '');
        mostraVista(document.getElementById('mfa-attiva-form'));
        document.getElementById('mfa-attiva-codice').focus();
    } else {
        metodiMfa = { telefono: data.telefoni > 0, app: data.totp !== false, riserva: true };
        const ultimo = ultimoMetodo(usernameMfa);
        const metodo = (ultimo === 'telefono' || ultimo === 'app') && metodiMfa[ultimo] ? ultimo
            : metodiMfa.telefono ? 'telefono' : metodiMfa.app ? 'app' : 'riserva';
        usaMetodo(metodo);
    }
}

function usaMetodo(metodo) {
    if (metodo === 'telefono' && metodiMfa.telefono) return confermaSulTelefono();
    mostraCodice(metodo === 'app' && metodiMfa.app ? 'app' : 'riserva');
}

function scegliMetodo() {
    for (const b of document.querySelectorAll('#mfa-scegli [data-metodo]')) b.hidden = !metodiMfa[b.dataset.metodo];
    mostraVista(document.getElementById('mfa-scegli'));
    document.querySelector('#mfa-scegli [data-metodo]:not([hidden])')?.focus();
}

function mostraCodice(modo = 'app') {
    const campo = document.getElementById('mfa-codice');
    const app = modo === 'app';
    document.getElementById('mfa-spiega').textContent = app
        ? "Apri l'app di autenticazione sul telefono e scrivi il codice di sei cifre di ORION."
        : 'Scrivi uno dei codici di riserva (dieci caratteri). Ognuno vale una volta.';
    document.getElementById('mfa-codice-etichetta').textContent = app ? 'Codice' : 'Codice di riserva';
    campo.inputMode = app ? 'numeric' : 'text';
    campo.placeholder = app ? '123456' : 'ABCDE-FGHIJ';
    campo.value = '';
    messaggioMfa('mfa-messaggio', '');
    mostraVista(document.getElementById('mfa-form'));
    campo.focus();
}

function fermaAttesaTelefono() {
    if (attesaTelefono) clearTimeout(attesaTelefono);
    attesaTelefono = null;
}

async function confermaSulTelefono() {
    fermaAttesaTelefono();
    const numero = document.getElementById('mfa-telefono-numero');
    const diNuovo = document.getElementById('mfa-telefono-di-nuovo');
    numero.textContent = '··';
    diNuovo.hidden = true;
    messaggioMfa('mfa-telefono-messaggio', '');
    mostraVista(document.getElementById('mfa-telefono'));
    try {
        const r = await fetch('/api/accesso/telefono', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sfida: sfidaMfa })
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) {
            if (data.sfida_scaduta) return tornaAllAccesso(data.message);
            return messaggioMfa('mfa-telefono-messaggio', data.message || `Errore ${r.status}`);
        }
        numero.textContent = String(data.numero);
        attesaTelefono = setTimeout(controllaTelefono, 2000);
    } catch {
        messaggioMfa('mfa-telefono-messaggio', 'Il server non risponde. Riprova.');
        diNuovo.hidden = false;
    }
}

async function controllaTelefono() {
    attesaTelefono = null;
    if (!sfidaMfa) return;
    try {
        const r = await fetch('/api/accesso/telefono/stato', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sfida: sfidaMfa })
        });
        const data = await r.json().catch(() => ({}));
        if (r.status === 202) {
            attesaTelefono = setTimeout(controllaTelefono, 2000);
            return;
        }
        if (r.ok) {
            sfidaMfa = null;
            ricordaMetodo(usernameMfa, 'telefono');
            return entra(data, usernameMfa);
        }
        if (data.sfida_scaduta) return tornaAllAccesso(data.message);
        messaggioMfa('mfa-telefono-messaggio', data.message || `Errore ${r.status}`);
        document.getElementById('mfa-telefono-numero').textContent = '··';
        document.getElementById('mfa-telefono-di-nuovo').hidden = false;
    } catch {
        attesaTelefono = setTimeout(controllaTelefono, 4000);
    }
}

document.getElementById('mfa-telefono-di-nuovo').addEventListener('click', confermaSulTelefono);
document.querySelectorAll('[data-mfa-altro]').forEach(a => a.addEventListener('click', (e) => { e.preventDefault(); scegliMetodo(); }));
document.querySelectorAll('#mfa-scegli [data-metodo]').forEach(b => b.addEventListener('click', () => usaMetodo(b.dataset.metodo)));

async function inviaCodiceMfa(modulo, campo, idMessaggio) {
    const codice = document.getElementById(campo).value.trim();
    if (!codice) return messaggioMfa(idMessaggio, 'Scrivi il codice.');
    const pulsante = modulo.querySelector('button[type=submit]');
    pulsante.disabled = true;
    messaggioMfa(idMessaggio, '');
    try {
        const r = await fetch('/api/accesso/mfa', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sfida: sfidaMfa, codice })
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) {
            if (data.sfida_scaduta) return tornaAllAccesso(data.message);
            messaggioMfa(idMessaggio, data.message || `Errore ${r.status}`);
            document.getElementById(campo).select();
            return;
        }
        sfidaMfa = null;
        // Il server accetta i due tipi di codice nello stesso campo: conta quello usato davvero.
        if (modulo.id === 'mfa-form' && !Number.isInteger(data.codici_riserva_rimasti)) ricordaMetodo(usernameMfa, 'app');
        if (Array.isArray(data.codici_riserva) && data.codici_riserva.length) {
            OrionMfa.mostraCodici(document.getElementById('mfa-codici-contenuto'), data.codici_riserva);
            mostraVista(document.getElementById('mfa-codici'));
            document.getElementById('mfa-codici-continua').onclick = () => entra(data, usernameMfa);
            return;
        }
        let avviso = '';
        if (Number.isInteger(data.codici_riserva_rimasti) && data.codici_riserva_rimasti <= 3) {
            avviso = data.codici_riserva_rimasti === 0
                ? 'Hai usato l\'ultimo codice di riserva: creane di nuovi dal profilo, in Sicurezza.'
                : `Ti restano ${data.codici_riserva_rimasti} codici di riserva: creane di nuovi dal profilo, in Sicurezza.`;
        }
        entra(data, usernameMfa, avviso);
    } catch {
        messaggioMfa(idMessaggio, 'Il server non risponde. Riprova.');
    } finally {
        pulsante.disabled = false;
    }
}

document.getElementById('mfa-form').addEventListener('submit', (e) => {
    e.preventDefault();
    inviaCodiceMfa(e.currentTarget, 'mfa-codice', 'mfa-messaggio');
});
document.getElementById('mfa-attiva-form').addEventListener('submit', (e) => {
    e.preventDefault();
    inviaCodiceMfa(e.currentTarget, 'mfa-attiva-codice', 'mfa-attiva-messaggio');
});
document.querySelectorAll('[data-mfa-indietro]').forEach(a => a.addEventListener('click', (e) => {
    e.preventDefault();
    tornaAllAccesso('');
}));

document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const usernameInput = document.getElementById('username');
    const passwordInput = document.getElementById('password');
    const messageDiv = document.getElementById('login-message');

    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    if (messageDiv) messageDiv.textContent = '';
    abilitaAccesso(false);

    try {
        const response = await fetch('/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: username.toLowerCase(), password })
        });

        const data = await response.json().catch(e => {
            console.error("Risposta non JSON dal server:", e);
            throw new Error(response.status === 429
                ? 'Troppi tentativi in poco tempo: aspetta un quarto d\'ora e riprova.'
                : `Il server non ha risposto come doveva (errore ${response.status}): riprova fra poco.`);
        });

        if (response.ok) {
            await entra(data, username);
        } else if (data?.mfa && data?.sfida) {
            passwordInput.value = '';
            chiediMfa(data, username);
        } else {
            const errorMessage = data?.message || data?.errors?.[0]?.msg || `Errore ${response.status}`;
            console.warn("Login fallito:", errorMessage);
            if (messageDiv) {
                messageDiv.textContent = `Accesso non riuscito: ${errorMessage}`;
                messageDiv.className = 'messaggio messaggio-errore';
            }
            abilitaAccesso(true);
        }
    } catch (error) {
        console.error('Errore grave durante il login:', error);
        if (messageDiv) {
            // Senza rete il browser dice "Failed to fetch".
            messageDiv.textContent = error instanceof TypeError
                ? 'Il server non si raggiunge: controlla la connessione a internet e riprova.'
                : error.message;
            messageDiv.className = 'messaggio messaggio-errore';
        }
        abilitaAccesso(true);
    }
});

// Chi riapre l'indirizzo del sito nella stessa giornata non rifà password e verifica: la sessione
// del cookie vale ancora. Restano sul modulo solo un errore da leggere o un nome utente proposto.
(async function sessioneAncoraAperta() {
    const contenitore = document.querySelector('.login-container');
    const mostraModulo = () => contenitore?.classList.remove('controllo-sessione');
    const parametri = new URLSearchParams(location.search);
    if (parametri.has('error') || parametri.has('utente')) return mostraModulo();
    const riserva = setTimeout(mostraModulo, 4000);
    try {
        const r = await fetch('/api/me/status', { credentials: 'same-origin', signal: AbortSignal.timeout(4000) });
        if (r.ok) {
            const dati = await r.json();
            try {
                localStorage.setItem('userId', String(dati.userId));
                localStorage.setItem('userRole', dati.role);
                localStorage.setItem('userRuoli', JSON.stringify(Array.isArray(dati.ruoli) && dati.ruoli.length ? dati.ruoli : [dati.role]));
                localStorage.setItem('userPermessi', JSON.stringify(Array.isArray(dati.permessi) ? dati.permessi : []));
                localStorage.setItem('username', dati.username);
            } catch { /* le pagine li rileggono dal server */ }
            window.location.replace(paginaChiesta() || await primaPagina(dati));
            return;
        }
    } catch { /* senza risposta si mostra il modulo */ }
    clearTimeout(riserva);
    mostraModulo();
})();

(function () {
    const errore = new URLSearchParams(location.search).get('error');
    const messageDiv = document.getElementById('login-message');
    if (!messageDiv || !errore) return;
    const testi = {
        mfa_richiesta: 'Per gli amministratori serve la verifica in due passaggi: accedi di nuovo.',
        account_sospeso: 'Il tuo accesso a ORION non è più attivo. Chiedi alla segreteria.'
    };
    if (testi[errore]) {
        messageDiv.textContent = testi[errore];
        messageDiv.className = 'messaggio messaggio-errore';
    }
})();

document.addEventListener('DOMContentLoaded', async () => {
    loadLoginBranding();
    const utente = new URLSearchParams(window.location.search).get('utente');
    if (utente) {
        document.getElementById('username').value = utente;
        document.getElementById('password').focus();
        return;
    }
    let ultimo = null;
    try { ultimo = localStorage.getItem(ULTIMO_UTENTE); } catch { /* niente */ }
    if (!ultimo) return;
    const campo = document.getElementById('username');
    const nonSeiTu = document.getElementById('non-sei-tu');
    campo.value = ultimo;
    nonSeiTu.hidden = false;
    document.getElementById('password').focus();
    campo.addEventListener('input', () => { nonSeiTu.hidden = true; }, { once: true });
    document.getElementById('cambia-utente').addEventListener('click', (e) => {
        e.preventDefault();
        try {
            localStorage.removeItem(ULTIMO_UTENTE);
            // Su un computer di tanti non resta nemmeno come si è verificato chi c'era prima.
            Object.keys(localStorage).filter(k => k.startsWith('orion.mfaMetodo.')).forEach(k => localStorage.removeItem(k));
        } catch { /* niente */ }
        campo.value = '';
        nonSeiTu.hidden = true;
        campo.focus();
    });
});

if (showForgotBtn && showLoginBtn) {
    showForgotBtn.addEventListener('click', (e) => {
        e.preventDefault();
        mostraVista(forgotForm);
    });

    showLoginBtn.addEventListener('click', (e) => {
        e.preventDefault();
        mostraVista(loginForm);
    });
}

if (forgotForm) {
    forgotForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const identificativo = document.getElementById('forgot-identificativo').value.trim();
        const messageDiv = document.getElementById('forgot-message');
        const submitBtn = forgotForm.querySelector('button[type="submit"]');

        messageDiv.textContent = '';
        submitBtn.disabled = true;
        submitBtn.textContent = 'Invio in corso...';

        try {
            const response = await fetch('/api/auth/forgot-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ identificativo })
            });
            const data = await response.json();

            if (response.ok || response.status === 200) {
                messageDiv.textContent = data.message;
                messageDiv.className = 'messaggio messaggio-ok';
            } else {
                messageDiv.textContent = data.message || "Errore durante la richiesta.";
                messageDiv.className = 'messaggio messaggio-errore';
            }
        } catch (error) {
            messageDiv.textContent = "Errore di connessione al server.";
            messageDiv.className = 'messaggio messaggio-errore';
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Invia il link';
        }
    });
}

// Solo da Android (l'APK su iPhone non si installa); lo decide /api/app/offerta. Restituisce true
// se la proposta è a schermo: il passaggio al centro operativo lo fa lei.
async function proponiApp(token, continua) {
    if (!/Android/i.test(navigator.userAgent || '')) return false;
    let offerta;
    try {
        const risposta = await fetch('/api/app/offerta', { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        if (!risposta.ok) return false;
        offerta = await risposta.json();
    } catch (e) {
        return false;
    }
    if (!offerta?.disponibile || !offerta.scarica) return false;

    const chiave = `orion.appProposta.${offerta.play ? 'play' : offerta.codice ?? offerta.versione ?? ''}`;
    try {
        if (localStorage.getItem(chiave) === 'no') return false;
    } catch (e) { /* senza localStorage la si propone ogni volta */ }

    const velo = document.createElement('div');
    velo.className = 'proposta-app';
    velo.setAttribute('role', 'dialog');
    velo.setAttribute('aria-modal', 'true');
    velo.setAttribute('aria-labelledby', 'proposta-app-titolo');

    const scheda = document.createElement('div');
    scheda.className = 'proposta-app-scheda';

    const titolo = document.createElement('h3');
    titolo.id = 'proposta-app-titolo';
    titolo.textContent = "ORION per Android";

    const testo = document.createElement('p');
    testo.textContent = "Sul telefono c'è l'app: notifiche, tesserino e intervento della squadra, anche quando manca il campo. Si installa così:";
    const passi = typeof passiInstallaApp === 'function' ? passiInstallaApp('accedi', offerta.play) : null;

    const versione = document.createElement('p');
    versione.className = 'proposta-app-versione';
    versione.textContent = offerta.versione && !offerta.play ? `Versione ${offerta.versione}` : '';

    // Android accetta poi gli aggiornamenti solo con la stessa firma.
    const certificato = document.createElement('p');
    certificato.className = 'proposta-app-certificato';
    if (offerta.certificato_sha256) certificato.textContent = `Impronta del certificato (SHA-256): ${offerta.certificato_sha256}`;

    const scarica = pulsanteInstallaApp(offerta, 'button-style proposta-app-scarica', "Scarica l'app");

    const web = document.createElement('button');
    web.type = 'button';
    web.className = 'proposta-app-web';
    web.textContent = 'Continua sul web';
    web.addEventListener('click', () => {
        try { localStorage.setItem(chiave, 'no'); } catch (e) { /* pazienza */ }
        continua();
    });

    scarica.addEventListener('click', () => {
        testo.textContent = offerta.play ? 'Quando torni qui dal Play Store:' : 'Download avviato. Ora:';
        passi?.querySelectorAll('li').forEach((li, i) => li.classList.toggle('ora', i === (offerta.play ? 2 : 1)));
        if (!offerta.play) scarica.textContent = 'Scarica di nuovo';
        scarica.classList.add('button-secondary');
    });

    scheda.append(titolo, testo, ...(passi ? [passi] : []), versione, scarica, web, ...(offerta.certificato_sha256 ? [certificato] : []));
    velo.append(scheda);
    document.body.append(velo);
    scarica.focus();
    return true;
}
