import './config.js';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import logger from './logger.js';
import { mandaPaginaNegata } from './paginaNegata.js';
import { verifyJwtToken } from './authHelper.js';
import { pool } from './db.js';
import { activeEmergency } from './statoEmergenza.js';
import { esenteDaPresaVisione, versioneInformativa } from './statoInformativa.js';
import { ORDINE_RUOLI, haPermesso, mfaRichiesta, permessiDi } from './permessi.js';
import { leggiConfigSegreteria } from './configSegreteria.js';

// Elenco chiuso: a emergenza aperta segnalazioni e posizioni le legge chiunque sia collegato, e un
// dispositivo radio può restare in mano a chi non è del gruppo.
const ROTTE_DEI_DISPOSITIVI = [
    ['GET', /^\/api\/app\/contesto$/],
    ['POST', /^\/api\/voce\/token$/],
    ['GET', /^\/api\/voce\/(stato|messaggi)$/],
    ['GET', /^\/api\/voce\/messaggi\/\d+\/audio$/],
    ['POST', /^\/api\/voce\/messaggi\/\d+\/ascolto$/],
    ['POST', /^\/logout$/]
];

// Elenco chiuso anche qui: niente dati personali, documenti e uffici, e niente che faccia nascere un accesso più lungo.
const ROTTE_DI_SERVIZIO = [
    ['GET', /^\/api\/app\/contesto$/],
    ['POST', /^\/api\/voce\/token$/],
    ['GET', /^\/api\/voce\/(stato|messaggi)$/],
    ['PUT', /^\/api\/voce\/mio-stato$/],
    ['GET', /^\/api\/voce\/messaggi\/\d+\/audio$/],
    ['POST', /^\/api\/voce\/messaggi\/\d+\/ascolto$/],
    ['GET', /^\/api\/sos$/],
    ['POST', /^\/api\/sos$/],
    ['POST', /^\/api\/sos\/\d+\/(posizione|annulla)$/],
    ['POST', /^\/api\/location$/],
    ['GET', /^\/api\/reports(\/\d+)?$/],
    ['POST', /^\/api\/reports\/\d+\/(updates|images|teams\/\d+\/stato)$/],
    ['PUT', /^\/api\/reports\/\d+\/coordinates$/],
    ['GET', /^\/uploads\/[^/]+$/],
    ['PUT', /^\/api\/squadre\/\d+\/percorso$/],
    ['GET', /^\/api\/mappa\/(elementi|strade|strade\/file|cartografia)$/],
    ['GET', /^\/api\/mappa\/cartografia\/\d+\/\d+\/\d+$/],
    ['GET', /^\/api\/notifiche$/],
    ['POST', /^\/api\/notifiche\/lette$/],
    ['POST', /^\/logout$/]
];
const concessa = (rotte, req) => {
    const percorso = `${req.baseUrl || ''}${req.path}`;
    return rotte.some(([metodo, forma]) => metodo === req.method && forma.test(percorso));
};

export const GIORNI_DI_SERVIZIO = 14;
export const diServizio = (utente) => utente?.via === 'servizio';

// La sessione di servizio vale finché vale ciò che la giustifica: la chiave del telefono, un accesso completo
// recente e il posto in una squadra. Si rilegge a ogni richiesta; che l'emergenza sia aperta lo dice activeEmergency.
export const sqlServizioValido = (chiave, utente) => `(
    EXISTS (SELECT 1 FROM chiavi_servizio k WHERE k.id = ${chiave} AND k.user_id = ${utente}
               AND k.verificata_il > NOW() - INTERVAL '${GIORNI_DI_SERVIZIO} days')
    AND EXISTS (SELECT 1 FROM squadra_membri m JOIN squadre s ON s.id = m.squadra_id JOIN users mu ON mu.username = m.username
                 WHERE mu.id = ${utente} AND NOT s.coc))`;

// Una sessione si revoca per sé stessa, per il suo jti o per il token dell'impronta da cui è nata: chi
// scollega un telefono non ha in mano i token di sessione che quel telefono sta usando. Il token intero serve per
// le uscite registrate da versioni di prima; non se ne scrivono più.
export function vociRevoca(token, utente) {
    return [token, ...(utente?.jti ? [`jti:${utente.jti}`] : []), ...(Number.isInteger(utente?.rin) ? [`rinnovo:${utente.rin}`] : [])];
}

