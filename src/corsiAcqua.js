// I livelli dei fiumi informano e basta: da qui non si aprono emergenze né si chiamano volontari.

import { once } from 'events';
import logger from './logger.js';
import { pool } from './db.js';
import { registraAudit } from './audit.js';
import { checkAdminRole } from './autenticazione.js';
import { leggiElenco, leggiStazione } from './idrometriArpav.js';
import { haPermesso, sqlHaPermesso } from './permessi.js';
import { novita, valuta } from './statoCorsi.js';
import { activeEmergency } from './statoEmergenza.js';
import { DI_PARTENZA, aMonteDi, calibra, perOra } from './previsioneMonte.js';
import { avvisaClienti, notifiche } from './tempoReale.js';

const INDIRIZZO = (process.env.ORION_FIUMI_URL || 'https://meteo.arpa.veneto.it/meteo/dati_meteo/xml').replace(/\/$/, '');
const OGNI = 10 * 60 * 1000;
const ELENCO_VALIDO = 24 * 3600000;
const PESO_MASSIMO = 5 * 1024 * 1024;
const MASSIMO_STAZIONI = 30;
const ANNI_TENUTI = 2;
const ORE_DA_VALUTARE = 50;
const OGNI_CALIBRAZIONE = 24 * 3600000;
const RIGHE_PER_VOLTA = 20000;
const INSIEME = 4;
const AVVISI = ['sempre', 'emergenza', 'mai'];

const stato = { ultimoControllo: null, errore: null };
const nonCambiati = new Map();
let inCorso = null;
let elenco = null;

const emergenzaVera = () => (activeEmergency && !activeEmergency.simulazione ? activeEmergency : null);

async function impostazioni(chiavi) {
    const { rows } = await pool.query(
        'SELECT setting_key, setting_value FROM branding_settings WHERE setting_key = ANY($1::text[])', [chiavi]);
    return Object.fromEntries(rows.map(r => [r.setting_key, r.setting_value]));
}
const acceso = async () => (await impostazioni(['corsi_enabled'])).corsi_enabled === 'true';

// Restituisce null se il file non è cambiato. ARPAV scrive in ISO-8859-1.
async function scarica(nome, condizioni = {}) {
    const r = await fetch(`${INDIRIZZO}/${nome}`, { headers: condizioni, signal: AbortSignal.timeout(30000) });
    if (r.status === 304) return null;
    if (!r.ok) throw new Error(`il server di ARPAV risponde ${r.status}`);
    const pezzi = [];
    let peso = 0;
    for await (const pezzo of r.body) {
        peso += pezzo.length;
        if (peso > PESO_MASSIMO) throw new Error('il file di ARPAV è troppo grande');
        pezzi.push(pezzo);
    }
    return { testo: Buffer.concat(pezzi).toString('latin1'), etag: r.headers.get('etag'), modificato: r.headers.get('last-modified') };
}

async function catalogo() {
    if (elenco && Date.now() - elenco.letto < ELENCO_VALIDO) return elenco.stazioni;
    try {
        elenco = { letto: Date.now(), stazioni: leggiElenco((await scarica('stazioni_idro.xml')).testo) };
    } catch (e) {
        if (!elenco) throw e;
        logger.warn(`[Corsi d'acqua] Elenco delle stazioni non aggiornato: ${testoErrore(e)}`);
    }
    return elenco.stazioni;
}

const testoErrore = (e) => (e.name === 'TimeoutError' ? 'il server di ARPAV non ha risposto in tempo' : (e.cause?.code || e.message));

const conNumeri = (r) => ({
    ...r,
    attenzione: r.attenzione === null ? null : Number(r.attenzione),
    allarme: r.allarme === null ? null : Number(r.allarme)
});

