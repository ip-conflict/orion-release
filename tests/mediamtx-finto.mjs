// Un MediaMTX finto per le prove del drone: l'API delle dirette e delle connessioni, il WHEP, l'HLS e la
// domanda di autorizzazione a ORION che MediaMTX fa a ogni pilota e a ogni spettatore.
//   import { avviaMediaMtxFinto } from './mediamtx-finto.mjs'   (porta 3096, come in batteria.mjs)

import { randomUUID } from 'crypto';
import http from 'http';

export function avviaMediaMtxFinto({ porta = 3096, orion, segreto }) {
    const dirette = new Map();
    const richieste = [];
    const sessioni = new Set();
    const sessioniHls = new Set();

    // Come MediaMTX: chiede a ORION prima di accettare chi trasmette o chi guarda, dallo stesso ciclo che serve l'API
    // dei percorsi: finché ORION non risponde, l'elenco delle dirette aspetta.
    let inAutorizzazione = Promise.resolve();
    async function autorizza(corpo) {
        let fatto;
        const prima = inAutorizzazione;
        inAutorizzazione = new Promise(r => { fatto = r; });
        await prima;
        try {
            const r = await fetch(`${orion}/api/drone/autorizza?s=${encodeURIComponent(segreto)}`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo)
            });
            return r.status;
        } finally {
            fatto();
        }
    }

    const server = http.createServer(async (req, res) => {
        let corpo = '';
        for await (const pezzo of req) corpo += pezzo;
        richieste.push({ metodo: req.method, url: req.url, autorizzazione: req.headers.authorization || null, corpo });
        const url = new URL(req.url, 'http://x');
        if (req.method === 'GET' && url.pathname === '/v3/paths/list') {
            await inAutorizzazione;
            const items = [...dirette.entries()].map(([name, d]) => ({ name, ready: true, readyTime: d.da, bytesReceived: d.byte, tracks: d.tracce }));
            return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ itemCount: items.length, items }));
        }
        // Ogni protocollo ha il suo elenco di connessioni, come in MediaMTX: chi trasmette in SRT non sta fra quelle RTMP.
        const elenco = /^\/v3\/(rtmp|srt)conns\/list$/.exec(url.pathname);
        if (req.method === 'GET' && elenco) {
            const items = [...dirette.entries()].map(([path, d], i) => ({ id: `conn-${i}-${path.length}`, path, state: 'publish', bytesReceived: d.byte, protocollo: d.protocollo }))
                .filter(c => (c.protocollo || 'rtmp') === elenco[1]).map(({ protocollo, ...c }) => c);
            return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ itemCount: items.length, items }));
        }
        const kick = /^\/v3\/(rtmp|srt)conns\/kick\/(.+)$/.exec(url.pathname);
        if (req.method === 'POST' && kick) {
            const idx = Number(kick[2].split('-')[1]);
            const path = [...dirette.keys()][idx];
            if (path && (dirette.get(path).protocollo || 'rtmp') === kick[1]) dirette.delete(path);
            return res.writeHead(200).end();
        }
        const whep = /^\/((?:drone|sala)\/[^/]+)\/whep$/.exec(url.pathname);
        if (req.method === 'POST' && whep) {
            const [utente, password] = Buffer.from(String(req.headers.authorization || '').replace(/^Basic /, ''), 'base64').toString().split(':');
            const stato = await autorizza({ action: 'read', path: whep[1], protocol: 'webrtc', user: utente || '', password: password || '', ip: '172.20.0.3' });
            if (stato !== 200) return res.writeHead(401).end();
            if (!dirette.has(whep[1])) return res.writeHead(404).end();
            const id = `s${sessioni.size + 1}`;
            sessioni.add(id);
            return res.writeHead(201, { 'Content-Type': 'application/sdp', Location: `/${whep[1]}/whep/${id}` })
                .end('v=0\r\no=- 0 0 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n');
        }
        const hls = /^\/((?:drone|sala)\/[^/]+)\/([^/]+\.(?:m3u8|mp4))$/.exec(url.pathname);
        if (req.method === 'GET' && hls) {
            const [utente, password] = Buffer.from(String(req.headers.authorization || '').replace(/^Basic /, ''), 'base64').toString().split(':');
            const stato = await autorizza({ action: 'read', path: hls[1], protocol: 'hls', user: utente || '', password: password || '', ip: '172.20.0.3' });
            if (stato !== 200) return res.writeHead(401).end();
            if (!dirette.has(hls[1])) return res.writeHead(404).end();
            // Dalla 1.18 MediaMTX dà una sessione nell'indirizzo della playlist, e senza quella risponde 401 a tutto il resto.
            if (hls[2] === 'index.m3u8') {
                const s = randomUUID();
                sessioniHls.add(s);
                return res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' })
                    .end(`#EXTM3U\n#EXT-X-VERSION:9\n#EXT-X-STREAM-INF:BANDWIDTH=3000000,CODECS="avc1.42c01f"\nprova_stream.m3u8?session=${s}\n`);
            }
            if (!sessioniHls.has(url.searchParams.get('session'))) return res.writeHead(401).end();
            if (hls[2].endsWith('.m3u8')) {
                return res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' })
                    .end('#EXTM3U\n#EXT-X-VERSION:9\n#EXT-X-TARGETDURATION:1\n#EXT-X-MAP:URI="prova_init.mp4"\n#EXTINF:1.0,\nprova_seg1.mp4\n');
            }
            return res.writeHead(200, { 'Content-Type': 'video/mp4' }).end(Buffer.alloc(4096, 9));
        }
        const sessione = /^\/(?:drone|sala)\/[^/]+\/whep\/(.+)$/.exec(url.pathname);
        if (sessione && ['DELETE', 'PATCH'].includes(req.method)) {
            if (req.method === 'DELETE') sessioni.delete(sessione[1]);
            return res.writeHead(sessioni.has(sessione[1]) || req.method === 'DELETE' ? 200 : 404).end();
        }
        res.writeHead(404).end();
    });

    return new Promise(pronto => server.listen(porta, '127.0.0.1', () => pronto({
        richieste, sessioni,
        // Un pilota che si collega con l'indirizzo del QR: MediaMTX chiede, e se ORION dice sì la diretta parte.
        async trasmetti(percorso, { protocollo = 'rtmp', tracce = ['H264'], ip = '203.0.113.7' } = {}) {
            const stato = await autorizza({ action: 'publish', path: percorso, protocol: protocollo, user: '', password: '', ip, query: '' });
            if (stato === 200) dirette.set(percorso, { da: new Date().toISOString(), byte: 1000, tracce, protocollo });
            return stato;
        },
        // Come drone-converti.sh: legge drone/<chiave> e scrive sala/<chiave> in RTSP, con le credenziali di ORION.
        async converti(chiave, { modo = 'conversione', da = 'hevc', utente = 'orion', password = segreto } = {}) {
            const stato = await autorizza({ action: 'publish', path: `sala/${chiave}`, protocol: 'rtsp', user: utente, password, ip: '127.0.0.1', query: `modo=${modo}&da=${da}` });
            if (stato === 200) dirette.set(`sala/${chiave}`, { da: new Date().toISOString(), byte: 1000, tracce: ['H264'] });
            return stato;
        },
        // Byte ricevuti da MediaMTX finora: la banda la calcola ORION fra due letture.
        ricevuti(percorso, byte) { if (dirette.has(percorso)) dirette.get(percorso).byte = byte; },
        smetti(percorso) { dirette.delete(percorso); },
        invecchia(percorso, ms) { const d = dirette.get(percorso); if (d) d.da = new Date(Date.parse(d.da) - ms).toISOString(); },
        inOnda(percorso) { return dirette.has(percorso); },
        chiudi() { return new Promise(fatto => server.close(fatto)); }
    })));
}
