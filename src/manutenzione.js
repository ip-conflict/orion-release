// Il ripristino è una transazione sola; prima di toccare qualcosa si fa un backup
// di sicurezza, e se non riesce ci si ferma; niente richiede root.

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { applicaMigrazioniMancanti, modificheDaAnnullare } from './migrazioni.js';
import { fetchEsterno, controllaIndirizzo } from './indirizziEsterni.js';
import { leggiNomeBackup, nomeDaScaricare } from './nomiBackup.js';
import { ripristinaDatabase as ripristinaDatabaseCon, verificaArchivio } from './ripristinoDb.js';
import { MODELLI } from './voceTrascrizione.js';
import { droneConfigurato } from './drone.js';
import { problemaDrive } from './drive.js';
import { confermaPassword } from './passwordDiConferma.js';
import { fotografaAccessi, sistemaAccessi } from './accessiRipristino.js';
import { cifraBackup, cifraturaPronta, contaFileInChiaro, statoCifratura } from './cifratura.js';

const SENZA_CHIAVE = 'Manca la chiave dei dati e un backup in chiaro non si scrive: inserisci prima la chiave di recupero dal riquadro Cifratura.';

// Qualunque altro carattere è un tentativo di uscire dalla cartella.
const NOME_BACKUP_VALIDO = /^[A-Za-z0-9._-]+\.sql\.gz$/;

// Un "sei sicuro?" con due pulsanti lo si clicca per abitudine.
const PAROLA_CONFERMA = 'RIPRISTINA';

// La versione di scripts/docker/orion-agente.sh che questa versione di ORION si aspetta: l'agente
// sta sull'host e non si aggiorna con l'immagine.
const AGENTE_ATTESO = 4;
const INSTALLA_AGENTE = 'sudo scripts/docker/prepara-host.sh';