async function stazioniConMisure() {
    const { rows: stazioni } = await pool.query('SELECT * FROM corsi_stazioni ORDER BY fiume, quota DESC NULLS LAST, nome');
    const { rows: modelli } = await pool.query('SELECT codice, monte, modello FROM corsi_modelli WHERE modello IS NOT NULL');
    const modelloDi = new Map(modelli.map(m => [m.codice, m]));
    const codici = new Set(stazioni.flatMap(st => [st.codice, modelloDi.get(st.codice)?.monte].filter(Boolean)));
    const { rows } = await pool.query(
        `SELECT codice, istante, livello, portata FROM corsi_misure
         WHERE codice = ANY($1::text[]) AND istante > NOW() - make_interval(hours => $2) ORDER BY istante`, [[...codici], ORE_DA_VALUTARE]);
    const perStazione = Map.groupBy(rows, r => r.codice);
    return stazioni.map(st => {
        const m = modelloDi.get(st.codice);
        return { ...conNumeri(st), misure: perStazione.get(st.codice) || [], monte: m ? { codice: m.monte, modello: m.modello, misure: perStazione.get(m.monte) || [] } : null };
    });
}

// Anche le stazioni a monte di quelle scelte: servono alla previsione, in sala non compaiono.
const daMonteDelle = (codici) => [...new Set(codici.flatMap(aMonteDi))].filter(c => !codici.includes(c));

async function livelliPerOra(codice) {
    const { rows } = await pool.query(
        `SELECT istante, livello FROM corsi_misure WHERE codice = $1 AND livello IS NOT NULL
         AND ABS(EXTRACT(EPOCH FROM istante - date_trunc('hour', istante + INTERVAL '30 minutes'))) <= 600`, [codice]);
    return perOra(rows);
}

// Una volta al giorno si rifanno i conti con lo storico: una stazione a monte si usa solo se ha dimostrato di servire.
async function calibraTutte(codici) {
    const { rows: fatte } = await pool.query('SELECT codice, calcolato_il FROM corsi_modelli');
    const recente = new Set(fatte.filter(f => Date.now() - new Date(f.calcolato_il).getTime() < OGNI_CALIBRAZIONE).map(f => f.codice));
    for (const codice of codici.filter(c => aMonteDi(c).length && !recente.has(c))) {
        const valle = await livelliPerOra(codice);
        let scelto = null, piene = 0, bocciata = false;
        const partenza = DI_PARTENZA[codice];
        for (const monte of aMonteDi(codice)) {
            const esito = calibra(valle, await livelliPerOra(monte));
            piene = Math.max(piene, esito.piene);
            if (esito.bocciato && monte === partenza?.da) bocciata = true;
            if (esito.modello && !(scelto?.guadagno >= esito.guadagno)) scelto = { monte, ...esito };
        }
        if (!scelto && partenza && !bocciata) scelto = { monte: partenza.da, modello: { ore: partenza.ore, rapporti: partenza.rapporti } };
        await pool.query(
            `INSERT INTO corsi_modelli (codice, monte, modello, piene, calcolato_il) VALUES ($1, $2, $3, $4, NOW())
             ON CONFLICT (codice) DO UPDATE SET monte = EXCLUDED.monte, modello = EXCLUDED.modello, piene = EXCLUDED.piene, calcolato_il = NOW()`,
            [codice, scelto?.monte ?? null, scelto ? JSON.stringify(scelto.modello) : null, piene]);
    }
}

async function leggiUna(st) {
    const prima = nonCambiati.get(st.codice);
    const file = await scarica(`${st.codice.padStart(4, '0')}.xml`, {
        ...(prima?.etag ? { 'If-None-Match': prima.etag } : {}),
        ...(prima?.modificato ? { 'If-Modified-Since': prima.modificato } : {})
    });
    if (!file) return;
    const { misure, soglie, ogniMinuti } = leggiStazione(file.testo, st.codice);
    await pool.query('UPDATE corsi_stazioni SET soglie_fonte = $2, ogni_minuti = $3 WHERE codice = $1', [st.codice, JSON.stringify(soglie), ogniMinuti]);
    await pool.query(
        `INSERT INTO corsi_misure (codice, istante, livello, portata)
         SELECT $1, * FROM unnest($2::timestamptz[], $3::numeric[], $4::numeric[])
         ON CONFLICT (codice, istante) DO UPDATE SET livello = EXCLUDED.livello, portata = EXCLUDED.portata
         WHERE (corsi_misure.livello, corsi_misure.portata) IS DISTINCT FROM (EXCLUDED.livello, EXCLUDED.portata)`,
        [st.codice, misure.map(m => m.istante), misure.map(m => m.livello), misure.map(m => m.portata)]);
    // Solo a misure salvate: altrimenti un salvataggio fallito non si rileggerebbe fino al file dopo.
    nonCambiati.set(st.codice, { etag: file.etag, modificato: file.modificato });
}