export async function revocaSessioni(voci, esecutore = pool) {
    if (voci.length) await esecutore.query('INSERT INTO revoked_tokens (token) SELECT unnest($1::text[]) ON CONFLICT DO NOTHING', [voci]);
}

// Revoca, account attivo e ruoli si rileggono a ogni richiesta: sospensioni e ruoli
// tolti valgono subito.
export async function authenticateToken(req, res, next) {
    let token = req.signedCookies['__Secure-token'];
    if (!token) {
        const authHeader = req.headers['authorization'];
        token = authHeader?.split(' ')[1];
    }

    try {
        const user = await verifyJwtToken(token);

        // Se fallisce si risponde comunque: Express 4 non lo farebbe da sé.
        let stato;
        try {
            stato = await pool.query(
                `SELECT EXISTS (SELECT 1 FROM revoked_tokens WHERE token = ANY($1::text[])) AS revocato,
                        (SELECT COALESCE(is_active, true) FROM users WHERE id = $2) AS attivo,
                        -- Nome e cognome viaggiano con la sessione perché finiscono
                        -- scritti dentro ai registri (squadre, magazzino, documenti)
                        -- e quei registri devono dire "Anna Rossi", non "rossia".
                        -- Nel token non ci sono, e leggerli qui non costa un giro
                        -- in più: è la stessa interrogazione.
                        (SELECT nome FROM users WHERE id = $2) AS nome,
                        (SELECT cognome FROM users WHERE id = $2) AS cognome,
                        -- ::text e non il tipo enumerato: senza il cast la libreria
                        -- restituisce la stringa grezza di PostgreSQL ("{admin}")
                        -- invece di un elenco, perché per i tipi definiti da noi
                        -- non sa come leggere un vettore.
                        ARRAY(SELECT ruolo::text FROM utenti_ruoli WHERE user_id = $2) AS ruoli,
                        (SELECT (EXTRACT(EPOCH FROM sessioni_valide_dal) * 1000)::bigint FROM users WHERE id = $2) AS valide_dal,
                        (SELECT temporaneo FROM users WHERE id = $2) AS temporaneo,
                        (SELECT dispositivo FROM users WHERE id = $2) AS dispositivo,
                        (SELECT presa_visione_versione FROM users WHERE id = $2) AS presa_visione,
                        -- I permessi dati in più, oltre a quelli dei ruoli (permessi.js).
                        ARRAY(SELECT permesso FROM utenti_permessi WHERE user_id = $2) AS permessi_in_piu,
                        ${sqlServizioValido('$3::int', '$2')} AS servizio_valido`,
                [vociRevoca(token, user), user.id, user.srv ?? null]
            );
        } catch (dbError) {
            logger.error('[Auth] Impossibile verificare sessione e stato account:', { error: dbError });
            return res.status(503).json({ message: 'Servizio temporaneamente non disponibile. Riprova tra poco.' });
        }

        const { revocato, attivo, ruoli, nome, cognome, valide_dal, temporaneo, dispositivo, presa_visione, permessi_in_piu, servizio_valido } = stato.rows[0];
        if (temporaneo === true && attivo === false && req.originalUrl.startsWith('/api/')) {
            res.clearCookie('__Secure-token', { path: '/' });
            return res.status(403).json({
                message: "L'accesso temporaneo è terminato: l'emergenza è chiusa o l'accesso è stato revocato.",
                sessione_terminata: true, motivo: 'accesso_temporaneo_finito'
            });
        }
        if (revocato || tokenSuperato(user, valide_dal)) {
            return res.status(401).json({ message: 'Sessione scaduta. Effettua nuovamente il login.', sessione_terminata: true });
        }
        if (attivo === null || attivo === false) {
            logger.warn(`[Auth] Sessione rifiutata per ${user.username}: account ${attivo === null ? 'eliminato' : 'sospeso'}.`);
            res.clearCookie('__Secure-token', { path: '/' });
            res.clearCookie('username', { path: '/' });
            const messaggio = 'Il tuo accesso a ORION non è più attivo. Chiedi alla segreteria.';
            // sessione_terminata distingue questo 403 da quelli che negano una sola operazione:
            // il client riporta all'accesso.
            if (req.originalUrl.startsWith('/api/')) return res.status(403).json({ message: messaggio, sessione_terminata: true, motivo: 'account_non_attivo' });
            if (req.accepts('html')) return res.redirect('/login.html?error=account_sospeso');
            return res.sendStatus(403);
        }

        if (dispositivo === true && !concessa(ROTTE_DEI_DISPOSITIVI, req)) {
            logger.warn(`[Auth] ${user.username} è un dispositivo radio: rifiutata ${req.method} ${req.path}`);
            return res.status(403).json({ message: 'Questo dispositivo fa solo da radio.', motivo: 'solo_radio' });
        }

        const servizio = diServizio(user);
        if (servizio && !(activeEmergency && servizio_valido)) {
            return res.status(401).json({ message: 'Il servizio in emergenza è finito: entra di nuovo in ORION.', sessione_terminata: true, motivo: 'servizio_finito' });
        }
        if (servizio && !concessa(ROTTE_DI_SERVIZIO, req)) {
            return res.status(403).json({ message: 'Per questa funzione entra di nuovo in ORION.', motivo: 'solo_servizio' });
        }

        const ruoliDellaPersona = (ruoli && ruoli.length > 0) ? ruoli : ruoliDi(user);
        // Senza un accesso completo nessuno porta con sé ruoli e permessi: per questo qui non serve il secondo fattore.
        const ruoliEffettivi = !servizio ? ruoliDellaPersona : ruoliDellaPersona.includes('esterno') ? ['esterno'] : ['volontario'];
        const permessi = permessiDi(ruoliEffettivi, servizio ? [] : permessi_in_piu);
        // Anche chi lo è diventato mentre era collegato, o aveva una sessione di prima
        // che la verifica fosse obbligatoria.
        if (mfaRichiesta(ruoliEffettivi, permessi) && user.mfa !== true) {
            res.clearCookie('__Secure-token', { path: '/' });
            const messaggio = 'Per il tuo ruolo serve la verifica in due passaggi: rifai l\'accesso.';
            if (req.originalUrl.startsWith('/api/')) return res.status(401).json({ message: messaggio, sessione_terminata: true, motivo: 'mfa_richiesta' });
            if (req.accepts('html')) return res.redirect('/login.html?error=mfa_richiesta&redirect=' + encodeURIComponent(req.originalUrl));
            return res.sendStatus(401);
        }
        req.user = { ...user, nome, cognome, ruoli: ruoliEffettivi, role: ruoloPrincipale(ruoliEffettivi), temporaneo: temporaneo === true, dispositivo: dispositivo === true, permessi };
        segnaAccesso(user.id);
        // Il 428 lo riconoscono l'app e il browser, che mostrano le condizioni d'uso.
        // Un dispositivo non ha nessuno che le accetti: una versione nuova spegnerebbe le radio dei mezzi. A chi è di
        // servizio si chiedono al prossimo accesso: a metà emergenza gli toglierebbero SOS e posizione.
        if (dispositivo !== true && !servizio && presa_visione !== versioneInformativa && !esenteDaPresaVisione(req.path)) {
            const messaggio = "Prima di continuare leggi e accetta le condizioni d'uso.";
            if (req.originalUrl.startsWith('/api/')) return res.status(428).json({ message: messaggio, informativa_da_vedere: true, motivo: 'informativa', versione: versioneInformativa });
            if (req.method === 'GET' && req.accepts('html')) return res.redirect('/informativa.html?redirect=' + encodeURIComponent(req.originalUrl));
            return res.status(428).json({ message: messaggio, informativa_da_vedere: true, motivo: 'informativa' });
        }
        logger.debug(`[Auth OK] Utente: ${user.username}, Ruoli: ${ruoliEffettivi.join(', ')}, Path: ${req.originalUrl}`);
        next();
    } catch (err) {
        logger.warn(`[Auth Failed] Tentativo accesso a ${req.originalUrl}: ${err.message}`);

        res.clearCookie('__Secure-token', { path: '/' });
        res.clearCookie('username', { path: '/' });

        if (req.originalUrl.startsWith('/api/')) {
            // Token assente: 401. Scaduto o non valido: 403, e sessione_terminata.
            const status = (err.name === 'MissingTokenError' || err.message.includes('not found')) ? 401 : 403;
            return res.status(status).json({ message: `Autenticazione fallita: ${err.message}`, sessione_terminata: true });
        } else if (req.accepts('html')) {
            const redirectUrl = '/login.html?redirect=' + encodeURIComponent(req.originalUrl);
            const finalUrl = (err.name !== 'MissingTokenError') ? `${redirectUrl}&error=invalid_token` : redirectUrl;
            logger.info(`[Auth Failed] Redirecting HTML request to: ${finalUrl}`);
            return res.redirect(finalUrl);
        } else {

            const status = (err.name === 'MissingTokenError' || err.message.includes('not found')) ? 401 : 403;
            return res.sendStatus(status);
        }
    }
}

