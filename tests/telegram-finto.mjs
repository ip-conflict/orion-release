// Un Telegram finto per le prove, senza uscire su internet: riconosce un solo bot, raccoglie le chiamate
// all'interfaccia dei bot e risponde come Telegram, compresi gli errori che ORION deve saper gestire.
// Le chat in `bloccate` rispondono 403 come chi ha bloccato il bot; quelle in `migrate` dicono il nuovo
// identificativo del supergruppo.
//
//   node tests/telegram-finto.mjs 3094
// e il server con ORION_TELEGRAM_URL=http://127.0.0.1:3094

import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

export const BOT = { id: 123456789, is_bot: true, first_name: 'ORION prova', username: 'orion_prova_bot' };
export const TOKEN = `${BOT.id}:AAHfintoTokenDiProva_0123456789abcdefXYZ`;

export function servi(porta) {
    const chiamate = [];
    const bloccate = new Set();
    const migrate = new Map();
    const testi = new Map();
    let prossimo = 100;
    const server = http.createServer((req, res) => {
        let corpo = '';
        req.on('data', c => { corpo += c; });
        req.on('end', () => {
            const rispondi = (stato, o) => { res.writeHead(stato, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
            const m = /^\/bot([^/]+)\/(\w+)$/.exec(req.url || '');
            if (!m || req.method !== 'POST') return rispondi(404, { ok: false, error_code: 404, description: 'Not Found' });
            const [, token, metodo] = m;
            let dati = {};
            try { dati = corpo ? JSON.parse(corpo) : {}; } catch { return rispondi(400, { ok: false, error_code: 400, description: 'Bad Request: invalid JSON' }); }
            chiamate.push({ metodo, token, corpo: dati, il: Date.now() });
            if (token !== TOKEN) return rispondi(401, { ok: false, error_code: 401, description: 'Unauthorized' });
            const chat = String(dati.chat_id ?? '');
            if (metodo === 'getMe') return rispondi(200, { ok: true, result: BOT });
            if (['setWebhook', 'deleteWebhook', 'answerCallbackQuery'].includes(metodo)) return rispondi(200, { ok: true, result: true });
            if (metodo === 'sendMessage' || metodo === 'editMessageText') {
                if (bloccate.has(chat)) return rispondi(403, { ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' });
                if (migrate.has(chat)) {
                    return rispondi(400, { ok: false, error_code: 400, description: 'Bad Request: group chat was upgraded to a supergroup chat', parameters: { migrate_to_chat_id: migrate.get(chat) } });
                }
                const id = metodo === 'sendMessage' ? prossimo++ : Number(dati.message_id);
                const chiave = `${chat}:${id}`;
                if (metodo === 'editMessageText' && testi.get(chiave) === dati.text) {
                    return rispondi(400, { ok: false, error_code: 400, description: 'Bad Request: message is not modified' });
                }
                testi.set(chiave, dati.text);
                return rispondi(200, { ok: true, result: { message_id: id, chat: { id: Number(chat) }, date: Math.floor(Date.now() / 1000), text: dati.text } });
            }
            return rispondi(400, { ok: false, error_code: 400, description: `Bad Request: method ${metodo} not found` });
        });
    });
    return new Promise((ok) => server.listen(porta, '127.0.0.1', () => ok({
        chiamate, bloccate, migrate,
        di: (metodo) => chiamate.filter(c => c.metodo === metodo),
        chiudi: () => new Promise(r => server.close(r))
    })));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const porta = Number(process.argv[2] || 3094);
    await servi(porta);
    console.log(`Telegram finto su http://127.0.0.1:${porta}`);
}