const metri = (n) => `${Number(n).toFixed(2).replace('.', ',')} m`;
const ora = (d) => new Date(d).toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' });
const COSA = { attenzione: 'sopra attenzione', allarme: 'in allarme', salita: 'in salita rapida', salto: 'dato da verificare', rientro: 'rientrato sotto attenzione' };

function perche(st, v) {
    const grado = v.grado_confermato, l = st.soglie_fonte?.livello, p = st.soglie_fonte?.portata;
    const vostra = grado === 2 ? st.allarme : st.attenzione;
    if (vostra !== null && v.livello >= vostra) return `soglia vostra ${metri(vostra)}`;
    if (l && v.livello >= l[grado - 1]) return `soglia ARPAV ${metri(l[grado - 1])}`;
    if (p && v.portata !== null && v.portata >= p[grado - 1]) return `portata ${Math.round(v.portata)} m³/s, soglia della Regione ${p[grado - 1]}`;
    return null;
}

function frase(st, v, tipo) {
    const dettagli = [
        tipo === 'salita' ? `+${v.salita_cm} cm in un'ora` : null,
        tipo === 'attenzione' || tipo === 'allarme' ? perche(st, v) : null,
        tipo !== 'salto' && v.salto_il ? 'salto improvviso, dato da verificare' : null
    ].filter(Boolean);
    return `${st.nome} ${metri(v.livello)} alle ${ora(v.istante)}${dettagli.length ? ` (${dettagli.join('; ')})` : ''}`;
}

const titoloDi = (gruppo, tipo) => (gruppo.length === 1
    ? `${gruppo[0].st.nome}: ${COSA[tipo]}`
    : `${gruppo[0].st.fiume} ${COSA[tipo]} in ${gruppo.length} stazioni`);

async function avvisaChiCoordina(avvisi) {
    if (!avvisi.length) return;
    const chi = sqlHaPermesso('emergenze.apertura', 1);
    const { rows } = await pool.query(
        `SELECT u.id FROM users u WHERE COALESCE(u.is_active, true) = true AND u.eliminato_il IS NULL AND ${chi.condizione}`, chi.parametri);
    for (const { gruppo, tipo } of avvisi) {
        const testo = `${gruppo.map(({ st, v }) => frase(st, v, tipo)).join('. ')}. Dati ARPAV non convalidati.`;
        const chiave = `corsi:${tipo}:${gruppo.map(({ st, v }) => `${st.id}-${v.istante.getTime()}`).join(':')}`;
        for (const { id } of rows) {
            await notifiche.notifica(id, {
                tipo: 'corsi_acqua', titolo: titoloDi(gruppo, tipo), testo, chiave, oreValidita: 12,
                riferimento: { tipo: 'corso_acqua', id: gruppo[0].st.id }
            });
        }
    }
}

async function scriviNelDiario(emergenza, testo) {
    const { rows: [voce] } = await pool.query(
        `INSERT INTO diario_sala (emergency_id, testo, autore_id, autore_nome)
         VALUES ($1, $2, NULL, 'ORION') RETURNING id, testo, autore_nome, creata_il`, [emergenza.id, testo]);
    avvisaClienti('nota_sala', { emergency_id: emergenza.id, voce });
}

const nelDiario = (gruppo, tipo) => `Corsi d'acqua, ${titoloDi(gruppo, tipo)}. ${gruppo.map(({ st, v }) => frase(st, v, tipo)).join('. ')}. Dati ARPAV non convalidati.`;