// Senza far aspettare la richiesta: il web resta aperto per ore, l'app rinnova da sé.
const INTERVALLO_ACCESSO = 5 * 60 * 1000;
const ultimiAccessiScritti = new Map();

export function segnaAccesso(userId, subito = false) {
    const ora = Date.now();
    if (!subito && ora - (ultimiAccessiScritti.get(userId) || 0) < INTERVALLO_ACCESSO) return;
    ultimiAccessiScritti.set(userId, ora);
    pool.query('UPDATE users SET ultimo_accesso = NOW() WHERE id = $1', [userId])
        .catch(e => logger.warn(`[Auth] Ultimo accesso di ${userId} non registrato: ${e.message}`));
}

// users.role è il ruolo più alto (permessi.js), per elenchi e app: lo scrive solo scriviRuoli().

export function ruoloPrincipale(ruoli) {
    return ORDINE_RUOLI.find(r => ruoli.includes(r)) || 'volontario';
}

export function ruoliDi(utente) {
    if (!utente) return [];
    if (Array.isArray(utente.ruoli) && utente.ruoli.length > 0) return utente.ruoli;
    return utente.role ? [utente.role] : [];
}

export const COSTO_BCRYPT = 12;

// jwtid rende unici due accessi nello stesso secondo, che altrimenti si chiuderebbero a vicenda.
// via: 'rinnovo' segna le sessioni nate dall'impronta, che non possono crearne un'altra (sessioni.js);
// 'servizio' quelle ridotte, con in srv la chiave del telefono (sessioneServizio.js).
// telefono: la chiave con cui l'app ha appena provato chi è, per legarle il token degli avvisi.
export function emettiSessione(res, utente, ruoli, { mfa = false, via = null, telefono = null, rinnovo = null, servizio = null } = {}) {
    const ruoliUtente = (ruoli && ruoli.length > 0) ? ruoli : [utente.role];
    const principale = ruoloPrincipale(ruoliUtente);
    // ems: l'emissione al millisecondo (iat conta i secondi), per tokenSuperato.
    const token = jwt.sign({ id: utente.id, role: principale, ruoli: ruoliUtente, username: utente.username, ems: Date.now(), mfa: mfa === true, ...(via ? { via } : {}), ...(Number.isInteger(telefono) ? { tel: telefono } : {}), ...(Number.isInteger(rinnovo) ? { rin: rinnovo } : {}), ...(Number.isInteger(servizio) ? { srv: servizio } : {}) },
        process.env.JWT_SECRET, { expiresIn: '1d', algorithm: 'HS256', jwtid: crypto.randomUUID() });
    res.cookie('__Secure-token', token, {
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        maxAge: 24 * 60 * 60 * 1000,
        signed: true,
        path: '/'
    });
    segnaAccesso(utente.id, true);
    // Le pagine non lo leggono (usano localStorage): nessuno script deve poterlo vedere.
    res.cookie('username', utente.username, { httpOnly: true, secure: true, sameSite: 'strict', path: '/' });
    return { token, principale, ruoliUtente };
}

