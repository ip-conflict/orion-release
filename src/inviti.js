// L'invito: il link per scegliere la password e, per chi parte dall'app, lo stesso permesso come codice da scrivere.

import bcrypt from 'bcrypt';
import crypto from 'crypto';
import path from 'path';
import { canaleApp } from './appMobile.js';
import { domainName } from './config.js';
import { pool } from './db.js';
import { RADICE_DATI } from './percorsi.js';

const LETTERE = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const LUNGHEZZA = 10;
const CODICE = new RegExp(`^[${LETTERE}]{${LUNGHEZZA}}$`);
const DURATA_MS = 7 * 24 * 3600000;

const chiave = () => crypto.createHash('sha256').update(`orion-codici-invito:${process.env.JWT_SECRET || ''}`).digest();

// Con una chiave e non una semplice impronta: chi leggesse il database ricaverebbe per tentativi un codice così corto.
const sigillo = (codice) => crypto.createHmac('sha256', chiave()).update(codice).digest('base64url');

// Come lo scrive la persona: trattino, spazi e minuscole non contano.
export function improntaCodiceInvito(testo) {
    if (typeof testo !== 'string' || testo.length > 30) return null;
    const codice = testo.toUpperCase().replace(/[\s-]/g, '');
    return CODICE.test(codice) ? sigillo(codice) : null;
}

export async function nuovoInvito() {
    const token = crypto.randomBytes(32).toString('hex');
    const codice = Array.from({ length: LUNGHEZZA }, () => LETTERE[crypto.randomInt(LETTERE.length)]).join('');
    return {
        token,
        tokenHash: await bcrypt.hash(token, 10),
        codice: `${codice.slice(0, 5)}-${codice.slice(5)}`,
        codiceImpronta: sigillo(codice),
        scade: new Date(Date.now() + DURATA_MS)
    };
}

export const datiInvito = (invito, userId) => ({
    magicLink: `https://${domainName}/reset-password.html?token=${invito.token}&id=${userId}`,
    codiceInvito: invito.codice,
    indirizzo: domainName
});

const CARTELLA_APK = path.join(RADICE_DATI, 'app-android');

async function doveSiPrendeLApp(indirizzo) {
    const canale = await canaleApp(pool, CARTELLA_APK);
    if (!canale) return null;
    if (!canale.play) return { nome: 'da questa pagina', link: `https://${indirizzo}/app.html` };
    return { nome: 'dal Play Store', link: `${canale.scarica}&referrer=${encodeURIComponent(`orion=${encodeURIComponent(indirizzo)}`)}` };
}

export async function emailInvito({ nome, username, magicLink, codiceInvito, indirizzo }, { azzerata = false } = {}) {
    const { rows: [nomeGruppo] } = await pool.query("SELECT setting_value FROM branding_settings WHERE setting_key = 'association_name'");
    const gruppo = String(nomeGruppo?.setting_value || '').trim();
    const app = await doveSiPrendeLApp(indirizzo);
    const dalWeb = ['1. Apri questo link:', `   ${magicLink}`, '2. Scegli la tua password.', '3. Accedi con il nome utente e la password.'];
    return [
        `Ciao ${nome || username},`,
        '',
        azzerata ? 'la tua password di ORION è stata azzerata: devi sceglierne una nuova.' : `sei iscritto a ORION${gruppo ? `, il sistema di ${gruppo}` : ''}.`,
        `Il tuo nome utente è: ${username}`,
        '',
        ...(app ? [
            'Scegli una sola di queste due strade.',
            '',
            "CON L'APP (telefono Android)",
            `1. Installa Orion Mobile ${app.nome}:`, `   ${app.link}`,
            '2. Apri l\'app e tocca «È la prima volta?».',
            '3. Scrivi questi dati:', `   Indirizzo: ${indirizzo}`, `   Codice: ${codiceInvito}`,
            '4. Scegli la tua password.',
            '',
            'DAL WEB (computer o iPhone)'
        ] : []),
        ...dalWeb,
        '',
        `${app ? 'Link e codice valgono' : 'Il link vale'} 7 giorni e una volta sola: non ${app ? 'darli' : 'darlo'} a nessuno.`,
        ...(app ? ["Dopo il primo accesso entri con lo stesso nome utente e la stessa password sia dall'app sia dal web."] : [])
    ].join('\n');
}