async function valutaTutte() {
    const emergenza = emergenzaVera();
    const gruppi = new Map();
    for (const st of await stazioniConMisure()) {
        const v = valuta(st.misure, st);
        // Fuori emergenza non si tiene memoria: all'apertura, un fiume già alto è una notizia.
        const zitta = st.avvisi === 'emergenza' && !emergenza;
        const { fatti, avvisato } = zitta ? { fatti: [], avvisato: {} } : novita(v, st);
        if (JSON.stringify(avvisato) !== JSON.stringify(st.avvisato)) {
            await pool.query('UPDATE corsi_stazioni SET avvisato = $2 WHERE id = $1', [st.id, JSON.stringify(avvisato)]);
        }
        const conSoglia = fatti.some(f => f === 'attenzione' || f === 'allarme');
        for (const tipo of fatti) {
            if (tipo === 'salto' && conSoglia) continue;
            const chiave = `${tipo}:${st.fiume}`;
            if (!gruppi.has(chiave)) gruppi.set(chiave, { tipo, gruppo: [] });
            gruppi.get(chiave).gruppo.push({ st, v });
        }
    }
    const tutti = [...gruppi.values()];
    if (emergenza) for (const { gruppo, tipo } of tutti) await scriviNelDiario(emergenza, nelDiario(gruppo, tipo));
    await avvisaChiCoordina(tutti.filter(g => g.tipo !== 'rientro')
        .map(g => ({ ...g, gruppo: g.gruppo.filter(({ st }) => st.avvisi !== 'mai') })).filter(g => g.gruppo.length));
}

// Non lancia: l'esito finisce in stato.
export function controlla() {
    if (!inCorso) inCorso = controllaDavvero().finally(() => { inCorso = null; });
    return inCorso;
}

async function controllaDavvero() {
    try {
        if (!await acceso()) return statoPubblico();
        const { rows: stazioni } = await pool.query('SELECT codice FROM corsi_stazioni ORDER BY id');
        if (!stazioni.length) return statoPubblico();
        const errori = [], codici = stazioni.map(st => st.codice), aMonte = new Set(daMonteDelle(codici));
        const daLeggere = [...codici, ...aMonte];
        await Promise.all(Array.from({ length: INSIEME }, async () => {
            for (let codice = daLeggere.shift(); codice; codice = daLeggere.shift()) {
                // Una stazione a monte che non si legge toglie solo la previsione: non è un guasto da mostrare in sala.
                await leggiUna({ codice }).catch(e => (aMonte.has(codice) ? logger.debug(`[Corsi d'acqua] ${codice}, a monte, non letta: ${testoErrore(e)}`) : errori.push(testoErrore(e))));
            }
        }));
        await calibraTutte(codici).catch(e => logger.error("[Corsi d'acqua] Previsioni da monte non ricalcolate:", e));
        await valutaTutte();
        await pool.query('DELETE FROM corsi_misure WHERE istante < NOW() - make_interval(years => $1)', [ANNI_TENUTI]);
        stato.ultimoControllo = new Date();
        segnaErrore(errori.length ? `${errori.length} stazioni su ${stazioni.length} non lette: ${errori[0]}` : null);
        avvisaClienti('corsi_aggiornati', {});
    } catch (e) {
        segnaErrore(testoErrore(e));
    }
    return statoPubblico();
}

// Una rete che manca non riempie il log: si dice una volta finché dura.
function segnaErrore(messaggio) {
    if (messaggio && messaggio !== stato.errore) logger.warn(`[Corsi d'acqua] ${messaggio}`);
    stato.errore = messaggio;
}

const statoPubblico = () => ({ ultimo_controllo: stato.ultimoControllo, errore: stato.errore });

export async function annotaCorsiAllApertura() {
    try {
        const emergenza = emergenzaVera();
        if (!emergenza || !await acceso()) return;
        const sopra = (await stazioniConMisure()).filter(st => st.avvisi !== 'emergenza')
            .map(st => ({ st, v: valuta(st.misure, st) })).filter(({ v }) => v.grado_confermato > 0);
        for (const [grado, tipo] of [[2, 'allarme'], [1, 'attenzione']]) {
            const gruppi = Map.groupBy(sopra.filter(({ v }) => v.grado_confermato === grado), ({ st }) => st.fiume);
            for (const gruppo of gruppi.values()) await scriviNelDiario(emergenza, nelDiario(gruppo, tipo));
        }
        await controlla();
    } catch (e) {
        logger.error("[Corsi d'acqua] Livelli non annotati all'apertura dell'emergenza:", e);
    }
}

