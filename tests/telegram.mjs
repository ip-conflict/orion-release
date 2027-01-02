// Telegram con un Telegram finto (tests/telegram-finto.mjs) qui dentro: il webhook con il segreto,
// il gruppo collegato con un codice a uso singolo, l'account personale con /start e /stop, l'emergenza
// e la chiamata a tutti nel gruppo, quella mirata in privato, i tasti che valgono come l'app, i conteggi,
// gli avvisi personali inoltrati e lo scollegamento. Apre e chiude un'emergenza sua: niente emergenze in corso.
//
// Il server va avviato con l'indirizzo del finto e i conteggi aggiornati spesso:
//   ORION_TELEGRAM_URL=http://127.0.0.1:3094 ORION_TELEGRAM_AGGIORNA_MS=500
// e poi
//   ORION_URL=http://localhost:3010 ORION_ADMIN_PASSWORD=... node tests/telegram.mjs

import 'dotenv/config';
import pg from 'pg';
import { accediConFetch, prendiVisione, PASSWORD_PROVA } from './accesso-prova.mjs';
import { BOT, TOKEN, servi } from './telegram-finto.mjs';

const BASE = (process.env.ORION_URL || 'http://localhost:3000').replace(/\/$/, '');
const pool = new pg.Pool({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 5432), user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE });
let falliti = 0;
const verifica = (descr, ok, dettaglio = '') => {
    console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${descr}${ok ? '' : ` -> ${typeof dettaglio === 'string' ? dettaglio : JSON.stringify(dettaglio)}`}`);
    if (!ok) falliti++;
};
const attesa = ms => new Promise(r => setTimeout(r, ms));
async function aspetta(condizione, ms = 8000) {
    const fine = Date.now() + ms;
    while (Date.now() < fine) {
        const v = await condizione();
        if (v) return v;
        await attesa(150);
    }
    return condizione();
}
const chiama = async (percorso, { method = 'GET', body, token } = {}) => {
    const r = await fetch(BASE + percorso, { method, body: body ? JSON.stringify(body) : undefined,
        headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
    return { stato: r.status, corpo: await r.json().catch(() => null) };
};

const finto = await servi(Number(new URL(process.env.ORION_TELEGRAM_URL || 'http://127.0.0.1:3094').port));
const admin = (await accediConFetch(BASE, process.env.ORION_ADMIN_USER || 'admin', process.env.ORION_ADMIN_PASSWORD)).token;
const suffisso = Date.now().toString().slice(-5);
const persone = [];
async function nuovo(nome) {
    const n = (await chiama('/api/users', { method: 'POST', token: admin, body: { nome, cognome: `Telegram${suffisso}`, role: 'volontario' } })).corpo;
    const q = new URL(n.magicLink).searchParams;
    await chiama('/api/auth/reset-password', { method: 'POST', body: { token: q.get('token'), id: Number(q.get('id')), newPassword: PASSWORD_PROVA } });
    const token = (await chiama('/login', { method: 'POST', body: { username: n.username, password: PASSWORD_PROVA } })).corpo.token;
    await prendiVisione(BASE, token);
    const p = { id: n.id, username: n.username, token };
    persone.push(p);
    return p;
}

let webhook = null;
const manda = (aggiornamento, segreto = webhook?.segreto) => fetch(webhook.url, {
    method: 'POST', body: JSON.stringify({ update_id: Date.now(), ...aggiornamento }),
    headers: { 'Content-Type': 'application/json', ...(segreto ? { 'X-Telegram-Bot-Api-Secret-Token': segreto } : {}) }
}).then(r => r.status);
const GRUPPO = -1001234567890;
const scritto = (chat, filtro) => finto.di('sendMessage').filter(c => String(c.corpo.chat_id) === String(chat) && (!filtro || filtro.test(c.corpo.text)));

console.log('\nTelegram');
let emergenzaAperta = false;
try {
    await chiama('/api/sistema/telegram', { method: 'DELETE', token: admin });
    if ((await chiama('/api/emergencies/status', { token: admin })).corpo?.active) {
        console.log('  Serve un\'istanza senza emergenze in corso.');
        process.exit(2);
    }
    const anna = await nuovo('Anna');
    const bruno = await nuovo('Bruno');

    verifica('senza bot la spunta "anche su Telegram" non si mostra', (await chiama('/api/telegram/mio', { token: anna.token })).corpo?.configurato === false);
    verifica('un codice del bot sbagliato si rifiuta', (await chiama('/api/sistema/telegram', { method: 'PUT', token: admin, body: { token: 'non-è-un-codice' } })).stato === 400);
    verifica('un codice che Telegram non riconosce pure', (await chiama('/api/sistema/telegram', { method: 'PUT', token: admin, body: { token: `${BOT.id}:AAHsbagliatoSbagliatoSbagliatoSbagliato00` } })).stato === 400);
    verifica('un volontario non configura Telegram', (await chiama('/api/sistema/telegram', { method: 'PUT', token: anna.token, body: { token: TOKEN } })).stato === 403);
    const configura = await chiama('/api/sistema/telegram', { method: 'PUT', token: admin, body: { token: TOKEN } });
    const impostato = finto.di('setWebhook').at(-1)?.corpo;
    verifica('la configurazione imposta il webhook con il segreto e solo gli aggiornamenti che servono', configura.stato === 200 && configura.corpo?.bot === BOT.username
        && /^https:\/\/.+\/api\/telegram\/[A-Za-z0-9_-]{20,}$/.test(impostato?.url || '') && /^[A-Za-z0-9_-]{20,256}$/.test(impostato?.secret_token || '')
        && JSON.stringify(impostato.allowed_updates) === JSON.stringify(['message', 'callback_query', 'my_chat_member']), impostato);
    webhook = { url: `${BASE}${new URL(impostato.url).pathname}`, segreto: impostato.secret_token };
    const stato = (await chiama('/api/sistema/telegram', { token: admin })).corpo;
    verifica('il riquadro dice il bot e il codice non torna al browser', stato?.bot === BOT.username && !JSON.stringify(stato).includes(TOKEN.split(':')[1]));
    const tutte = (await chiama('/api/branding/settings/full', { token: admin })).corpo || {};
    verifica('nemmeno fra le impostazioni', !JSON.stringify(tutte).includes(TOKEN.split(':')[1]) && !('telegram_config' in tutte));

    verifica('senza l\'intestazione segreta il webhook risponde 401', await manda({ message: { chat: { id: 1 }, text: '/start' } }, null) === 401);
    verifica('con un segreto sbagliato pure', await manda({ message: { chat: { id: 1 }, text: '/start' } }, 'sbagliato') === 401);
    verifica('e su un percorso sbagliato', await fetch(`${BASE}/api/telegram/percorso-sbagliato`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': webhook.segreto }, body: '{}' }).then(r => r.status) === 401);

    const chatGruppo = { id: GRUPPO, type: 'supergroup', title: 'Volontari prova' };
    await manda({ message: { message_id: 1, chat: chatGruppo, from: { id: 9001 }, text: '/collega CodiceInventato123' } });
    verifica('/collega con un codice sbagliato non collega', !!(await aspetta(() => scritto(GRUPPO, /non valido/).length))
        && !(await chiama('/api/sistema/telegram', { token: admin })).corpo?.gruppo);
    const { comando } = (await chiama('/api/sistema/telegram/codice-gruppo', { method: 'POST', token: admin })).corpo;
    await manda({ message: { message_id: 2, chat: chatGruppo, from: { id: 9001 }, text: comando.replace('/collega', `/collega@${BOT.username}`) } });
    verifica('con il codice giusto il gruppo si collega', await aspetta(async () => (await chiama('/api/sistema/telegram', { token: admin })).corpo?.gruppo?.titolo === 'Volontari prova'));
    const prima = scritto(GRUPPO, /non valido/).length;
    await manda({ message: { message_id: 3, chat: { id: -200, type: 'group', title: 'Altro' }, from: { id: 9002 }, text: comando } });
    verifica('il codice vale una volta sola', !!(await aspetta(() => scritto(-200, /non valido/).length)) && scritto(GRUPPO, /non valido/).length === prima);

    await manda({ message: { message_id: 4, chat: chatGruppo, from: { id: 9003 }, text: 'Ciao a tutti, domani c\'è la riunione' } });
    await attesa(500);
    verifica('i messaggi normali del gruppo non si leggono né si rispondono', finto.di('sendMessage').filter(c => String(c.corpo.chat_id) === String(GRUPPO)).length === prima + 1);

    const link = (await chiama('/api/telegram/mio/codice', { method: 'POST', token: anna.token })).corpo?.link;
    verifica('il profilo dà il link al bot con un codice', new RegExp(`^https://t\\.me/${BOT.username}\\?start=[A-Za-z0-9_-]{8,64}$`).test(link || ''), link);
    const codiceAnna = new URL(link).searchParams.get('start');
    await manda({ message: { message_id: 5, chat: { id: 5001, type: 'private' }, from: { id: 5001, first_name: 'Anna' }, text: `/start ${codiceAnna}` } });
    verifica('/start con il codice lega l\'account giusto', await aspetta(async () => (await chiama('/api/telegram/mio', { token: anna.token })).corpo?.collegato === true)
        && (await chiama('/api/telegram/mio', { token: bruno.token })).corpo?.collegato === false);

    const apertura = await chiama('/api/emergencies/open', { method: 'POST', token: admin, body: { external_code: `TG-${suffisso}` } });
    emergenzaAperta = apertura.stato === 201;
    verifica('l\'apertura di un\'emergenza arriva al gruppo, senza nomi', !!(await aspetta(() => scritto(GRUPPO, new RegExp(`Emergenza aperta: TG-${suffisso}`)).length)));
    verifica('e a chi è collegato non arriva una seconda volta in privato', scritto(5001, /Emergenza/).length === 0);

    const tutti = await chiama('/api/chiamate', { method: 'POST', token: admin, body: { criterio: 'tutti', minuti_attesa: 10, messaggio: 'Via Roma 12, signor Rossi' } });
    const idChiamata = tutti.corpo?.chiamata?.id;
    const nelGruppo = await aspetta(() => scritto(GRUPPO, /Chiamata dei volontari/).at(-1));
    verifica('la chiamata a tutti va nel gruppo con i tre tasti, senza il testo libero della sala', tutti.stato === 201
        && JSON.stringify(nelGruppo?.corpo?.reply_markup?.inline_keyboard?.[0]?.map(t => t.callback_data)) === JSON.stringify([`c:${idChiamata}:arrivo`, `c:${idChiamata}:ritardo`, `c:${idChiamata}:no`])
        && !/Rossi|Roma/.test(nelGruppo?.corpo?.text || ''), nelGruppo?.corpo);

    await manda({ callback_query: { id: 'q1', from: { id: 5001 }, data: `c:${idChiamata}:arrivo`, message: { message_id: 1, chat: chatGruppo } } });
    const risposta = await aspetta(() => finto.di('answerCallbackQuery').find(c => c.corpo.callback_query_id === 'q1'));
    const disp = (await pool.query('SELECT risposta, via, stato FROM disponibilita WHERE user_id = $1 AND emergency_id IS NOT NULL ORDER BY aggiornato_il DESC LIMIT 1', [anna.id])).rows[0];
    verifica('un tasto premuto da chi è collegato vale come dall\'app, segnato da Telegram', risposta?.corpo?.text === 'Segnato: arrivi.' && disp?.risposta === 'arrivo' && disp.via === 'telegram' && disp.stato === 'in_arrivo', { risposta: risposta?.corpo, disp });
    const sala = (await chiama('/api/disponibilita', { token: admin })).corpo;
    verifica('e la sala la vede insieme alle altre', JSON.stringify(sala).includes(`"user_id":${anna.id}`) || JSON.stringify(sala).includes(String(anna.id)));
    const conteggio = await aspetta(() => finto.di('editMessageText').find(c => /Arrivo: 1 · In ritardo: 0 · Non posso: 0/.test(c.corpo.text)));
    verifica('il messaggio del gruppo si aggiorna con i conteggi, tasti compresi', !!conteggio && conteggio.corpo.reply_markup?.inline_keyboard?.[0]?.length === 3, finto.di('editMessageText').map(c => c.corpo.text));

    await manda({ callback_query: { id: 'q2', from: { id: 5002 }, data: `c:${idChiamata}:arrivo`, message: { message_id: 1, chat: chatGruppo } } });
    const rifiutata = await aspetta(() => finto.di('answerCallbackQuery').find(c => c.corpo.callback_query_id === 'q2'));
    const dispBruno = (await pool.query('SELECT risposta FROM disponibilita WHERE user_id = $1 AND risposta IS NOT NULL', [bruno.id])).rows[0];
    verifica('uno non collegato riceve l\'invito a collegarsi e non si segna niente', /collega/i.test(rifiutata?.corpo?.text || '') && !dispBruno, rifiutata?.corpo);
    await manda({ callback_query: { id: 'q3', from: { id: 5001 }, data: `c:${idChiamata}:si`, message: { message_id: 1, chat: chatGruppo } } });
    verifica('dati del tasto inventati non registrano niente', /non vale/.test((await aspetta(() => finto.di('answerCallbackQuery').find(c => c.corpo.callback_query_id === 'q3')))?.corpo?.text || ''));

    const nelGruppoPrima = scritto(GRUPPO).length;
    await chiama('/api/disponibilita/' + anna.id, { method: 'PUT', token: admin, body: { stato: 'non_disponibile' } });
    const mirata = await chiama('/api/chiamate', { method: 'POST', token: admin, body: { criterio: 'scelti', persone: [anna.id, bruno.id], minuti_attesa: 10 } });
    verifica('una chiamata mirata va in privato a chi è collegato, non nel gruppo', mirata.stato === 201
        && !!(await aspetta(() => scritto(5001, /Chiamata dei volontari/).length)) && scritto(GRUPPO).length === nelGruppoPrima, mirata.corpo);

    const daNonMandare = await chiama('/api/chiamate', { method: 'POST', token: admin, body: { criterio: 'scelti', persone: [anna.id], minuti_attesa: 10, telegram: false } });
    await attesa(800);
    verifica('togliendo la spunta "anche su Telegram" non parte', daNonMandare.stato === 201 && scritto(5001, /Chiamata dei volontari/).length === 1);

    await pool.query('DELETE FROM disponibilita WHERE user_id = $1', [anna.id]);
    const nelGruppoPrimaDiBasta = scritto(GRUPPO).length;
    const basta = await chiama('/api/chiamate/basta', { method: 'POST', token: admin, body: {} });
    const chiuso = await aspetta(() => finto.di('editMessageText').map(x => x.corpo).filter(c => String(c.chat_id) === String(GRUPPO) && /Siamo abbastanza/.test(c.text)).at(-1));
    verifica('"Siamo abbastanza" toglie i tasti dal messaggio del gruppo, senza scriverne un altro', basta.stato === 200
        && chiuso?.reply_markup?.inline_keyboard?.length === 0 && scritto(GRUPPO).length === nelGruppoPrimaDiBasta, chiuso || basta);
    verifica('e lo dice in privato a chi non aveva risposto, una volta sola', !!(await aspetta(() => scritto(5001, /Siamo abbastanza/).length)) && scritto(5001, /Siamo abbastanza/).length === 1);
    await manda({ callback_query: { id: 'q4', from: { id: 5001 }, data: `c:${mirata.corpo.chiamata.id}:arrivo`, message: { message_id: 1, chat: { id: 5001, type: 'private' } } } });
    verifica('un "Arrivo" toccato dopo non vale, e lo spiega', /abbastanza/.test((await aspetta(() => finto.di('answerCallbackQuery').find(c => c.corpo.callback_query_id === 'q4')))?.corpo?.text || ''));

    await chiama('/api/notifiche/prova', { method: 'POST', token: anna.token, body: {} });
    verifica('gli avvisi personali arrivano in privato, solo col titolo', /Prova degli avvisi ORION\nApri ORION per i dettagli\./.test((await aspetta(() => scritto(5001, /Prova degli avvisi/).at(-1)))?.corpo?.text || ''));
    await chiama('/api/telegram/mio', { method: 'PUT', token: anna.token, body: { categorie: ['emergenza'] } });
    await attesa(5500);
    await chiama('/api/notifiche/prova', { method: 'POST', token: anna.token, body: {} });
    await attesa(1200);
    verifica('e chi toglie quella categoria nel profilo non li riceve più', scritto(5001, /Prova degli avvisi/).length === 1);

    finto.bloccate.add('5001');
    await chiama('/api/chiamate', { method: 'POST', token: admin, body: { criterio: 'scelti', persone: [anna.id], minuti_attesa: 10 } });
    verifica('chi blocca il bot viene scollegato invece di riprovare', await aspetta(async () => (await chiama('/api/telegram/mio', { token: anna.token })).corpo?.collegato === false));
    finto.bloccate.delete('5001');

    const link2 = (await chiama('/api/telegram/mio/codice', { method: 'POST', token: anna.token })).corpo.link;
    await manda({ message: { message_id: 6, chat: { id: 5001, type: 'private' }, from: { id: 5001 }, text: `/start ${new URL(link2).searchParams.get('start')}` } });
    await aspetta(async () => (await chiama('/api/telegram/mio', { token: anna.token })).corpo?.collegato === true);
    await manda({ message: { message_id: 7, chat: { id: 5001, type: 'private' }, from: { id: 5001 }, text: '/stop' } });
    verifica('/stop scollega', await aspetta(async () => (await chiama('/api/telegram/mio', { token: anna.token })).corpo?.collegato === false));

    finto.migrate.set(String(GRUPPO), -1009999999999);
    await chiama('/api/chiamate', { method: 'POST', token: admin, body: { criterio: 'tutti', minuti_attesa: 10 } });
    verifica('un gruppo diventato supergruppo si segue da solo', !!(await aspetta(() => scritto(-1009999999999, /Chiamata dei volontari/).length)));
    finto.migrate.delete(String(GRUPPO));
    await manda({ my_chat_member: { chat: { id: -1009999999999, type: 'supergroup' }, new_chat_member: { status: 'kicked', user: { id: BOT.id } } } });
    verifica('se il bot viene tolto dal gruppo il riquadro lo dice', await aspetta(async () => (await chiama('/api/sistema/telegram', { token: admin })).corpo?.gruppo_perso === true));

    const log = await pool.query("SELECT details FROM audit_log WHERE action LIKE 'telegram.%' ORDER BY id DESC LIMIT 20");
    verifica('il codice del bot e i codici di collegamento non finiscono nel registro', !JSON.stringify(log.rows).includes(TOKEN.split(':')[1]) && !JSON.stringify(log.rows).includes(codiceAnna));

    const scollega = await chiama('/api/sistema/telegram', { method: 'DELETE', token: admin });
    verifica('"Scollega" toglie il webhook e il codice', scollega.stato === 200 && finto.di('deleteWebhook').length >= 1
        && (await chiama('/api/sistema/telegram', { token: admin })).corpo?.configurato === false);
    verifica('e da lì il webhook non accetta più niente', await manda({ message: { chat: { id: 1 }, text: '/start' } }) === 401);
} finally {
    if (emergenzaAperta) await chiama('/api/emergencies/close', { method: 'POST', token: admin, body: {} });
    await chiama('/api/sistema/telegram', { method: 'DELETE', token: admin }).catch(() => {});
    for (const p of persone) await chiama(`/api/users/${p.id}`, { method: 'DELETE', token: admin });
    await finto.chiudi();
    await pool.end();
}

console.log(falliti ? `\n${falliti} verifiche fallite.` : '\nTutte le verifiche superate.');
process.exit(falliti ? 1 : 0);
