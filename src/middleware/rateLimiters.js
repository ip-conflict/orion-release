import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

// Una persona collegata si conta per sé (una sala esce da un solo indirizzo), le altre
// richieste per indirizzo, IPv6 per la rete /64.
export const chiaveIndirizzo = (ip) => ipKeyGenerator(String(ip || ''), 64);

export const chiaveRichiesta = (req) =>
    req.user?.id ? `utente:${req.user.id}` : `indirizzo:${ipKeyGenerator(req.ip || '', 64)}`;

const userKeyGenerator = chiaveRichiesta;

// Il limitatore è montato su '/api/': il percorso intero sta in baseUrl + path.
const ePosizione = (req) => req.method === 'POST' && `${req.baseUrl || ''}${req.path}` === '/api/location';
// Una mappa a tutto schermo chiede decine di tasselli a ogni spostamento.
const eTassello = (req) => req.method === 'GET' && /^\/api\/mappa\/cartografia\/\d+\/\d+\/\d+$/.test(`${req.baseUrl || ''}${req.path}`);
// Il video del drone in HLS sono più richieste al secondo per chi guarda: passa dall'accesso e dal controllo di chi vede.
const ePezzoDrone = (req) => req.method === 'GET' && /^\/api\/drone\/dirette\/\d+\/hls\/[A-Za-z0-9_.-]+$/.test(`${req.baseUrl || ''}${req.path}`);
const nonContare = (req) => ePosizione(req) || eTassello(req) || ePezzoDrone(req);

// Un tetto contro un client impazzito, non contro chi lavora: in emergenza il centro
// operativo ricarica le segnalazioni a ogni evento.
export const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 1500,
    message: { message: 'Troppe richieste in poco tempo: aspetta qualche minuto e riprova.' },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: userKeyGenerator, // per persona se collegata, altrimenti per rete
    skip: nonContare
});

export const limitePerRete = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5000,
    message: { message: 'Troppe richieste da questa rete: aspetta qualche minuto e riprova.' },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `rete:${ipKeyGenerator(req.ip || '', 64)}`,
    skip: nonContare
});

export const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  // Contano solo i tentativi sbagliati: una sala che entra tutta insieme non si blocca.
  keyGenerator: (req) => `indirizzo:${ipKeyGenerator(req.ip || '', 64)}`,
  skipSuccessfulRequests: true,
  message: { message: 'Troppi tentativi sbagliati da questa rete: aspetta un quarto d\'ora e riprova.' },
  standardHeaders: true,
  legacyHeaders: false
});

// Non quello delle password: una sala piena di telefoni rifiutati perché fuori squadra bloccherebbe chi deve entrare.
// Una firma non si indovina, quindi qui basta un tetto al carico.
export const servizioLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 1000,
    keyGenerator: (req) => `rete:${ipKeyGenerator(req.ip || '', 64)}`,
    message: { message: 'Troppe richieste da questa rete: aspetta qualche minuto e riprova.' },
    standardHeaders: true,
    legacyHeaders: false
});

// Il codice di un dispositivo radio si scrive a mano, quindi è corto: chi lo copia male riprova, chi tira a indovinare no.
export const codiceDispositivoLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    keyGenerator: (req) => `codice-dispositivo:${ipKeyGenerator(req.ip || '', 64)}`,
    skipSuccessfulRequests: true,
    message: { message: 'Troppi codici sbagliati da questa rete: aspetta un quarto d\'ora e riprova.' },
    standardHeaders: true,
    legacyHeaders: false
});

// Conta solo i codici d'invito che non esistono: una sala che si iscrive insieme sbaglia spesso la password nuova, e non deve fermarsi.
export const codiceInvitoLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    keyGenerator: (req) => `codice-invito:${ipKeyGenerator(req.ip || '', 64)}`,
    skip: (req) => req.body?.codice == null,
    skipSuccessfulRequests: true,
    requestWasSuccessful: (req, res) => !res.locals.codiceInvitoSbagliato,
    message: { message: 'Troppi codici sbagliati da questa rete: aspetta un quarto d\'ora e riprova.' },
    standardHeaders: true,
    legacyHeaders: false
});

// Ogni richiesta può far partire una mail: un tetto per rete contro chi prova tanti nomi.
export const recuperoLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    keyGenerator: (req) => `recupero:${ipKeyGenerator(req.ip || '', 64)}`,
    message: { message: 'Troppe richieste di recupero da questa rete: aspetta un quarto d\'ora e riprova.' },
    standardHeaders: true,
    legacyHeaders: false
});

export const reportCreationLimiter = rateLimit({
    windowMs: 5 * 60 * 1000, 
    max: 50, // Alzato a 50 (ora è per singolo operatore, molto generoso)
    message: { message: 'Hai creato troppe segnalazioni in poco tempo: riprova fra qualche minuto.' },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: userKeyGenerator // Limita per operatore
});

export const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, 
    max: 100, // Alzato a 100 (circa 6-7 caricamenti di blocchi da 15 foto per operatore)
    message: { message: 'Hai caricato troppi file in poco tempo: riprova fra un quarto d\'ora.' },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: userKeyGenerator // Limita per operatore
});

export const adminLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: { message: 'Troppe operazioni di amministrazione in poco tempo: riprova fra un quarto d\'ora.' },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: userKeyGenerator // Limita per operatore admin
});