export function avviaCorsiAcqua() {
    setTimeout(() => controlla(), 45 * 1000);
    setInterval(() => controlla(), OGNI);
}

const metriOVuoto = (v) => (v === null || v === undefined || v === '' ? null : typeof v === 'number' ? v : NaN);

function stazioneValida(s, note) {
    if (!s || typeof s !== 'object' || typeof s.codice !== 'string' || !note.has(s.codice)) return { errore: "Una delle stazioni non è fra quelle dell'elenco di ARPAV." };
    const fonte = note.get(s.codice);
    const nome = typeof s.nome === 'string' ? s.nome.trim() : '';
    if (nome.length > 60) return { errore: `${fonte.nome}: il nome in sala arriva al massimo a 60 caratteri.` };
    const attenzione = metriOVuoto(s.attenzione), allarme = metriOVuoto(s.allarme);
    for (const n of [attenzione, allarme]) {
        if (n !== null && !(n >= -50 && n <= 50)) return { errore: `${fonte.nome}: le soglie sono metri, fra -50 e 50.` };
    }
    if (attenzione !== null && allarme !== null && allarme <= attenzione) return { errore: `${fonte.nome}: la soglia di allarme deve essere più alta di quella di attenzione.` };
    const salita = s.salita_cm ?? null;
    if (salita !== null && !(Number.isInteger(salita) && salita >= 5 && salita <= 500)) return { errore: `${fonte.nome}: la salita rapida va da 5 a 500 cm in un'ora.` };
    if (!AVVISI.includes(s.avvisi)) return { errore: `${fonte.nome}: scelta degli avvisi non valida.` };
    return { valore: { ...fonte, nome: nome || fonte.nome, attenzione, allarme, salita_cm: salita, avvisi: s.avvisi, nome_fonte: fonte.nome } };
}

async function salvaStazioni(valori, origine) {
    const cliente = await pool.connect();
    try {
        await cliente.query('BEGIN');
        await cliente.query('DELETE FROM corsi_stazioni WHERE codice <> ALL($1::text[])', [valori.map(v => v.codice)]);
        for (const v of valori) {
            // Cambiate le soglie, quello che si era già detto non vale più.
            await cliente.query(
                `INSERT INTO corsi_stazioni AS c (codice, nome_fonte, fiume, comune, lat, lon, quota, nome, attenzione, allarme, salita_cm, avvisi)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
                 ON CONFLICT (codice) DO UPDATE SET nome_fonte = EXCLUDED.nome_fonte, fiume = EXCLUDED.fiume, comune = EXCLUDED.comune,
                     lat = EXCLUDED.lat, lon = EXCLUDED.lon, quota = EXCLUDED.quota, nome = EXCLUDED.nome, attenzione = EXCLUDED.attenzione,
                     allarme = EXCLUDED.allarme, salita_cm = EXCLUDED.salita_cm, avvisi = EXCLUDED.avvisi,
                     avvisato = CASE WHEN (c.attenzione, c.allarme) IS DISTINCT FROM (EXCLUDED.attenzione, EXCLUDED.allarme)
                         THEN c.avvisato - 'grado' - 'dal' - 'per_portata' ELSE c.avvisato END
                         || CASE WHEN c.avvisato ? 'salto_il' THEN jsonb_build_object('salto_rivisto', c.avvisato->'salto_il') ELSE '{}'::jsonb END`,
                [v.codice, v.nome_fonte, v.fiume, v.comune, v.lat, v.lon, v.quota, v.nome, v.attenzione, v.allarme, v.salita_cm, v.avvisi]);
        }
        await cliente.query(
            `INSERT INTO branding_settings (setting_key, setting_value, updated_at) VALUES ('corsi_soglie_origine', $1, NOW())
             ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = NOW()`, [origine]);
        await cliente.query('COMMIT');
    } catch (e) {
        await cliente.query('ROLLBACK');
        throw e;
    } finally {
        cliente.release();
    }
    nonCambiati.clear();
}