export function registraRotteManutenzione(app, ctx) {
    const {
        pool, logger, registraAudit, soloAdmin,
        eseguiBackup, cartellaApp, cartellaCron, cartellaFile,
        connessioneDb, cartellaDati, versioneInstallata,
        impostaManutenzione, avvisaClienti, caricaArchivio,
        emergenzaAttiva = () => null, notificaA = null, inviaEmail = null, cartellaAgente = null
    } = ctx;

    // L'applicazione si riavvia subito dopo il ripristino: l'esito non può restare in memoria.
    const FILE_ESITO = path.join(cartellaApp, 'ultimo-ripristino.json');

    // Il codice sta nell'immagine: aggiornamenti e ritorni li esegue l'agente sull'host
    // (scripts/docker/orion-agente.sh), qui si scrive solo la richiesta.
    const agente = cartellaAgente ? {
        richiesta: path.join(cartellaAgente, 'richieste', 'richiesta'),
        visto: path.join(cartellaAgente, 'richieste', 'visto'),
        stato: path.join(cartellaAgente, 'stato', 'agente.json'),
        operazione: path.join(cartellaAgente, 'stato', 'operazione.json'),
        versioni: path.join(cartellaAgente, 'stato', 'versioni.json'),
        disco: path.join(cartellaAgente, 'stato', 'disco.json')
    } : null;
    // Docker riavvia il container quando il processo esce; fuori dai container (sviluppo) no.
    const riavvioAutomatico = () => !!agente;

    let operazione = null; // { tipo, iniziata, passi: [], finita, esito, messaggio }

    function iniziaOperazione(tipo) {
        if (operazione && !operazione.finita) return null;
        operazione = { tipo, iniziata: new Date().toISOString(), passi: [], finita: false, esito: null, messaggio: null };
        return operazione;
    }

    function passo(testo, stato = 'corso') {
        if (!operazione) return;
        operazione.passi.push({ testo, stato, quando: new Date().toISOString() });
        logger.info(`[Manutenzione] ${testo}`);
    }

    function ultimoPasso(stato) {
        if (operazione?.passi.length) operazione.passi[operazione.passi.length - 1].stato = stato;
    }

    function chiudiOperazione(esito, messaggio) {
        if (!operazione) return;
        operazione.finita = true;
        operazione.esito = esito;
        operazione.messaggio = messaggio;
        operazione.conclusa = new Date().toISOString();
        try {
            fs.writeFileSync(FILE_ESITO, JSON.stringify(operazione, null, 2));
        } catch (e) {
            logger.error('[Manutenzione] Esito non salvato su file:', { error: e.message });
        }
    }

    const leggiJson = async (percorso) => {
        try {
            return JSON.parse(await fs.promises.readFile(percorso, 'utf8'));
        } catch {
            return null;
        }
    };

    // L'agente si fa vivo ogni minuto.
    async function statoAgente() {
        const letto = await leggiJson(agente.stato);
        const vivo = !!letto?.visto_il && Date.now() - new Date(letto.visto_il).getTime() < 3 * 60000;
        return { vivo, politica: letto?.politica || null, versione: Number(letto?.agente) || 1, sa: letto?.sa || ['aggiornamento', 'ritorno'], memoria: letto?.memoria || null };
    }

    const VALORE_RICHIESTA = /^[0-9A-Za-z._+-]{0,80}$/;
    async function chiediAllAgente(campi) {
        const id = crypto.randomBytes(8).toString('hex');
        const righe = Object.entries({ id, ...campi }).map(([chiave, valore]) => {
            if (!VALORE_RICHIESTA.test(String(valore))) throw new Error(`Valore non ammesso per ${chiave}.`);
            return `${chiave}=${valore}`;
        });
        const temporaneo = `${agente.richiesta}.${process.pid}.tmp`;
        await fs.promises.writeFile(temporaneo, righe.join('\n') + '\n', { mode: 0o640 });
        await fs.promises.rename(temporaneo, agente.richiesta);
        return id;
    }

    // L'operazione in memoria finisce quando la dichiara finita l'agente; se l'agente sparisce
    // prima di prendere la richiesta, la si chiude per non bloccare la pagina.
    async function operazioneDellAgente() {
        if (!agente) return null;
        const letta = await leggiJson(agente.operazione);
        if (operazione?.id) {
            if (letta?.id === operazione.id) {
                if (letta.finita) operazione = null;
                return letta;
            }
            const inAttesa = Date.now() - new Date(operazione.iniziata).getTime();
            if (inAttesa > 10 * 60000 && !(await statoAgente()).vivo) {
                await fs.promises.rm(agente.richiesta, { force: true }).catch(() => {});
                ultimoPasso('errore');
                operazione.finita = true;
                operazione.esito = 'errore';
                operazione.messaggio = 'L\'agente del server non ha preso la richiesta: non è cambiato niente. Avvisa chi gestisce il server.';
                const chiusa = operazione;
                operazione = null;
                return chiusa;
            }
            return operazione;
        }
        if (!letta?.id) return null;
        const visto = (await fs.promises.readFile(agente.visto, 'utf8').catch(() => '')).trim();
        return letta.id === visto ? null : letta;
    }

    // Quelli di cron li scrive root: si leggono e si ripristinano, non si cancellano.
    const CARTELLE = [
        { chiave: 'app', percorso: cartellaApp, etichetta: 'Applicazione', cancellabile: true },
        { chiave: 'notte', percorso: cartellaCron, etichetta: 'Backup notturno', cancellabile: false }
    ];

    async function elencoBackup() {
        const elenco = [];
        for (const cartella of CARTELLE) {
            let nomi = [];
            try {
                nomi = await fs.promises.readdir(cartella.percorso);
            } catch {
                continue; // cartella assente o non leggibile: semplicemente non ha backup
            }
            for (const nome of nomi) {
                if (!NOME_BACKUP_VALIDO.test(nome)) continue;
                try {
                    const info = await fs.promises.stat(path.join(cartella.percorso, nome));
                    if (!info.isFile()) continue;
                    elenco.push({
                        nome,
                        cartella: cartella.chiave,
                        origine: cartella.etichetta,
                        cancellabile: cartella.cancellabile,
                        dimensione: info.size,
                        quando: info.mtime.toISOString(),
                        motivo: descriviMotivo(nome)
                    });
                } catch { /* file sparito fra readdir e stat */ }
            }
        }
        return elenco.sort((a, b) => b.quando.localeCompare(a.quando));
    }

    function descriviMotivo(nome) {
        const motivo = leggiNomeBackup(nome)?.motivo;
        if (!motivo) return null;
        const tradotti = {
            notte: 'notturno',
            caricato: 'caricato da un file',
            'pre-ritorno': 'prima di tornare a una versione precedente',
            recupero: 'recupero dopo un fermo',
            manuale: 'richiesto a mano',
            'pre-ripristino': 'prima di un ripristino',
            'pre-aggiornamento': 'prima di un aggiornamento'
        };
        if (tradotti[motivo]) return tradotti[motivo];
        if (motivo.startsWith('emergenza-')) return `chiusura emergenza ${motivo.slice(10).replace(/_/g, ' ')}`;
        return motivo.replace(/_/g, ' ');
    }

    function risolviBackup(nomeCartella, nomeFile) {
        if (!NOME_BACKUP_VALIDO.test(nomeFile || '')) return null;
        const cartella = CARTELLE.find(c => c.chiave === nomeCartella);
        if (!cartella) return null;
        const percorso = path.resolve(cartella.percorso, nomeFile);
        // Cintura e bretelle: anche con il nome già filtrato, il file deve
        // stare dentro la cartella dichiarata.
        if (!percorso.startsWith(path.resolve(cartella.percorso) + path.sep)) return null;
        return { cartella, percorso };
    }

    const ripristinaDatabase = (percorso) => ripristinaDatabaseCon(percorso, connessioneDb);

    // La copia dei file è quella dell'ultima notte, non del giorno del dump.
    async function ripristinaFileCaricati() {
        const origine = cartellaFile;
        const copiate = [];
        for (const nome of ['uploads', 'protected_uploads']) {
            const da = path.join(origine, nome);
            if (!fs.existsSync(da)) continue;
            const a = path.join(cartellaDati, nome);
            await fs.promises.cp(da, a, { recursive: true, force: true });
            copiate.push(nome);
        }
        return copiate;
    }

    async function dataCopiaFile() {
        try {
            let piuRecente = 0;
            for (const nome of ['uploads', 'protected_uploads']) {
                const percorso = path.join(cartellaFile, nome);
                const info = await fs.promises.stat(percorso).catch(() => null);
                if (info && info.mtimeMs > piuRecente) piuRecente = info.mtimeMs;
            }
            return piuRecente ? new Date(piuRecente).toISOString() : null;
        } catch {
            return null;
        }
    }

    app.get('/api/sistema/backup', soloAdmin, async (req, res) => {
        try {
            res.json({
                backup: await elencoBackup(),
                copia_file: await dataCopiaFile(),
                copia_esterna: agente ? await leggiJson(agente.disco) : null,
                cartella_applicazione: cartellaApp,
                cartella_notturni: cartellaCron
            });
        } catch (e) {
            logger.error('[Manutenzione] Elenco backup non riuscito:', e);
            res.status(500).json({ message: 'Errore nel leggere i backup disponibili.' });
        }
    });

    app.post('/api/sistema/backup', soloAdmin, async (req, res) => {
        if (!cifraturaPronta()) return res.status(503).json({ message: SENZA_CHIAVE });
        try {
            const percorso = await eseguiBackup('manuale');
            if (!percorso) {
                return res.status(500).json({
                    message: 'Il backup non è riuscito. Il registro del server dice perché: di solito è pg_dump non installato o la cartella dei backup non scrivibile.'
                });
            }
            registraAudit(req, 'backup.eseguito', { tipo: 'manuale', dettagli: { file: path.basename(percorso) } });
            res.json({ message: 'Backup completato.', file: path.basename(percorso) });
        } catch (e) {
            logger.error('[Manutenzione] Backup a richiesta non riuscito:', e);
            res.status(500).json({ message: 'Errore durante il backup.' });
        }
    });

    app.get('/api/sistema/backup/:cartella/:nome', soloAdmin, async (req, res) => {
        const trovato = risolviBackup(req.params.cartella, req.params.nome);
        if (!trovato) return res.status(400).json({ message: 'Nome del backup non valido.' });
        if (!fs.existsSync(trovato.percorso)) return res.status(404).json({ message: 'Backup non trovato.' });

        // Un dump contiene l'anagrafica completa dei volontari: chi lo scarica
        // resta scritto.
        registraAudit(req, 'backup.scaricato', { dettagli: { file: req.params.nome, cartella: req.params.cartella } });
        res.download(trovato.percorso, nomeDaScaricare(req.params.nome));
    });

    app.delete('/api/sistema/backup/:cartella/:nome', soloAdmin, async (req, res) => {
        const trovato = risolviBackup(req.params.cartella, req.params.nome);
        if (!trovato) return res.status(400).json({ message: 'Nome del backup non valido.' });
        if (!trovato.cartella.cancellabile) {
            return res.status(403).json({
                message: 'I backup notturni li scrive e li ruota il sistema: non si cancellano dall\'applicazione.'
            });
        }
        try {
            await fs.promises.unlink(trovato.percorso);
            registraAudit(req, 'backup.eliminato', { dettagli: { file: req.params.nome } });
            res.json({ message: 'Backup eliminato.' });
        } catch (e) {
            logger.error('[Manutenzione] Eliminazione backup non riuscita:', e);
            res.status(500).json({ message: 'Errore nell\'eliminare il backup.' });
        }
    });

    app.post('/api/sistema/backup/carica', soloAdmin, caricaArchivio.single('archivio'), async (req, res) => {
        if (!req.file) return res.status(400).json({ message: 'Nessun file ricevuto.' });
        const percorso = req.file.path;
        try {
            const verifica = await verificaArchivio(percorso);
            if (!verifica.valido) {
                await fs.promises.unlink(percorso).catch(() => {});
                return res.status(400).json({ message: `File rifiutato: ${verifica.motivo}.` });
            }
            // Senza chiave resta com'è: serve per il ripristino, e il giro orario lo cifra quando la chiave torna.
            await cifraBackup(percorso).catch(e => logger.error(`[Manutenzione] Backup caricato non cifrato (lo riprova il giro orario): ${e.message}`));
            registraAudit(req, 'backup.caricato', { dettagli: { file: path.basename(percorso) } });
            res.json({ message: 'Archivio caricato e verificato.', file: path.basename(percorso) });
        } catch (e) {
            await fs.promises.unlink(percorso).catch(() => {});
            logger.error('[Manutenzione] Caricamento archivio non riuscito:', e);
            res.status(500).json({ message: 'Errore nel caricare l\'archivio.' });
        }
    });

    app.post('/api/sistema/backup/:cartella/:nome/verifica', soloAdmin, async (req, res) => {
        const trovato = risolviBackup(req.params.cartella, req.params.nome);
        if (!trovato) return res.status(400).json({ message: 'Nome del backup non valido.' });
        try {
            res.json(await verificaArchivio(trovato.percorso));
        } catch (e) {
            logger.error('[Manutenzione] Verifica archivio non riuscita:', e);
            res.status(500).json({ message: 'Errore nella verifica dell\'archivio.' });
        }
    });

    app.get('/api/sistema/operazione', soloAdmin, async (req, res) => {
        if (agente && (!operazione || operazione.id)) {
            const dallAgente = await operazioneDellAgente();
            if (dallAgente) return res.json(dallAgente);
        }
        if (operazione) return res.json(operazione);
        try {
            const salvato = await fs.promises.readFile(FILE_ESITO, 'utf8');
            return res.json({ ...JSON.parse(salvato), ripresa_da_file: true });
        } catch {
            return res.json(null);
        }
    });

    app.delete('/api/sistema/operazione', soloAdmin, async (req, res) => {
        if (agente && (!operazione || operazione.id)) {
            const dallAgente = await operazioneDellAgente();
            if (dallAgente && !dallAgente.finita) return res.status(409).json({ message: "L'operazione è ancora in corso." });
            if (dallAgente?.id) await fs.promises.writeFile(agente.visto, dallAgente.id + '\n').catch(() => {});
        }
        if (operazione && !operazione.finita) return res.status(409).json({ message: "L'operazione è ancora in corso." });
        operazione = null;
        try {
            await fs.promises.rename(FILE_ESITO, FILE_ESITO.replace(/\.json$/, '-visto.json'));
        } catch (e) {
            if (e.code !== 'ENOENT') logger.error('[Manutenzione] Esito non messo da parte:', { error: e.message });
        }
        res.json({ message: 'Fatto.' });
    });

    app.post('/api/sistema/ripristino', soloAdmin, async (req, res) => {
        const { cartella, nome, password, conferma, ripristina_file } = req.body || {};

        if (conferma !== PAROLA_CONFERMA) {
            return res.status(400).json({ message: `Per procedere scrivi ${PAROLA_CONFERMA} nella casella di conferma.` });
        }
        // La password di nuovo: una sessione lasciata aperta non basta.
        if (!password) return res.status(400).json({ message: 'Serve la tua password per confermare.' });
        if (!await passwordGiusta(req, res, password)) {
            logger.warn(`[Manutenzione] Password errata nel tentativo di ripristino di ${req.user.username}.`);
            return;
        }

        const trovato = risolviBackup(cartella, nome);
        if (!trovato) return res.status(400).json({ message: 'Backup non valido.' });

        const verifica = await verificaArchivio(trovato.percorso);
        if (!verifica.valido) {
            return res.status(400).json({ message: `Questo archivio non si può ripristinare: ${verifica.motivo}.` });
        }

        if (!iniziaOperazione('ripristino')) {
            return res.status(409).json({ message: 'C\'è già un\'operazione di manutenzione in corso.' });
        }

        registraAudit(req, 'sistema.ripristino', {
            dettagli: { file: nome, cartella, file_caricati: !!ripristina_file }
        });
        logger.warn(`[Manutenzione] RIPRISTINO richiesto da ${req.user.username} dal file ${nome}.`);

        res.json({ message: 'Ripristino avviato.', avviato: true });

        eseguiRipristino(trovato.percorso, { ripristinaFile: !!ripristina_file, chi: req.user.username })
            .catch(e => {
                ultimoPasso('errore');
                chiudiOperazione('errore', e.message);
                impostaManutenzione(null);
            });
    });

    async function eseguiRipristino(percorso, { ripristinaFile, chi }) {
        // Senza una via di ritorno non si comincia nemmeno.
        passo('Backup di sicurezza dei dati attuali');
        const sicurezza = cifraturaPronta() ? await eseguiBackup('pre-ripristino') : null;
        if (!sicurezza) {
            ultimoPasso('errore');
            chiudiOperazione('errore',
                'Il backup di sicurezza non è riuscito, quindi il ripristino non è stato avviato: i dati attuali sono intatti. ' +
                (cifraturaPronta() ? 'Controlla il registro del server (di solito è pg_dump mancante o la cartella dei backup non scrivibile).' : SENZA_CHIAVE));
            return;
        }
        ultimoPasso('fatto');
        operazione.backup_sicurezza = path.basename(sicurezza);

        // Da qui nessuno deve scrivere: "in manutenzione" a tutti, anche a chi ha una pagina aperta.
        impostaManutenzione({ motivo: 'ripristino di un backup', iniziata: new Date().toISOString() });
        avvisaClienti('manutenzione', { attiva: true, motivo: 'ripristino di un backup' });

        const accessi = await fotografaAccessi(pool).catch(e => {
            logger.error('[Manutenzione] Accessi di adesso non letti prima del ripristino:', { error: e.message });
            return null;
        });

        try {
            passo('Ripristino del database');
            await ripristinaDatabase(percorso);
            ultimoPasso('fatto');
            passo('Allineamento del database a questa versione');
            const applicate = await applicaMigrazioniMancanti();
            ultimoPasso(applicate < 0 ? 'errore' : applicate > 0 ? 'fatto' : 'saltato');
        } catch (e) {
            ultimoPasso('errore');
            impostaManutenzione(null);
            avvisaClienti('manutenzione', { attiva: false });
            chiudiOperazione('errore',
                `Ripristino non riuscito: ${e.message} I dati precedenti sono rimasti come erano (il ripristino avviene in una transazione sola).`);
            return;
        }

        let accessiChiusi = true;
        try {
            passo('Chiusura delle sessioni e dei telefoni tolti dopo il backup');
            await sistemaAccessi(pool, accessi);
            ultimoPasso('fatto');
        } catch (e) {
            accessiChiusi = false;
            ultimoPasso('errore');
            logger.error('[Manutenzione] Accessi non sistemati dopo il ripristino:', { error: e.message });
        }

        if (ripristinaFile) {
            try {
                passo('Ripristino dei file caricati');
                const copiate = await ripristinaFileCaricati();
                ultimoPasso(copiate.length ? 'fatto' : 'saltato');
                if (!copiate.length) {
                    passo('Nessuna copia dei file trovata: i documenti restano quelli attuali', 'saltato');
                }
            } catch (e) {
                // Il database è già tornato indietro: fermarsi non rimetterebbe le cose a posto.
                ultimoPasso('errore');
                logger.error('[Manutenzione] Copia dei file caricati non riuscita:', { error: e.message });
            }
        }

        const riavvioDaSolo = riavvioAutomatico();
        if (riavvioDaSolo) {
            passo('Riavvio dell\'applicazione', 'fatto');
        } else {
            passo('In attesa del riavvio manuale dell\'applicazione', 'saltato');
        }

        chiudiOperazione('fatto', (accessiChiusi ? '' : 'Attenzione: le sessioni e i telefoni collegati al momento del backup potrebbero valere ancora. ') + (riavvioDaSolo
            ? 'Ripristino completato. L\'applicazione si sta riavviando: ricarica la pagina fra qualche secondo e rifai l\'accesso, ' +
              'perché anche gli utenti e le password sono tornati a quelli del backup.'
            : 'Ripristino completato. L\'applicazione resta ferma finché qualcuno non la riavvia: la memoria del programma contiene ancora i dati di prima. ' +
              'Dopo il riavvio rifai l\'accesso, perché anche gli utenti e le password sono tornati a quelli del backup.')
            + ' Se dopo quel backup hai sospeso qualcuno o cambiato una password, rifallo.');
        logger.warn(`[Manutenzione] Ripristino completato (richiesto da ${chi}). Riavvio del processo.`);

        // Lo stato in memoria non corrisponde più al database: si riparte. Fuori dai
        // container resta in manutenzione.
        if (riavvioDaSolo) {
            setTimeout(() => process.exit(0), 1500);
        } else {
            impostaManutenzione({
                motivo: 'ripristino completato: riavvia l\'applicazione',
                iniziata: new Date().toISOString(),
                riavvio_manuale: true
            });
        }
    }

    const CONFIG_AGGIORNAMENTI = {
        // Di base spento: da solo ORION non contatta nessuno.
        attivo: false,
        origine: 'github',
        repo: 'ip-conflict/orion-release',
        api: 'https://api.github.com',
        manifesto: null
    };

    async function leggiImpostazione(chiave, predefinita) {
        try {
            const r = await pool.query('SELECT setting_value FROM branding_settings WHERE setting_key = $1', [chiave]);
            if (r.rowCount === 0 || !r.rows[0].setting_value) return predefinita;
            const grezza = r.rows[0].setting_value;
            const letta = typeof grezza === 'string' ? JSON.parse(grezza) : grezza;
            return { ...predefinita, ...letta };
        } catch (e) {
            logger.error(`[Manutenzione] Impostazione ${chiave} illeggibile:`, { error: e.message });
            return predefinita;
        }
    }

    async function scriviImpostazione(chiave, valore) {
        await pool.query(
            `INSERT INTO branding_settings (setting_key, setting_value, updated_at)
             VALUES ($1, $2, NOW())
             ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = NOW()`,
            [chiave, JSON.stringify(valore)]);
    }

    // 3.24.0 viene dopo 3.9.1, che fra stringhe non sarebbe vero.
    // Come semver: 1.4.2-test.3 viene prima di 1.4.2, così un'istanza di prova vede arrivare la release.
    function versionePiuRecente(candidata, riferimento) {
        const parti = (v) => {
            const [nucleo, prova] = String(v).replace(/^v/, '').split('+')[0].split(/-(.*)/s);
            return { nucleo: nucleo.split('.').map(n => parseInt(n, 10) || 0), prova: prova ? prova.split('.') : null };
        };
        const a = parti(candidata);
        const b = parti(riferimento);
        for (let i = 0; i < Math.max(a.nucleo.length, b.nucleo.length); i++) {
            if ((a.nucleo[i] || 0) !== (b.nucleo[i] || 0)) return (a.nucleo[i] || 0) > (b.nucleo[i] || 0);
        }
        if (!a.prova || !b.prova) return !a.prova && !!b.prova;
        for (let i = 0; i < Math.max(a.prova.length, b.prova.length); i++) {
            const x = a.prova[i];
            const y = b.prova[i];
            if (x === undefined || y === undefined) return y === undefined;
            if (x === y) continue;
            const nx = /^\d+$/.test(x);
            const ny = /^\d+$/.test(y);
            if (nx && ny) return Number(x) > Number(y);
            if (nx !== ny) return ny;
            return x > y;
        }
        return false;
    }

    async function statoAggiornamenti() {
        const config = await leggiImpostazione('aggiornamenti_config', CONFIG_AGGIORNAMENTI);
        const ultimo = await leggiImpostazione('aggiornamenti_stato', {
            controllato_il: null, versione: null, note: null, pubblicata_il: null, errore: null
        });
        const requisiti = await verificaRequisiti();

        return {
            versione_installata: versioneInstallata,
            aggiornamenti: {
                attivo: config.attivo,
                origine: config.origine,
                repo: config.repo,
                manifesto: config.manifesto
            },
            ultimo_controllo: ultimo,
            disponibile: ultimo.versione && versionePiuRecente(ultimo.versione, versioneInstallata)
                ? ultimo.versione : null,
            requisiti
        };
    }

    async function verificaRequisiti() {
        const problemi = [];
        const avvertenze = [];

        if (!agente) {
            problemi.push('Questa installazione non ha l\'agente degli aggiornamenti: ORION si aggiorna solo quando gira nei container (vedi il manuale tecnico).');
        } else {
            const { vivo, politica, versione } = await statoAgente();
            if (!vivo) problemi.push('L\'agente degli aggiornamenti sul server non risponde: avvisa chi gestisce il server.');
            else if (politica === 'bloccati') problemi.push('Chi gestisce il server ha bloccato gli aggiornamenti di questa installazione.');
            else if (politica === 'chiedi') avvertenze.push('L\'aggiornamento parte quando lo approva chi gestisce il server.');
            if (vivo && versione < AGENTE_ATTESO) {
                avvertenze.push(`L'agente sul server è di una versione precedente: chi gestisce il server lo aggiorni, dalla cartella di questa versione di ORION, con ${INSTALLA_AGENTE}`);
            }
        }

        const emergenza = emergenzaAttiva();
        if (emergenza) {
            problemi.push(`C'è un'emergenza aperta (${emergenza.code}): ORION non si ferma finché non è chiusa.`);
        }

        return { pronto: problemi.length === 0, problemi, avvertenze };
    }

    // Qui si sa solo che c'è una versione nuova: quale immagine scaricare lo decide l'agente.
    async function cercaVersione(config) {
        if (config.origine === 'manifesto') {
            if (!config.manifesto) throw new Error('Non e\' stato indicato l\'indirizzo del manifesto.');
            const risposta = await fetchEsterno(config.manifesto, { headers: { 'Accept': 'application/json', 'User-Agent': 'ORION' } });
            if (!risposta.ok) throw new Error(`Il manifesto ha risposto ${risposta.status}.`);
            const dati = await risposta.json();
            if (!dati.versione) throw new Error('Il manifesto non contiene "versione".');
            return { versione: String(dati.versione), note: dati.note || null, pubblicata_il: dati.pubblicata_il || null };
        }

        const indirizzo = `${config.api.replace(/\/$/, '')}/repos/${config.repo}/releases/latest`;
        const risposta = await fetchEsterno(indirizzo, {
            headers: { 'Accept': 'application/vnd.github+json', 'User-Agent': 'ORION' }
        });
        if (risposta.status === 404) {
            throw new Error('Il progetto non ha ancora nessuna versione pubblicata (nessuna release).');
        }
        if (!risposta.ok) throw new Error(`Il servizio degli aggiornamenti ha risposto ${risposta.status}.`);
        const dati = await risposta.json();
        return {
            versione: String(dati.tag_name || '').replace(/^v/, ''),
            note: dati.body || null,
            pubblicata_il: dati.published_at || null
        };
    }

    app.get('/api/sistema/versione', soloAdmin, async (req, res) => {
        try {
            res.json(await statoAggiornamenti());
        } catch (e) {
            logger.error('[Manutenzione] Stato della versione non leggibile:', e);
            res.status(500).json({ message: 'Errore nel leggere lo stato dell\'installazione.' });
        }
    });

    app.put('/api/sistema/aggiornamenti/config', soloAdmin, async (req, res) => {
        const corpo = req.body || {};
        const origini = ['github', 'manifesto'];
        if (corpo.origine && !origini.includes(corpo.origine)) {
            return res.status(400).json({ message: `L'origine puo' valere ${origini.join(' o ')}.` });
        }
        if (corpo.repo !== undefined && corpo.repo && !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(corpo.repo))) {
            return res.status(400).json({ message: 'Il progetto si scrive come proprietario/nome (per esempio ip-conflict/orion-release).' });
        }
        for (const campo of ['api', 'manifesto']) {
            if (!corpo[campo]) continue;
            try {
                await controllaIndirizzo(String(corpo[campo]));
            } catch (e) {
                return res.status(400).json({ message: e.message });
            }
        }
        const attuale = await leggiImpostazione('aggiornamenti_config', CONFIG_AGGIORNAMENTI);
        const nuova = {
            attivo: corpo.attivo === undefined ? attuale.attivo : !!corpo.attivo,
            origine: corpo.origine || attuale.origine,
            repo: corpo.repo || attuale.repo,
            api: corpo.api || attuale.api,
            manifesto: corpo.manifesto === undefined ? attuale.manifesto : (corpo.manifesto || null)
        };
        await scriviImpostazione('aggiornamenti_config', nuova);
        registraAudit(req, 'sistema.aggiornamenti.configurazione', { dettagli: nuova });
        res.json(nuova);
    });

    async function controllaVersione(config) {
        const precedente = await leggiImpostazione('aggiornamenti_stato', {});
        try {
            const trovata = await cercaVersione(config);
            await scriviImpostazione('aggiornamenti_stato', {
                controllato_il: new Date().toISOString(),
                versione: trovata.versione,
                note: trovata.note,
                pubblicata_il: trovata.pubblicata_il,
                errore: null,
                avvisata: precedente.avvisata || null
            });
            return trovata;
        } catch (e) {
            // fetch senza rete dice solo "fetch failed".
            const errore = e instanceof TypeError
                ? 'Il server non riesce a raggiungere internet: controllate la sua connessione (o il proxy) e riprovate.'
                : e.message;
            await scriviImpostazione('aggiornamenti_stato', {
                controllato_il: new Date().toISOString(),
                versione: null, note: null, pubblicata_il: null,
                errore,
                avvisata: precedente.avvisata || null
            });
            throw new Error(errore);
        }
    }

    app.post('/api/sistema/aggiornamenti/controlla', soloAdmin, async (req, res) => {
        const config = await leggiImpostazione('aggiornamenti_config', CONFIG_AGGIORNAMENTI);
        try {
            await controllaVersione(config);
            res.json(await statoAggiornamenti());
        } catch (e) {
            logger.error('[Manutenzione] Controllo aggiornamenti non riuscito:', { error: e.message });
            res.status(502).json({ message: `Controllo non riuscito: ${e.message}` });
        }
    });

    // Un server riavviato spesso non interroga GitHub a ogni avvio.
    const ORE_TRA_CONTROLLI = 24;
    async function controlloAutomatico() {
        try {
            const config = await leggiImpostazione('aggiornamenti_config', CONFIG_AGGIORNAMENTI);
            if (!config.attivo) return;
            const stato = await leggiImpostazione('aggiornamenti_stato', {});
            const ultimo = stato.controllato_il ? new Date(stato.controllato_il).getTime() : 0;
            if (Date.now() - ultimo < (ORE_TRA_CONTROLLI - 0.5) * 3600000) return;
            const trovata = await controllaVersione(config);
            if (versionePiuRecente(trovata.versione, versioneInstallata)) await avvisaAmministratori(trovata.versione);
        } catch (e) {
            logger.warn('[Manutenzione] Controllo automatico degli aggiornamenti non riuscito:', { error: e.message });
        }
    }

    async function avvisaAmministratori(nuova) {
        const stato = await leggiImpostazione('aggiornamenti_stato', {});
        if (stato.avvisata === nuova) return;
        const quanti = await scriviAgliAmministratori({
            tipo: 'aggiornamento_disponibile', chiave: `aggiornamento:${nuova}`, titolo: `ORION ${nuova} disponibile`,
            testo: `Installata la ${versioneInstallata}. Si aggiorna dalla pagina Sistema, a emergenza chiusa.`
        });
        await scriviImpostazione('aggiornamenti_stato', { ...stato, avvisata: nuova });
        logger.info(`[Manutenzione] Avvisati ${quanti} amministratori della versione ${nuova}.`);
    }

    async function scriviAgliAmministratori({ tipo, chiave, titolo, testo }) {
        const { rows } = await pool.query(
            `SELECT DISTINCT u.id, u.email FROM users u JOIN utenti_ruoli ur ON ur.user_id = u.id
             WHERE COALESCE(u.is_active, true) = true AND ur.ruolo = 'admin'`);
        if (typeof notificaA === 'function') await notificaA(rows.map(r => r.id), { tipo, titolo, testo, chiave });
        if (typeof inviaEmail === 'function') {
            for (const { email } of rows) {
                if (!email) continue;
                const esito = await inviaEmail(email, `[ORION] ${titolo}`, `${testo}\n`);
                // Senza posta configurata è inutile riprovare con gli altri.
                if (!esito?.success) break;
            }
        }
        return rows.length;
    }

    const ORE_BACKUP_VECCHIO = 48;
    // Il giro orario ha già riprovato almeno una volta.
    const ORE_FILE_IN_CHIARO = 2;
    const GIORNI_DISCO_FERMO = 7;
    const GIORNI_PER_SALVARE_IL_RECUPERO = 7;
    const SPAZIO_MINIMO = (Number(process.env.ORION_SPAZIO_MINIMO_MB) || 2048) * 1048576;
    const giorno = (ms) => new Date(ms).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' });

    async function problemiDeiBackup() {
        const problemi = [];
        const elenco = await elencoBackup();
        const ultimo = elenco.length ? Date.parse(elenco[0].quando) : 0;
        if (Date.now() - ultimo > ORE_BACKUP_VECCHIO * 3600000) {
            problemi.push({
                tipo: 'backup_vecchio', titolo: 'Backup del database fermi',
                testo: ultimo
                    ? `L'ultimo backup del database è del ${giorno(ultimo)}: da più di ${ORE_BACKUP_VECCHIO} ore non se ne fanno. Controlla la sezione Backup della pagina Sistema e i registri del server.`
                    : 'Sul server non c\'è nessun backup del database. Fanne uno dalla sezione Backup della pagina Sistema e controlla i registri del server.'
            });
        }
        const mancato = await leggiImpostazione('backup_chiusura_mancato', {});
        if (mancato.quando && ultimo < Date.parse(mancato.quando)) {
            problemi.push({
                tipo: 'backup_chiusura', titolo: 'Emergenza chiusa senza backup',
                testo: `Il backup alla chiusura dell'emergenza ${mancato.codice} non è riuscito. Fanne uno adesso dalla sezione Backup della pagina Sistema; se non riesce, controlla i registri del server.`
            });
        }
        const scoperti = await contaFileInChiaro({ etaMinimaMs: ORE_FILE_IN_CHIARO * 3600000 });
        if (scoperti && statoCifratura() === 'pronta') {
            problemi.push({
                tipo: 'file_in_chiaro', titolo: 'File caricati non cifrati',
                testo: `${scoperti === 1 ? 'Un file caricato è rimasto' : `${scoperti} file caricati sono rimasti`} senza cifratura e ORION non riesce a cifrarli da solo: controlla lo spazio e i permessi delle cartelle sul server. Il registro del server dice quali sono.`
            });
        }
        const disco = agente ? await leggiJson(agente.disco) : null;
        if (disco?.configurato) {
            const ultima = Date.parse(disco.ultima || 0) || 0;
            if (disco.esito === 'assente') {
                problemi.push({ tipo: 'disco', titolo: 'Disco delle copie non collegato', testo: `Il disco esterno per le copie non era collegato al server stanotte${ultima ? `: l'ultima copia è del ${giorno(ultima)}` : ''}. Ricollegalo.` });
            } else if (disco.esito !== 'fatta') {
                problemi.push({ tipo: 'disco', titolo: 'Copia sul disco esterno non riuscita', testo: 'La copia notturna sul disco esterno non è riuscita: chi gestisce il server guardi il registro dell\'agente (orion-agente stato).' });
            } else if (Date.now() - ultima > GIORNI_DISCO_FERMO * 86400000) {
                problemi.push({ tipo: 'disco', titolo: 'Copie sul disco esterno ferme', testo: `L'ultima copia sul disco esterno è del ${giorno(ultima)}: chi gestisce il server controlli l'agente.` });
            }
        }
        try {
            const fsInfo = await fs.promises.statfs(cartellaDati);
            const libero = fsInfo.bavail * fsInfo.bsize;
            const totale = fsInfo.blocks * fsInfo.bsize;
            if (libero < SPAZIO_MINIMO || libero < totale * 0.1) {
                problemi.push({ tipo: 'spazio', titolo: 'Spazio sul server quasi finito', testo: `Sul server restano ${(libero / 1073741824).toFixed(1)} GB liberi su ${(totale / 1073741824).toFixed(0)}: senza spazio i backup non si fanno. Libera spazio o allarga il disco.` });
            }
        } catch (e) {
            logger.warn('[Manutenzione] Spazio libero non letto:', { error: e.message });
        }
        const recupero = await pool.query(`SELECT setting_value, updated_at FROM branding_settings WHERE setting_key = 'cifratura_recupero_salvata'`);
        const r = recupero.rows[0];
        if (r?.setting_value === 'false' && Date.now() - new Date(r.updated_at || 0).getTime() > GIORNI_PER_SALVARE_IL_RECUPERO * 86400000) {
            problemi.push({ tipo: 'recupero', titolo: 'Chiave di recupero non salvata', testo: 'Nessuno ha ancora scaricato e conservato la chiave di recupero: senza, se il server si rompe i backup cifrati non si riaprono. Scaricala dalla pagina Sistema e tienila lontano dal server.' });
        }
        const drive = await problemaDrive().catch(() => null);
        if (drive) problemi.push({ tipo: 'drive', titolo: 'Copia su Google Drive non riuscita', testo: drive.testo });
        return problemi;
    }

    // Un avviso al giorno per problema finché dura; quando si risolve lo si dimentica, e se torna si riavvisa.
    async function controlloBackup() {
        try {
            const problemi = await problemiDeiBackup();
            const avvisati = await leggiImpostazione('avvisi_sistema', {});
            const adesso = Date.now();
            const nuovi = {};
            for (const p of problemi) {
                const prima = avvisati[p.tipo];
                if (prima && adesso - Date.parse(prima.avvisato_il) < 23.5 * 3600000) {
                    nuovi[p.tipo] = prima;
                    continue;
                }
                await scriviAgliAmministratori({ tipo: 'backup_problema', chiave: `backup:${p.tipo}:${new Date(adesso).toISOString().slice(0, 10)}`, titolo: p.titolo, testo: p.testo });
                logger.warn(`[Manutenzione] Avvisati gli amministratori: ${p.titolo}.`);
                nuovi[p.tipo] = { dal: prima?.dal || new Date(adesso).toISOString(), avvisato_il: new Date(adesso).toISOString() };
            }
            await scriviImpostazione('avvisi_sistema', nuovi);
            return problemi;
        } catch (e) {
            logger.warn('[Manutenzione] Controllo dei backup non riuscito:', { error: e.message });
            return [];
        }
    }

    app.get('/api/sistema/avvisi', soloAdmin, async (req, res) => {
        try {
            res.json({ problemi: await problemiDeiBackup() });
        } catch (e) {
            logger.error('Errore GET /api/sistema/avvisi:', e);
            res.status(500).json({ message: 'Errore nel controllare i backup.' });
        }
    });

    function passwordGiusta(req, res, password) {
        return confermaPassword(req, res, password, { messaggio: 'Password errata.' });
    }

    async function mandaAllAgente(res, tipo, campi, messaggio) {
        await operazioneDellAgente();
        if (!iniziaOperazione(tipo)) {
            return res.status(409).json({ message: 'C\'è già un\'operazione di manutenzione in corso.' });
        }
        try {
            operazione.id = await chiediAllAgente({ tipo, ...campi });
            passo('Richiesta mandata al server', 'fatto');
            return res.json({ message: messaggio, avviato: true });
        } catch (e) {
            operazione = null;
            logger.error('[Manutenzione] Richiesta all\'agente non scritta:', { error: e.message });
            return res.status(500).json({ message: `La richiesta al server non è partita: ${e.message}` });
        }
    }

    app.post('/api/sistema/aggiornamenti/applica', soloAdmin, async (req, res) => {
        const { password, conferma } = req.body || {};
        if (conferma !== 'AGGIORNA') {
            return res.status(400).json({ message: 'Per procedere scrivi AGGIORNA nella casella di conferma.' });
        }
        if (!password) return res.status(400).json({ message: 'Serve la tua password per confermare.' });
        if (!await passwordGiusta(req, res, password)) return;

        const stato = await leggiImpostazione('aggiornamenti_stato', {});
        if (!stato.versione) {
            return res.status(400).json({ message: 'Prima bisogna controllare se c\'è una versione nuova.' });
        }
        if (!versionePiuRecente(stato.versione, versioneInstallata)) {
            return res.status(400).json({ message: `La versione installata (${versioneInstallata}) non è più vecchia di quella trovata (${stato.versione}).` });
        }
        const requisiti = await verificaRequisiti();
        if (!requisiti.pronto) {
            return res.status(409).json({ message: `Non si può aggiornare: ${requisiti.problemi.join(' ')}` });
        }
        registraAudit(req, 'sistema.aggiornamento', { dettagli: { da: versioneInstallata, a: stato.versione } });
        logger.warn(`[Manutenzione] AGGIORNAMENTO da ${versioneInstallata} a ${stato.versione} richiesto da ${req.user.username}.`);
        return mandaAllAgente(res, 'aggiornamento', { versione: stato.versione }, 'Aggiornamento chiesto al server.');
    });

    const PAROLA_RITORNO = 'TORNA';
    const descriviMigrazione = (n) => n.replace(/^\d+_/, '').replace(/[-_]/g, ' ');

    // Le versioni sono le immagini che l'agente ha già fatto girare qui.
    async function versioniPrecedenti() {
        const storia = agente ? await leggiJson(agente.versioni) : null;
        if (!Array.isArray(storia)) return [];
        const viste = new Set();
        const elenco = [];
        for (const v of [...storia].reverse()) {
            if (!v?.versione || v.versione === versioneInstallata || viste.has(v.versione) || !Array.isArray(v.migrazioni)) continue;
            viste.add(v.versione);
            const daAnnullare = await modificheDaAnnullare(v.migrazioni);
            const backup = v.backup && NOME_BACKUP_VALIDO.test(v.backup) && fs.existsSync(path.join(cartellaCron, v.backup)) ? v.backup : null;
            elenco.push({
                nome: `v${v.versione}`,
                versione: v.versione,
                modifiche: { annullabili: daAnnullare.annullabili, elenco: daAnnullare.nomi.map(descriviMigrazione) },
                lasciata_il: v.al || v.dal,
                dati: backup ? { nome: backup, del: v.al || v.dal } : null
            });
        }
        return elenco;
    }

    app.get('/api/sistema/versioni-precedenti', soloAdmin, async (req, res) => {
        try {
            res.json({ versione_installata: versioneInstallata, versioni: await versioniPrecedenti() });
        } catch (e) {
            logger.error('[Manutenzione] Elenco delle versioni precedenti non leggibile:', e);
            res.status(500).json({ message: 'Errore nel leggere le versioni precedenti.' });
        }
    });

    app.post('/api/sistema/versioni-precedenti/torna', soloAdmin, async (req, res) => {
        const { nome, dati, password, conferma } = req.body || {};
        if (conferma !== PAROLA_RITORNO) {
            return res.status(400).json({ message: `Per procedere scrivi ${PAROLA_RITORNO} nella casella di conferma.` });
        }
        if (!password) return res.status(400).json({ message: 'Serve la tua password per confermare.' });
        if (!await passwordGiusta(req, res, password)) return;

        const scelta = (await versioniPrecedenti()).find(v => v.nome === nome);
        if (!scelta) return res.status(400).json({ message: 'Versione non trovata fra quelle passate di qui.' });
        if (!dati && !scelta.modifiche.annullabili) {
            return res.status(400).json({ message: 'Il database ha modifiche che quella versione non conosce e che non si possono annullare: si può tornare solo riportando anche i dati a com\'erano.' });
        }
        if (dati) {
            if (!scelta.dati) return res.status(400).json({ message: 'Per questa versione non c\'è il backup dei dati di allora: si può tornare solo al programma.' });
            const verifica = await verificaArchivio(path.join(cartellaCron, scelta.dati.nome));
            if (!verifica.valido) return res.status(400).json({ message: `Il backup dei dati di allora non si può usare: ${verifica.motivo}.` });
        }
        const requisiti = await verificaRequisiti();
        if (!requisiti.pronto) {
            return res.status(409).json({ message: `Non si può tornare indietro adesso: ${requisiti.problemi.join(' ')}` });
        }
        registraAudit(req, 'sistema.ritorno_versione', { dettagli: { da: versioneInstallata, a: scelta.versione, dati: !!dati } });
        logger.warn(`[Manutenzione] RITORNO dalla versione ${versioneInstallata} alla ${scelta.versione}${dati ? ' con i dati di allora' : ''}, richiesto da ${req.user.username}.`);
        return mandaAllAgente(res, 'ritorno',
            { versione: scelta.versione, dati: dati ? 'si' : 'no', backup: dati ? scelta.dati.nome : '' },
            'Ritorno chiesto al server.');
    });

    // I limiti li calcola l'agente, che vede tutte le istanze del server; qui servono alla pagina e
    // a rifiutare subito una richiesta fuori misura, ma è l'agente a ricontrollarli prima di agire.
    async function statoMemoria() {
        const stato = agente ? await statoAgente() : null;
        const orion_mb = Math.round(process.memoryUsage().rss / 1024 / 1024);
        const modelli = Object.entries(MODELLI).map(([id, m]) => ({ id, nome: m.nome, memoria_mb: m.memoria_mb }));
        if (!stato) return { disponibile: false, motivo: 'Questa installazione non gira nei container: la memoria la decide il sistema.', orion_mb, modelli };
        if (!stato.vivo) return { disponibile: false, motivo: 'L\'agente sul server non risponde: avvisa chi gestisce il server.', orion_mb, modelli };
        if (!stato.sa.includes('memoria') || !stato.memoria) {
            return {
                disponibile: false, orion_mb, modelli,
                motivo: `L'agente sul server è di una versione che non sa cambiare la memoria: chi gestisce il server lo aggiorni, dalla cartella di questa versione di ORION, con ${INSTALLA_AGENTE}`
            };
        }
        return { disponibile: true, ...stato.memoria, politica: stato.politica, orion_mb, modelli };
    }

    app.get('/api/sistema/memoria', soloAdmin, async (req, res) => {
        res.json(await statoMemoria());
    });

    app.post('/api/sistema/memoria', soloAdmin, async (req, res) => {
        const { password } = req.body || {};
        const richiesta = Number(req.body?.memoria_mb);
        const stato = await statoMemoria();
        if (!stato.disponibile) return res.status(409).json({ message: stato.motivo });
        if (!Number.isInteger(richiesta)) return res.status(400).json({ message: 'Indica la memoria in MB.' });
        if (richiesta < stato.minimo_mb) return res.status(400).json({ message: `Con meno di ${stato.minimo_mb} MB ORION non lavora bene.` });
        if (richiesta > stato.attuale_mb && richiesta > stato.massimo_mb) {
            return res.status(400).json({ message: `Da qui ORION può avere al massimo ${stato.massimo_mb} MB su questo server: oltre lo decide chi gestisce il server.` });
        }
        if (richiesta === stato.attuale_mb) return res.status(400).json({ message: `ORION ha già ${richiesta} MB.` });
        if (!password) return res.status(400).json({ message: 'Serve la tua password per confermare.' });
        if (!await passwordGiusta(req, res, password)) return;
        const requisiti = await verificaRequisiti();
        if (!requisiti.pronto) return res.status(409).json({ message: `Non si può cambiare adesso: ${requisiti.problemi.join(' ')}` });
        registraAudit(req, 'sistema.memoria', { dettagli: { da: stato.attuale_mb, a: richiesta } });
        logger.warn(`[Manutenzione] Memoria di ORION da ${stato.attuale_mb} a ${richiesta} MB, richiesta da ${req.user.username}.`);
        return mandaAllAgente(res, 'memoria', { memoria: String(richiesta) }, 'Cambio della memoria chiesto al server.');
    });

    // Il drone dalla pagina: lo installa l'agente sul server, con attiva-drone.sh e le stesse regole degli aggiornamenti.
    async function statoInstallazioneDrone() {
        if (droneConfigurato()) return { configurato: true, installabile: false };
        if (!agente) return { configurato: false, installabile: false, motivo: 'ORION non gira nei container: MediaMTX si installa a mano, come spiega il manuale tecnico ("Il drone").' };
        const stato = await statoAgente();
        if (!stato.vivo) return { configurato: false, installabile: false, motivo: 'L\'agente sul server non risponde: avvisa chi gestisce il server.' };
        // L'agente 3 sa installare il drone ma non porta drone-converti.sh: MediaMTX partirebbe senza.
        if (!stato.sa.includes('drone') || stato.versione < 4) {
            return { configurato: false, installabile: false, motivo: `L'agente sul server è di una versione che non sa installare il drone: chi gestisce il server lo aggiorni, dalla cartella di questa versione di ORION, con ${INSTALLA_AGENTE}` };
        }
        if (stato.politica === 'bloccati') return { configurato: false, installabile: false, motivo: 'Chi gestisce il server ha bloccato le modifiche a questa installazione.' };
        return { configurato: false, installabile: true, con_approvazione: stato.politica === 'chiedi' };
    }

    app.get('/api/sistema/drone', soloAdmin, async (req, res) => {
        res.json(await statoInstallazioneDrone());
    });

    app.post('/api/sistema/drone/installa', soloAdmin, async (req, res) => {
        const stato = await statoInstallazioneDrone();
        if (stato.configurato) return res.status(409).json({ message: 'Il drone è già installato su questo server.' });
        if (!stato.installabile) return res.status(409).json({ message: stato.motivo });
        const { password } = req.body || {};
        if (!password) return res.status(400).json({ message: 'Serve la tua password per confermare.' });
        if (!await passwordGiusta(req, res, password)) return;
        const requisiti = await verificaRequisiti();
        if (!requisiti.pronto) return res.status(409).json({ message: `Non si può installare adesso: ${requisiti.problemi.join(' ')}` });
        registraAudit(req, 'sistema.drone', { dettagli: { installazione: true } });
        logger.warn(`[Manutenzione] Installazione del drone chiesta da ${req.user.username}.`);
        return mandaAllAgente(res, 'drone', {}, stato.con_approvazione
            ? 'Installazione del drone chiesta al server: parte quando la approva chi gestisce il server.'
            : 'Installazione del drone chiesta al server.');
    });

    return { elencoBackup, verificaArchivio, statoOperazione: () => operazione, controlloAutomatico, controlloBackup };
}