// Un registro e non un import: tempoReale.js importa già da qui, e l'import inverso farebbe un giro.
const allaChiusuraDelleSessioni = [];
export function quandoSiChiudonoLeSessioni(funzione) {
    allaChiusuraDelleSessioni.push(funzione);
}

// L'ora è quella di questo processo, lo stesso orologio che firma i token, non quella del database.
// tieniTelefoniChiave: senza, le richieste di conferma non arrivano più al telefono finché non si
// rientra dall'app. Solo dove la persona resta la stessa, mai per un account forse compromesso o chiuso.
export async function chiudiSessioni(userId, esecutore = pool, { tieniTelefoniChiave = false } = {}) {
    await esecutore.query('UPDATE users SET sessioni_valide_dal = to_timestamp($2::double precision / 1000) WHERE id = $1',
        [userId, Date.now()]);
    await esecutore.query('DELETE FROM token_rinnovo WHERE user_id = $1', [userId]);
    await esecutore.query('DELETE FROM token_voce WHERE user_id = $1', [userId]);
    await esecutore.query('DELETE FROM chiavi_servizio WHERE user_id = $1', [userId]);
    await esecutore.query(
        `DELETE FROM token_avvisi WHERE user_id = $1 AND ($2::boolean = false OR telefono_chiave_id IS NULL)`,
        [userId, tieniTelefoniChiave]);
    for (const funzione of allaChiusuraDelleSessioni) {
        try {
            await funzione(userId);
        } catch (e) {
            logger.error(`Chiusura delle sessioni di ${userId}: un passo non è riuscito:`, e);
        }
    }
}