async function perImpostazioni() {
    const s = await impostazioni(['corsi_enabled', 'corsi_soglie_origine', 'allerta_regione', 'allerta_comune', 'map_center_lat', 'map_center_lon']);
    const lat = parseFloat(s.map_center_lat), lon = parseFloat(s.map_center_lon);
    const { rows } = await pool.query(
        `SELECT s.codice, s.nome, s.attenzione, s.allarme, s.salita_cm, s.avvisi, s.soglie_fonte, s.avvisato, m.monte AS previsione_da, COALESCE(m.piene, 0) AS piene
         FROM corsi_stazioni s LEFT JOIN corsi_modelli m ON m.codice = s.codice ORDER BY s.fiume, s.quota DESC NULLS LAST, s.nome`);
    const { rows: [storico] } = await pool.query('SELECT MIN(istante) AS dal FROM corsi_misure');
    return {
        attivo: s.corsi_enabled === 'true',
        comune: s.allerta_regione === 'veneto' ? (s.allerta_comune || '').trim() || null : null,
        centro: Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null,
        soglie_origine: s.corsi_soglie_origine || '',
        massimo: MASSIMO_STAZIONI,
        storico_dal: storico.dal,
        scelte: rows.map(({ avvisato, ...r }) => ({ ...conNumeri(r), a_monte: aMonteDi(r.codice), salto_il: avvisato.salto_il && avvisato.salto_il !== avvisato.salto_rivisto ? new Date(avvisato.salto_il) : null })),
        stato: statoPubblico()
    };
}

