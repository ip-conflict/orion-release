// Il tesserino in PDF con lo stesso disegno della stampa dal web (public/js/tesserino.js, eseguito qui in una vm):
// lo usa l'app, che lo mostra e ne tiene una copia per quando non c'è rete.
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import logger from './logger.js';
import { registraAudit } from './audit.js';
import { ruoliDi } from './autenticazione.js';
import { LOGO_FILE_PATH, LOGO2_FILE_PATH } from './caricamenti.js';
import { leggiFile } from './cifratura.js';
import { pool } from './db.js';
import { richiedePermesso } from './permessi.js';
import { RADICE_DATI } from './percorsi.js';
import { qrVolontariAttivi } from './pubbliche.js';

const require = createRequire(import.meta.url);
const pdfmake = require('pdfmake');
const PDFDocument = require('pdfkit');
const ROBOTO = require('pdfmake/fonts/Roboto.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CARTELLA_JS = path.join(__dirname, '..', 'public', 'js');
// La copia di copy-libs.js: nell'immagine il pacchetto qrcodejs si toglie dopo averlo copiato qui.
const QRCODE_JS = path.join(__dirname, '..', 'public', 'vendor', 'qrcode', 'qrcode.min.js');
const CARTELLA_FOTO = path.resolve(RADICE_DATI, 'uploads', 'photos');

pdfmake.setFonts(ROBOTO);
// Le immagini arrivano già come dati: pdfMake legge dal disco solo i suoi caratteri, e nessun indirizzo.
const CARTELLA_CARATTERI = path.dirname(ROBOTO.Roboto.normal) + path.sep;
pdfmake.setUrlAccessPolicy?.(() => false);
pdfmake.setLocalAccessPolicy?.((file) => path.resolve(file).startsWith(CARTELLA_CARATTERI));

let disegno = null;
function tesserino() {
    if (disegno) return disegno;
    const misure = new PDFDocument({ autoFirstPage: false });
    const misura = (testo, grassetto) => misure.font(grassetto ? ROBOTO.Roboto.bold : ROBOTO.Roboto.normal).fontSize(100).widthOfString(testo) / 100;
    const finestra = { misuraTesto: misura };
    // Il QR come sul web: qrcodejs dà la matrice e tesserino.js mette ogni modulo su punti interi della stampante.
    // Gli basta un documento finto, perché senza canvas disegna una tabella che qui nessuno guarda.
    const elemento = () => ({ style: {}, innerHTML: '', childNodes: [{ style: {}, offsetWidth: 0, offsetHeight: 0 }] });
    const contesto = vm.createContext({
        window: finestra, navigator: { userAgent: 'node' },
        document: { documentElement: { tagName: 'HTML' }, createElement: elemento }
    });
    try {
        vm.runInContext(fs.readFileSync(QRCODE_JS, 'utf8'), contesto, { filename: 'qrcode.min.js' });
        finestra.QRCode = contesto.QRCode;
    } catch (e) {
        // Senza qrcodejs tesserino.js passa al QR di pdfMake, più piccolo ma leggibile.
        logger.warn(`[Tesserino] qrcodejs non caricato (${e.message}): il QR lo fa pdfMake.`);
    }
    for (const file of ['codice-barre.js', 'tesserino.js']) {
        vm.runInContext(fs.readFileSync(path.join(CARTELLA_JS, file), 'utf8'), contesto, { filename: file });
    }
    disegno = finestra.Tesserino;
    return disegno;
}

// pdfMake legge solo JPEG e PNG: una foto in un altro formato lascia la sagoma, come sul web senza foto.
function comeDati(buffer) {
    if (!buffer || buffer.length < 4) return null;
    if (buffer[0] === 0xff && buffer[1] === 0xd8) return `data:image/jpeg;base64,${buffer.toString('base64')}`;
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return `data:image/png;base64,${buffer.toString('base64')}`;
    return null;
}

async function leggiComeDati(percorso, cifrato) {
    try {
        return comeDati(cifrato ? await leggiFile(percorso) : await fs.promises.readFile(percorso));
    } catch {
        return null;
    }
}

async function impostazioni() {
    const { rows } = await pool.query(
        `SELECT setting_key, setting_value FROM branding_settings
          WHERE setting_key IN ('badge_modello', 'card_district_label', 'card_regional_entity_name', 'badge_cf_barcode')`);
    return Object.fromEntries(rows.map(r => [r.setting_key, r.setting_value]));
}

export async function pdfTesserino(userId) {
    const r = await pool.query(
        `SELECT id, nome, cognome, codice_fiscale, photo_url, public_token FROM users
          WHERE id = $1 AND eliminato_il IS NULL AND NOT dispositivo`, [userId]);
    const utente = r.rows[0];
    if (!utente) return null;
    const imp = await impostazioni();
    const T = tesserino();
    const cf = String(utente.codice_fiscale || '').trim().toUpperCase();
    // Come facciateTesserino() di admin-segreteria.js: gli stessi dati, nello stesso ordine dei loghi.
    const loghi = [fs.existsSync(LOGO2_FILE_PATH) ? await leggiComeDati(LOGO2_FILE_PATH, false) : null, await leggiComeDati(LOGO_FILE_PATH, false)];
    const dati = {
        nome: `${utente.cognome || ''} ${utente.nome || ''}`,
        distretto: imp.card_district_label || '',
        ente: imp.card_regional_entity_name || '',
        qr: utente.public_token && await qrVolontariAttivi() ? `https://${process.env.DOMAIN_NAME}/badge.html?token=${utente.public_token}` : null,
        cf: String(imp.badge_cf_barcode) !== 'false' && /^[A-Z0-9]{16}$/.test(cf) ? cf : null,
        loghi
    };
    const foto = utente.photo_url?.startsWith('/api/photos/') ? path.resolve(CARTELLA_FOTO, utente.photo_url.slice('/api/photos/'.length)) : null;
    if (foto && foto.startsWith(CARTELLA_FOTO + path.sep)) {
        dati.foto = await leggiComeDati(foto, true);
        if (dati.foto) dati.fotoDaRitagliare = true;
        else delete dati.foto;
    }
    const facce = T.facciate(imp.badge_modello || '', dati);
    const buffer = await pdfmake.createPdf(T.inPdf(facce)).getBuffer();
    return { buffer, nome: `${utente.cognome || ''} ${utente.nome || ''}`.trim(), facciate: facce.length };
}

const inviaPdf = (res, esito) => res.set({
    'Content-Type': 'application/pdf',
    'Cache-Control': 'private, no-store',
    'Content-Disposition': `inline; filename="tesserino.pdf"`,
    'X-Orion-Facciate': String(esito.facciate)
}).send(esito.buffer);

export function registraRotteTesserino(app) {
    async function interno(req) {
        if (ruoliDi(req.user).includes('esterno')) return false;
        const r = await pool.query('SELECT temporaneo FROM users WHERE id = $1', [req.user.id]);
        return r.rows[0]?.temporaneo === false || r.rows[0]?.temporaneo === null;
    }

    app.get('/api/tesserino/mio', async (req, res) => {
        try {
            if (!(await interno(req))) return res.status(403).json({ message: 'Il tesserino è dei volontari dell\'associazione.' });
            const esito = await pdfTesserino(req.user.id);
            if (!esito) return res.status(404).json({ message: 'Utente non trovato.' });
            inviaPdf(res, esito);
        } catch (e) {
            logger.error('Errore GET /api/tesserino/mio:', e);
            res.status(500).json({ message: 'Errore nel preparare il tesserino.' });
        }
    });

    app.get('/api/tesserini/persone', richiedePermesso('volontari.tesserini'), async (req, res) => {
        try {
            const { rows } = await pool.query(
                `SELECT id, nome, cognome, username, photo_url IS NOT NULL AS ha_foto FROM users
                  WHERE eliminato_il IS NULL AND COALESCE(is_active, true) AND NOT COALESCE(temporaneo, false)
                    AND NOT EXISTS (SELECT 1 FROM utenti_ruoli ur WHERE ur.user_id = users.id AND ur.ruolo = 'esterno')
                  ORDER BY cognome, nome`);
            res.json({ persone: rows });
        } catch (e) {
            logger.error('Errore GET /api/tesserini/persone:', e);
            res.status(500).json({ message: 'Errore nel leggere i volontari.' });
        }
    });

    app.get('/api/tesserini/:id', richiedePermesso('volontari.tesserini'), async (req, res) => {
        const id = Number.parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'Volontario non valido.' });
        try {
            const esito = await pdfTesserino(id);
            if (!esito) return res.status(404).json({ message: 'Volontario non trovato.' });
            // Foto, codice fiscale e QR di un altro: chi lo apre resta nel registro.
            if (id !== req.user.id) registraAudit(req, 'tesserino.visto', { tipo: 'utente', id, dettagli: { nome: esito.nome } });
            inviaPdf(res, esito);
        } catch (e) {
            logger.error('Errore GET /api/tesserini/:id:', e);
            res.status(500).json({ message: 'Errore nel preparare il tesserino.' });
        }
    });
}