// Senza ems si usa iat, in secondi: nel dubbio il token cade.
export function tokenSuperato(utente, valideDal) {
    if (valideDal == null) return false;
    const soglia = Number(valideDal);
    if (Number.isInteger(utente?.ems)) return utente.ems < soglia;
    return Number.isInteger(utente?.iat) && utente.iat * 1000 < soglia;
}

export function haRuolo(req, ...richiesti) {
    const ruoli = ruoliDi(req.user);
    if (ruoli.includes('admin')) return true;
    return richiesti.some(r => ruoli.includes(r));
}

export function puoVedereEmergenza(req, emergencyId) {
    if (activeEmergency && emergencyId != null && Number(emergencyId) === activeEmergency.id) return true;
    return haPermesso(req, 'emergenze.archivio');
}

export async function permessiDellaPersona(userId, ruoli, esecutore = pool) {
    const { rows } = await esecutore.query('SELECT permesso FROM utenti_permessi WHERE user_id = $1', [userId]);
    return permessiDi(ruoli, rows.map(r => r.permesso));
}

async function leggiRuoli(esecutore, userId) {
    const { rows } = await esecutore.query('SELECT ruolo FROM utenti_ruoli WHERE user_id = $1', [userId]);
    return rows.map(r => r.ruolo);
}

// Prima cancella, poi inserisce: lo richiede il vincolo sull'esterno esclusivo.
export async function scriviRuoli(client, userId, ruoli) {
    const puliti = [...new Set((ruoli || []).map(r => String(r).trim()))].filter(r => ORDINE_RUOLI.includes(r));
    if (puliti.length === 0) {
        throw { customError: true, statusCode: 400, message: 'Serve almeno un ruolo.' };
    }
    if (puliti.includes('esterno') && puliti.length > 1) {
        throw { customError: true, statusCode: 400, message: 'Il ruolo esterno non si può combinare con altri ruoli.' };
    }
    await client.query('DELETE FROM utenti_ruoli WHERE user_id = $1 AND ruolo <> ALL($2::user_role[])', [userId, puliti]);
    await client.query(
        'INSERT INTO utenti_ruoli (user_id, ruolo) SELECT $1, unnest($2::user_role[]) ON CONFLICT DO NOTHING',
        [userId, puliti]
    );
    const principale = ruoloPrincipale(puliti);
    await client.query('UPDATE users SET role = $1 WHERE id = $2', [principale, userId]);
    return { ruoli: puliti, principale };
}

const RUOLI_ASSEGNABILI = ORDINE_RUOLI;

export function validaRuoliAssegnabili(ruoli) {
    const sconosciuti = ruoli.filter(r => !RUOLI_ASSEGNABILI.includes(r));
    if (sconosciuti.length > 0) {
        return `Ruolo non valido: ${sconosciuti.join(', ')}. Scegli tra ${RUOLI_ASSEGNABILI.join(', ')}.`;
    }
    // Il vincolo del database direbbe solo "violazione di trigger".
    if (ruoli.includes('esterno') && ruoli.length > 1) {
        return 'Il ruolo esterno non si può combinare con altri ruoli.';
    }
    return null;
}