export function registraRotteCorsiAcqua(app) {
    const conErrori = (f) => async (req, res) => {
        try {
            await f(req, res);
        } catch (e) {
            logger.error(`Errore ${req.method} ${req.path}:`, e);
            if (!res.headersSent) res.status(500).json({ message: "Corsi d'acqua non disponibili." });
        }
    };

    app.get('/api/corsi-acqua', conErrori(async (req, res) => {
        const s = await impostazioni(['corsi_enabled', 'corsi_soglie_origine']);
        if (s.corsi_enabled !== 'true') return res.json({ attivo: false });
        const avvisabile = haPermesso(req, 'emergenze.apertura');
        const emergenza = emergenzaVera();
        const nomi = new Map((await catalogo().catch(() => [])).map(c => [c.codice, c.nome]));
        const daQuando = Date.now() - 12 * 3600000;
        const stazioni = (await stazioniConMisure()).map(st => {
            const { grado_confermato: _c, grado_con_margine: _m, salita_cm: _s, solo_portata: _p, previsione, ...v } = valuta(st.misure, st);
            const suona = st.avvisi === 'sempre' || (st.avvisi === 'emergenza' && emergenza);
            return {
                id: st.id, nome: st.nome, nome_fonte: st.nome_fonte, fiume: st.fiume, comune: st.comune, lat: st.lat, lon: st.lon,
                attenzione: st.attenzione, allarme: st.allarme, soglie_fonte: st.soglie_fonte, ...v,
                salto_il: v.salto_il ? new Date(v.salto_il) : null,
                previsione: previsione ? { fra_un_ora: previsione.livelli[0], fra_due_ore: previsione.livelli[1], da: nomi.get(st.monte.codice) || st.monte.codice } : null,
                andamento: st.misure.filter(m => m.livello !== null && new Date(m.istante) > daQuando).map(m => [new Date(m.istante).getTime(), Number(m.livello)]),
                da_avvisare: avvisabile && suona && st.avvisato.grado && v.stato !== 'ferma' ? { grado: st.avvisato.grado, dal: st.avvisato.dal } : null
            };
        });
        res.json({ attivo: true, soglie_origine: s.corsi_soglie_origine || null, stato: statoPubblico(), stazioni });
    }));

    app.get('/api/corsi-acqua/stazioni/:id/misure', conErrori(async (req, res) => {
        if (!/^\d{1,9}$/.test(req.params.id)) return res.status(400).json({ message: 'Stazione non valida.' });
        const { rows } = await pool.query(
            `SELECT m.istante, m.livello::float8 AS livello, m.portata::float8 AS portata FROM corsi_misure m JOIN corsi_stazioni s ON s.codice = m.codice
             WHERE s.id = $1 AND m.istante > NOW() - INTERVAL '48 hours' ORDER BY m.istante`, [Number(req.params.id)]);
        res.json({ misure: rows });
    }));

    app.get('/api/corsi-acqua/impostazioni', checkAdminRole, conErrori(async (req, res) => {
        res.json(await perImpostazioni());
    }));

    app.get('/api/corsi-acqua/storico.csv', checkAdminRole, conErrori(async (req, res) => {
        res.set('Content-Type', 'text/csv; charset=utf-8');
        res.set('Content-Disposition', 'attachment; filename="corsi-acqua-storico.csv"');
        res.write('codice;istante;livello_m;portata_m3s\r\n');
        // A pezzi: due anni di trenta stazioni sono milioni di righe.
        let da = ['', new Date(0)];
        while (!res.destroyed) {
            const { rows } = await pool.query(
                `SELECT codice, istante, livello, portata FROM corsi_misure WHERE (codice, istante) > ($1, $2)
                 ORDER BY codice, istante LIMIT $3`, [...da, RIGHE_PER_VOLTA]);
            if (rows.length && !res.write(rows.map(r => `${r.codice};${new Date(r.istante).toISOString()};${r.livello ?? ''};${r.portata ?? ''}\r\n`).join(''))) {
                await Promise.race([once(res, 'drain'), once(res, 'close')]);
            }
            if (rows.length < RIGHE_PER_VOLTA) break;
            da = [rows.at(-1).codice, rows.at(-1).istante];
        }
        res.end();
    }));

    app.get('/api/corsi-acqua/catalogo', checkAdminRole, conErrori(async (req, res) => {
        try {
            res.json({ stazioni: await catalogo() });
        } catch (e) {
            res.status(502).json({ message: `Elenco delle stazioni non letto: ${testoErrore(e)}.` });
        }
    }));

    app.put('/api/corsi-acqua/stazioni', checkAdminRole, conErrori(async (req, res) => {
        const { stazioni, soglie_origine: origine = '' } = req.body || {};
        if (!Array.isArray(stazioni)) return res.status(400).json({ message: 'Manca l\'elenco delle stazioni.' });
        if (stazioni.length > MASSIMO_STAZIONI) return res.status(400).json({ message: `Si possono scegliere al massimo ${MASSIMO_STAZIONI} stazioni.` });
        if (typeof origine !== 'string' || origine.length > 200) return res.status(400).json({ message: 'Da dove vengono le soglie: al massimo 200 caratteri.' });
        // Le già scelte si modificano anche con ARPAV irraggiungibile.
        const { rows: gia } = await pool.query('SELECT codice, nome_fonte AS nome, fiume, comune, lat, lon, quota FROM corsi_stazioni');
        const note = new Map(gia.map(r => [r.codice, r]));
        try {
            for (const s of await catalogo()) note.set(s.codice, s);
        } catch (e) {
            if (stazioni.some(s => !note.has(s?.codice))) return res.status(502).json({ message: `Elenco delle stazioni non letto: ${testoErrore(e)}.` });
        }
        const valori = [];
        for (const s of stazioni) {
            const { valore, errore } = stazioneValida(s, note);
            if (errore) return res.status(400).json({ message: errore });
            if (valori.some(v => v.codice === valore.codice)) return res.status(400).json({ message: `${valore.nome_fonte} compare due volte.` });
            valori.push(valore);
        }
        // Un giro già partito scriverebbe misure e avvisi con le soglie di prima.
        await inCorso;
        await salvaStazioni(valori, origine.trim());
        registraAudit(req, 'corsi_acqua.stazioni', {
            tipo: 'corsi_acqua', dettagli: { origine: origine.trim(), stazioni: valori.map(v => ({ codice: v.codice, nome: v.nome, attenzione: v.attenzione, allarme: v.allarme, salita_cm: v.salita_cm, avvisi: v.avvisi })) }
        });
        await controlla();
        avvisaClienti('corsi_aggiornati', {});
        res.json(await perImpostazioni());
    }));

    app.post('/api/corsi-acqua/controlla', checkAdminRole, conErrori(async (req, res) => {
        res.json(await controlla());
    }));
}