export function ruoliDaRichiesta(corpo) {
    if (Array.isArray(corpo.ruoli)) return corpo.ruoli;
    if (typeof corpo.ruoli === 'string' && corpo.ruoli.trim()) return [corpo.ruoli.trim()];
    if (corpo.role) return [corpo.role];
    return [];
}

export function nomeUtente(utente) {
    if (!utente) return null;
    const intero = `${utente.nome || ''} ${utente.cognome || ''}`.trim();
    return intero || utente.username || null;
}

export function nonEsterni(req, res, next) {
    if (!ruoliDi(req.user).includes('esterno')) return next();
    logger.warn(`[Permessi] ${req.user?.username} (esterno) ha tentato ${req.method} ${req.originalUrl}`);
    return res.status(403).json({ message: 'Gli utenti esterni non possono comporre o gestire le squadre.' });
}

export function checkAdminRole(req, res, next) {

    if (haRuolo(req, 'admin')) {
        next(); // L'utente è admin, procedi
    } else {
        logger.warn(`[Admin Auth Failed] Utente ${req.user?.username || 'sconosciuto'} (ruoli: ${ruoliDi(req.user).join(', ') || 'nessuno'}) ha tentato accesso a risorsa admin: ${req.originalUrl}`);
        if (req.originalUrl.startsWith('/api')) {
            res.status(403).json({ message: 'Accesso negato: Permessi di amministratore richiesti.' });
        } else {
            mandaPaginaNegata(res, 'Questa pagina è riservata agli amministratori.');
        }
    }
}

export async function checkSegreteriaAccess(req, res, next) {
    if (!req.user) return res.status(401).json({ message: 'Non autenticato.' });
    
    try {
        const confRes = await pool.query("SELECT setting_value FROM branding_settings WHERE setting_key = 'segreteria_config'");
        let isEnabled = false;
        if (confRes.rowCount > 0 && confRes.rows[0].setting_value) {
            isEnabled = leggiConfigSegreteria(confRes.rows[0].setting_value).enabled === true;
        }

        if (!isEnabled) {
            return res.status(403).json({ message: 'Modulo Segreteria attualmente disabilitato dalle impostazioni.' });
        }

        if (haPermesso(req, 'volontari.sanitario')) {
            next();
        } else {
            logger.warn(`[SECURITY] Accesso negato area segreteria per ${req.user.username}`);
            res.status(403).json({ message: 'Privilegi insufficienti.' });
        }
    } catch(e) {
        return res.status(500).json({ message: 'Errore verifica configurazione.' });
    }
}

export function checkOwnershipOrSegreteria(req, res, next) {
    if (!req.user) return res.status(401).json({ message: 'Non autenticato.' });

    const targetUserId = parseInt(req.params.userId || req.params.id, 10);
    
    if (isNaN(targetUserId)) {
        return res.status(400).json({ message: 'ID utente non valido.' });
    }

    if (haPermesso(req, 'volontari.sanitario') || req.user.id === targetUserId) {
        next();
    } else {
        logger.warn(`[SECURITY IDOR] L'utente ${req.user.username} ha tentato di leggere/modificare i dati medici dell'utente ID ${targetUserId}. Accesso bloccato.`);
        res.status(403).json({ message: 'Accesso negato. Non sei autorizzato a visualizzare o modificare i documenti di un altro utente.' });
    }
}

export function checkAdminOrSegreteriaRole(req, res, next) {
    if (haPermesso(req, 'volontari.anagrafica', 'volontari.sanitario')) {
        next(); 
    } else {
        logger.warn(`[Auth Failed] L'utente ${req.user?.username || 'sconosciuto'} (ruoli: ${ruoliDi(req.user).join(', ') || 'nessuno'}) ha tentato l'accesso a una risorsa admin/segreteria: ${req.originalUrl}`);
        res.status(403).json({ message: 'Accesso negato: Privilegi insufficienti.' });
    }
}
