// Il disegno si calcola una volta, come elenco di forme, e si traduce in pdfMake per la
// stampa e in SVG per il configuratore: quello che si vede è quello che si stampa.
// Va caricato dopo pdfmake, vfs_fonts, codice-barre.js e qrcode.min.js.

(function () {
    const W = 243, H = 153;
    // Una stampante per tesserini a 300 dpi.
    const PUNTO = 72 / 300;
    // Code 128 di un codice fiscale: sempre 211 moduli, più dieci bianchi per lato.
    const MODULI_CF = 211, RISPETTO = 10;
    // Roboto, il carattere di pdfMake.
    const RIGA = 1.2, ASCESA = 0.928;

    const COLORI = {
        sfondo: '#ffffff',
        fascia_alta: '#0b1f3a',
        fascia_ente: '#0f505e',
        fascia_qualifica: '#ffcc00',
        nome: '#f4c430',
        distretto: '#ffffff',
        titolo: '#0b1f3a',
        ente: '#ffffff',
        qualifica: '#0b1f3a'
    };
    const NOMI_COLORI = {
        sfondo: 'Sfondo', fascia_alta: 'Fascia in alto', fascia_ente: "Fascia dell'ente", fascia_qualifica: 'Fascia della qualifica',
        nome: 'Nome', distretto: 'Distretto', titolo: 'Scritta centrale', ente: "Nome dell'ente", qualifica: 'Qualifica'
    };
    const TESTI = { titolo: 'PROTEZIONE CIVILE', qualifica: 'VOLONTARIO' };

    const ELEMENTI = [
        { id: 'fascia_alta', nome: 'Fascia in alto', fascia: true, min: [20, 6], nascondibile: true, colori: ['fascia_alta'] },
        { id: 'fascia_ente', nome: "Fascia dell'ente", fascia: true, min: [20, 6], nascondibile: true, colori: ['fascia_ente'] },
        { id: 'fascia_qualifica', nome: 'Fascia della qualifica', fascia: true, min: [20, 6], nascondibile: true, colori: ['fascia_qualifica'] },
        { id: 'foto', nome: 'Foto', min: [34, 40], colori: [] },
        { id: 'qr', nome: 'QR di verifica', min: [38, 38], quadrato: true, colori: [], retro: true },
        { id: 'titolo', nome: 'Scritta centrale', min: [20, 6], nascondibile: true, colori: ['titolo'], testo: 'titolo', retro: true },
        { id: 'loghi', nome: 'Loghi', min: [16, 12], nascondibile: true, colori: [], retro: true },
        { id: 'codice', nome: 'Codice fiscale (codice a barre)', min: [(MODULI_CF + 2 * RISPETTO) * 3 * PUNTO, 16], colori: [], retro: true },
        { id: 'nome', nome: 'Nome e cognome', min: [30, 7], colori: ['nome'] },
        { id: 'distretto', nome: 'Distretto', min: [20, 5], nascondibile: true, colori: ['distretto'] },
        { id: 'ente', nome: "Nome dell'ente", min: [20, 5], nascondibile: true, colori: ['ente'] },
        { id: 'qualifica', nome: 'Qualifica', min: [20, 6], nascondibile: true, colori: ['qualifica'], testo: 'qualifica' },
        { id: 'bandiera_it', nome: 'Bandiera italiana', min: [9, 6], nascondibile: true, colori: [], retro: true },
        { id: 'bandiera_ue', nome: 'Bandiera europea', min: [9, 6], nascondibile: true, colori: [], retro: true }
    ];
    const PER_ID = Object.fromEntries(ELEMENTI.map(e => [e.id, e]));

    function automatiche(v) {
        const NAVY_H = 32, TEAL_Y = 104, TEAL_H = 18, YELLOW_Y = 122;
        const BIANCO_Y = NAVY_H, BIANCO_H = TEAL_Y - NAVY_H;
        const FOTO_W = 55, FOTO_H = 66, FOTO_X = W - 8 - FOTO_W, FOTO_Y = BIANCO_Y + (BIANCO_H - FOTO_H) / 2;
        const B_W = 27, B_H = 18, B_Y = YELLOW_Y + (H - YELLOW_Y - B_H) / 2, ITA_X = 10, UE_X = W - 10 - B_W;
        const zona = v.codice ? { y: BIANCO_Y + 3, h: 44 } : { y: BIANCO_Y, h: BIANCO_H };
        const QR = v.codice ? 44 : 58, QR_X = 8, QR_Y = zona.y + (zona.h - QR) / 2;
        const cx = v.qr ? QR_X + QR + 4 : 8, cw = FOTO_X - 6 - cx;
        const ts = Math.min(v.qr ? (v.codice ? 11 : 12) : (v.codice ? 12.5 : 15), cw / 9.3);
        const lato = v.qr ? (v.codice ? 27 : 36) : (v.codice ? 25 : 42);
        const cy = zona.y + (zona.h - (ts * RIGA + 5 + lato)) / 2;
        return {
            fascia_alta: { x: 0, y: 0, w: W, h: NAVY_H },
            fascia_ente: { x: 0, y: TEAL_Y, w: W, h: TEAL_H },
            fascia_qualifica: { x: 0, y: YELLOW_Y, w: W, h: H - YELLOW_Y },
            foto: { x: FOTO_X, y: FOTO_Y, w: FOTO_W, h: FOTO_H },
            qr: { x: QR_X, y: QR_Y, w: QR, h: QR },
            titolo: { x: cx, y: cy, w: cw, h: ts * RIGA },
            loghi: { x: cx, y: cy + ts * RIGA + 5, w: cw, h: lato },
            codice: { x: 4, y: zona.y + zona.h + 3, w: FOTO_X - 2 - 4, h: 21.6 },
            nome: { x: 8, y: 4.5, w: W - 16, h: 13 * RIGA },
            distretto: { x: 8, y: 19.5, w: W - 16, h: 7.5 * RIGA },
            ente: { x: 8, y: TEAL_Y + 4, w: W - 16, h: 9 * RIGA },
            qualifica: { x: ITA_X + B_W + 4, y: B_Y, w: UE_X - ITA_X - B_W - 8, h: 15 * RIGA },
            bandiera_it: { x: ITA_X, y: B_Y, w: B_W, h: B_H },
            bandiera_ue: { x: UE_X, y: B_Y, w: B_W, h: B_H }
        };
    }

    // Sul retro ci sono solo gli elementi spostati lì: il codice a barre largo
    // in basso, sopra il QR con scritta e loghi accanto, le bandiere in fondo.
    function automaticheRetro(r) {
        const M = 8, B_W = 27, B_H = 18, CODICE_H = 32;
        const bandiere = r.bandiera_it || r.bandiera_ue;
        const fondo = bandiere ? H - M - B_H - 6 : H - M;
        const sopra = r.qr || r.titolo || r.loghi;
        const zona = { y: M, h: (r.codice ? fondo - CODICE_H - 8 : fondo) - M };
        const accanto = r.titolo || r.loghi;
        const QR = Math.min(58, zona.h);
        const cx = r.qr ? M + QR + 8 : M, cw = W - M - cx;
        const ts = Math.min(15, cw / 9.3);
        const lato = Math.min(42, zona.h - (r.titolo ? ts * RIGA + 5 : 0));
        const cy = zona.y + (zona.h - ((r.titolo ? ts * RIGA : 0) + (r.titolo && r.loghi ? 5 : 0) + (r.loghi ? lato : 0))) / 2;
        return {
            qr: { x: accanto ? M : (W - QR) / 2, y: zona.y + (zona.h - QR) / 2, w: QR, h: QR },
            titolo: { x: cx, y: cy, w: cw, h: ts * RIGA },
            loghi: { x: cx, y: r.titolo ? cy + ts * RIGA + 5 : cy, w: cw, h: lato },
            codice: { x: M, y: sopra ? fondo - CODICE_H : M + (fondo - M - CODICE_H) / 2, w: W - 2 * M, h: CODICE_H },
            bandiera_it: { x: 10, y: H - M - B_H, w: B_W, h: B_H },
            bandiera_ue: { x: W - 10 - B_W, y: H - M - B_H, w: B_W, h: B_H }
        };
    }

    const COLORE = /^#[0-9a-f]{6}$/i;
    function normalizza(grezzo) {
        let m = grezzo;
        if (typeof m === 'string') { try { m = m.trim() ? JSON.parse(m) : {}; } catch { m = {}; } }
        if (!m || typeof m !== 'object' || Array.isArray(m)) m = {};
        const colori = { ...COLORI };
        for (const k of Object.keys(COLORI)) if (COLORE.test(m.colori?.[k] || '')) colori[k] = m.colori[k].toLowerCase();
        const testi = { ...TESTI };
        for (const k of Object.keys(TESTI)) {
            const t = m.testi?.[k];
            if (typeof t === 'string' && t.trim() && t.length <= 40) testi[k] = t.trim();
        }
        let posizioni = null;
        if (m.posizioni && typeof m.posizioni === 'object') {
            posizioni = {};
            for (const e of ELEMENTI) {
                const p = m.posizioni[e.id];
                if (!p || ![p.x, p.y, p.w, p.h].every(Number.isFinite)) continue;
                const w = Math.min(W, Math.max(e.min[0], p.w)), h = Math.min(H, Math.max(e.min[1], p.h));
                posizioni[e.id] = {
                    x: Math.min(W - w, Math.max(0, p.x)), y: Math.min(H - h, Math.max(0, p.y)),
                    w: e.quadrato ? Math.min(w, h) : w, h: e.quadrato ? Math.min(w, h) : h
                };
            }
            if (!Object.keys(posizioni).length) posizioni = null;
        }
        const nascosti = Array.isArray(m.nascosti) ? [...new Set(m.nascosti.filter(id => PER_ID[id]?.nascondibile))] : [];
        const retro = Array.isArray(m.retro) ? [...new Set(m.retro.filter(id => PER_ID[id]?.retro))] : [];
        return { colori, testi, posizioni, nascosti, retro };
    }

    let misuratore = null;
    let pronto = null;
    function caratteri() {
        if (pronto) return pronto;
        pronto = (async () => {
            // vfs_fonts.js dichiara una globale "vfs"; pdfMake 0.2 la copia senza esporla.
            const vfs = window.pdfMake?.vfs || window.vfs;
            if (!vfs || typeof FontFace === 'undefined') return false;
            const carica = async (famiglia, file) => {
                const dati = vfs[file];
                if (!dati) return false;
                const byte = Uint8Array.from(atob(typeof dati === 'string' ? dati : ''), c => c.charCodeAt(0));
                const f = new FontFace(famiglia, byte.buffer);
                await f.load();
                document.fonts.add(f);
                return true;
            };
            try {
                const ok = await carica('OrionTesserinoMedium', 'Roboto-Medium.ttf') && await carica('OrionTesserinoRegular', 'Roboto-Regular.ttf');
                if (ok) misuratore = document.createElement('canvas').getContext('2d');
                return ok;
            } catch { return false; }
        })();
        return pronto;
    }
    function larghezza(testo, grassetto) {
        // Sul server (src/tesserinoServer.js) misura pdfkit, con gli stessi caratteri di pdfMake.
        if (typeof window.misuraTesto === 'function') return window.misuraTesto(testo, grassetto);
        if (!misuratore) return testo.length * (grassetto ? 0.64 : 0.56);
        misuratore.font = `100px ${grassetto ? 'OrionTesserinoMedium' : 'OrionTesserinoRegular'}`;
        return misuratore.measureText(testo).width / 100;
    }

    function testo(p, contenuto, o) {
        const spazio = o.spaziatura || 0;
        const perPunto = larghezza(contenuto, o.grassetto) + spazio * contenuto.length;
        const corpo = Math.max(1, Math.min(p.h / RIGA, perPunto > 0 ? p.w / perPunto : p.h));
        return { tipo: 'testo', x: p.x, y: p.y + (p.h - corpo * RIGA) / 2, w: p.w, h: corpo * RIGA, corpo, testo: contenuto,
            colore: o.colore, grassetto: !!o.grassetto, allinea: o.allinea || 'center', spaziatura: spazio * corpo };
    }

    function segnapostoFoto(p) {
        const cx = p.x + p.w / 2, cy = p.y + p.h * (68 / 66), r = p.w * 0.4;
        const a0 = Math.asin(Math.max(-1, Math.min(1, (p.y + p.h - cy) / r)));
        const punti = Array.from({ length: 41 }, (_, k) => {
            const a = Math.PI - a0 + (k / 40) * (Math.PI + 2 * a0);
            return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
        });
        return [
            { tipo: 'rett', x: p.x, y: p.y, w: p.w, h: p.h, colore: '#e2e8f0' },
            { tipo: 'ellisse', cx, cy: p.y + p.h * (24 / 66), rx: p.w * 0.2, ry: p.h * (12 / 66), colore: '#94a3b8' },
            { tipo: 'poligono', punti, colore: '#94a3b8' }
        ];
    }

    function bandiera(p, europea) {
        // Proporzioni ufficiali 3:2.
        const w = Math.min(p.w, p.h * 1.5), h = w / 1.5, x = p.x + (p.w - w) / 2, y = p.y + (p.h - h) / 2;
        if (!europea) return [
            { tipo: 'rett', x, y, w: w / 3, h, colore: '#009246' },
            { tipo: 'rett', x: x + w / 3, y, w: w / 3, h, colore: '#ffffff' },
            { tipo: 'rett', x: x + 2 * w / 3, y, w: w / 3, h, colore: '#ce2b37' }
        ];
        const stella = (sx, sy, r) => ({
            tipo: 'poligono', colore: '#ffcc00',
            punti: Array.from({ length: 10 }, (_, k) => {
                const raggio = k % 2 === 0 ? r : r * 0.382, a = -Math.PI / 2 + (k * Math.PI) / 5;
                return [sx + raggio * Math.cos(a), sy + raggio * Math.sin(a)];
            })
        });
        return [
            { tipo: 'rett', x, y, w, h, colore: '#003399' },
            ...Array.from({ length: 12 }, (_, k) => {
                const a = (Math.PI * 2 * k) / 12 - Math.PI / 2;
                return stella(x + w / 2 + (h / 3) * Math.cos(a), y + h / 2 + (h / 3) * Math.sin(a), h / 18);
            })
        ];
    }

    function codiceBarre(p, cf) {
        const barre = window.codice128(cf);
        const corpoTesto = Math.min(9, Math.max(4.5, p.h * 0.255));
        const altezza = Math.max(4, p.h - corpoTesto * RIGA - 1);
        // Ogni modulo un numero intero di punti della stampante: barre nette.
        const modulo = Math.max(1, Math.min(5, Math.floor(p.w / (barre.moduli + 2 * RISPETTO) / PUNTO))) * PUNTO;
        const inizio = Math.round((p.x + (p.w - barre.moduli * modulo) / 2) / PUNTO) * PUNTO;
        const margine = RISPETTO * modulo;
        return [
            // Su un colore il lettore non legge.
            { tipo: 'rett', x: inizio - margine, y: p.y, w: barre.moduli * modulo + 2 * margine, h: p.h, colore: '#ffffff' },
            { tipo: 'barre', x: inizio, y: p.y, h: altezza, modulo, barre },
            { tipo: 'testo', x: p.x, y: p.y + altezza + 1, w: p.w, h: corpoTesto * RIGA, corpo: corpoTesto, testo: cf,
                colore: '#0f172a', grassetto: true, allinea: 'center', spaziatura: corpoTesto * 0.25 }
        ];
    }

    // pdfMake arrotonda il modulo del QR a punti interi: 33 moduli in 58 punti
    // diventano 33 punti. La matrice la dà qrcodejs, che la tiene in _oQRCode.
    let ultimoQr = null;
    function moduliQr(valore) {
        if (ultimoQr?.valore === valore) return ultimoQr.moduli;
        if (typeof window.QRCode !== 'function') return null;
        try {
            const q = new window.QRCode(document.createElement('div'), { text: valore, width: 8, height: 8, correctLevel: window.QRCode.CorrectLevel.L })._oQRCode;
            const n = q.getModuleCount();
            const moduli = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => q.isDark(r, c)));
            ultimoQr = { valore, moduli };
            return moduli;
        } catch { return null; }
    }

    function codiceQr(p, valore) {
        const lato = Math.min(p.w, p.h);
        const moduli = moduliQr(valore);
        if (!moduli) {
            const x = p.x + (p.w - lato) / 2, y = p.y + (p.h - lato) / 2;
            return [{ tipo: 'rett', x: x - 2, y: y - 2, w: lato + 4, h: lato + 4, colore: '#ffffff' }, { tipo: 'qr', x, y, lato, valore }];
        }
        // Come le barre: ogni modulo un numero intero di punti della stampante.
        const modulo = Math.max(1, Math.floor(lato / moduli.length / PUNTO)) * PUNTO, q = moduli.length * modulo;
        const x = Math.round((p.x + (p.w - q) / 2) / PUNTO) * PUNTO, y = Math.round((p.y + (p.h - q) / 2) / PUNTO) * PUNTO;
        const righe = [];
        moduli.forEach((riga, i) => {
            for (let j = 0; j < riga.length; j++) {
                if (!riga[j]) continue;
                let k = j;
                while (k < riga.length && riga[k]) k++;
                righe.push({ x: j * modulo, y: i * modulo, w: (k - j) * modulo, h: modulo });
                j = k;
            }
        });
        return [{ tipo: 'rett', x: x - 2, y: y - 2, w: q + 4, h: q + 4, colore: '#ffffff' }, { tipo: 'moduli', x, y, righe }];
    }

    function varianti(dati) {
        return { qr: !!dati.qr, codice: !!dati.cf, ente: !!String(dati.ente || '').trim() };
    }

    const facciata = (m, id) => m.retro.includes(id) ? 'retro' : 'fronte';

    // Il retro è facoltativo: c'è solo se qualcosa di visibile è stato messo lì.
    function conRetro(modello) {
        const m = normalizza(modello);
        return m.retro.some(id => !m.nascosti.includes(id));
    }

    // Ogni posizione è sulla facciata del suo elemento.
    function posizioni(modello, v) {
        const m = normalizza(modello);
        const base = m.posizioni ? { qr: true, codice: true, ente: true } : v;
        const dietro = (id) => m.retro.includes(id) && !m.nascosti.includes(id);
        const fronte = automatiche({ ...base, qr: base.qr && !dietro('qr'), codice: base.codice && !dietro('codice') });
        const retro = automaticheRetro({
            qr: base.qr && dietro('qr'), codice: base.codice && dietro('codice'), titolo: dietro('titolo'),
            loghi: dietro('loghi'), bandiera_it: dietro('bandiera_it'), bandiera_ue: dietro('bandiera_ue')
        });
        const auto = Object.fromEntries(ELEMENTI.map(e => [e.id, (facciata(m, e.id) === 'retro' ? retro : fronte)[e.id]]));
        return m.posizioni ? { ...auto, ...m.posizioni } : auto;
    }

    function componi(modello, dati, faccia = 'fronte') {
        const m = normalizza(modello);
        const v = varianti(dati);
        const pos = posizioni(m, v);
        const c = m.colori;
        const visibile = (id) => !m.nascosti.includes(id) && facciata(m, id) === faccia;
        const forme = [{ tipo: 'rett', x: 0, y: 0, w: W, h: H, colore: c.sfondo, sfondo: true }];
        const aggiungi = (id, ...f) => f.flat().forEach(x => forme.push({ ...x, elemento: id }));
        const nome = String(dati.nome || '').trim().toUpperCase();
        const distretto = String(dati.distretto || '').trim();
        const ente = String(dati.ente || '').trim().toUpperCase();
        const loghi = (dati.loghi || []).filter(Boolean);

        for (const e of ELEMENTI) {
            const p = pos[e.id];
            if (!p || !visibile(e.id)) continue;
            switch (e.id) {
                case 'fascia_alta': case 'fascia_qualifica':
                    aggiungi(e.id, { tipo: 'rett', ...p, colore: c[e.id], sfondo: true }); break;
                case 'fascia_ente':
                    if (v.ente) aggiungi(e.id, { tipo: 'rett', ...p, colore: c.fascia_ente, sfondo: true }); break;
                case 'foto':
                    // Il web ritaglia la foto prima; il server, senza canvas, lascia ritagliare a pdfMake (copri).
                    aggiungi(e.id, dati.foto ? { tipo: 'immagine', ...p, src: dati.foto, riempi: true, copri: !!dati.fotoDaRitagliare } : segnapostoFoto(p)); break;
                case 'qr': if (v.qr) aggiungi(e.id, codiceQr(p, dati.qr)); break;
                case 'titolo':
                    aggiungi(e.id, testo(p, m.testi.titolo, { colore: c.titolo, grassetto: true })); break;
                case 'loghi': if (loghi.length) {
                    const n = loghi.length, lato = Math.min(p.h, p.w / (n + 0.3 * (n - 1))), spazio = lato * 0.3;
                    const x0 = p.x + (p.w - (n * lato + (n - 1) * spazio)) / 2, y0 = p.y + (p.h - lato) / 2;
                    aggiungi(e.id, loghi.map((src, i) => ({ tipo: 'immagine', x: x0 + i * (lato + spazio), y: y0, w: lato, h: lato, src })));
                } break;
                case 'codice':
                    if (v.codice && typeof window.codice128 === 'function') aggiungi(e.id, codiceBarre(p, dati.cf)); break;
                case 'nome':
                    if (nome) aggiungi(e.id, testo(p, nome, { colore: c.nome, grassetto: true, allinea: 'left' })); break;
                case 'distretto':
                    if (distretto) aggiungi(e.id, testo(p, distretto, { colore: c.distretto, allinea: 'left' })); break;
                case 'ente':
                    if (v.ente) aggiungi(e.id, testo(p, ente, { colore: c.ente, grassetto: true })); break;
                case 'qualifica':
                    aggiungi(e.id, testo(p, dati.qualifica || m.testi.qualifica, { colore: c.qualifica, grassetto: true, spaziatura: 2 / 15 })); break;
                case 'bandiera_it': aggiungi(e.id, bandiera(p, false)); break;
                case 'bandiera_ue': aggiungi(e.id, bandiera(p, true)); break;
            }
        }
        return { forme, posizioni: pos, varianti: v, modello: m, facciata: faccia };
    }

    function facciate(modello, dati) {
        return conRetro(modello) ? [componi(modello, dati, 'fronte'), componi(modello, dati, 'retro')] : [componi(modello, dati)];
    }

    // Una pagina per facciata, nell'ordine dato.
    function inPdf(disegni) {
        const sfondi = [], contenuto = [];
        [].concat(disegni).forEach((disegno, i) => {
            const sfondo = [];
            sfondi.push(sfondo);
            if (i) contenuto.push({ text: '', pageBreak: 'before' });
            aggiungiPagina(disegno, sfondo, contenuto);
        });
        return {
            pageSize: { width: W, height: H },
            pageMargins: [0, 0, 0, 0],
            // pdfMake impila i disegni separati, che finirebbero fuori dal tesserino.
            background: (pagina) => ({ canvas: sfondi[pagina - 1] || [] }),
            content: contenuto
        };
    }

    function aggiungiPagina(disegno, sfondo, contenuto) {
        for (const f of disegno.forme) {
            if (f.tipo === 'rett' && f.sfondo) { sfondo.push({ type: 'rect', x: f.x, y: f.y, w: f.w, h: f.h, color: f.colore }); continue; }
            switch (f.tipo) {
                case 'rett': contenuto.push({ canvas: [{ type: 'rect', x: 0, y: 0, w: f.w, h: f.h, color: f.colore }], absolutePosition: { x: f.x, y: f.y } }); break;
                case 'ellisse': contenuto.push({ canvas: [{ type: 'ellipse', x: f.rx, y: f.ry, r1: f.rx, r2: f.ry, color: f.colore }], absolutePosition: { x: f.cx - f.rx, y: f.cy - f.ry } }); break;
                case 'poligono': {
                    const x0 = Math.min(...f.punti.map(p => p[0])), y0 = Math.min(...f.punti.map(p => p[1]));
                    contenuto.push({ canvas: [{ type: 'polyline', closePath: true, lineWidth: 0, color: f.colore, points: f.punti.map(p => ({ x: p[0] - x0, y: p[1] - y0 })) }], absolutePosition: { x: x0, y: y0 } });
                    break;
                }
                case 'testo':
                    // Con la sola posizione assoluta pdfMake centrerebbe sul resto della pagina.
                    contenuto.push({ columns: [{ width: f.w, text: f.testo, fontSize: f.corpo, bold: f.grassetto, color: f.colore, alignment: f.allinea,
                        characterSpacing: f.spaziatura || undefined, noWrap: true, lineHeight: 1 }], absolutePosition: { x: f.x, y: f.y + (f.h - f.corpo * 1.172) / 2 } });
                    break;
                case 'immagine':
                    if (f.copri) { contenuto.push({ image: f.src, cover: { width: f.w, height: f.h, align: 'center', valign: 'center' }, absolutePosition: { x: f.x, y: f.y } }); break; }
                    contenuto.push(f.riempi ? { image: f.src, width: f.w, height: f.h, absolutePosition: { x: f.x, y: f.y } }
                        : { image: f.src, fit: [f.w, f.h], absolutePosition: { x: f.x, y: f.y } });
                    break;
                case 'qr': contenuto.push({ qr: f.valore, fit: f.lato, absolutePosition: { x: f.x, y: f.y } }); break;
                case 'moduli': contenuto.push({ canvas: f.righe.map(r => ({ type: 'rect', ...r, color: '#000000' })), absolutePosition: { x: f.x, y: f.y } }); break;
                case 'barre': contenuto.push({ canvas: f.barre.map(b => ({ type: 'rect', x: b.x * f.modulo, y: 0, w: b.w * f.modulo, h: f.h, color: '#000000' })), absolutePosition: { x: f.x, y: f.y } }); break;
            }
        }
    }

    // Niente markup composto a mano: testi e immagini arrivano dai dati.
    const NS = 'http://www.w3.org/2000/svg';
    const n = (x) => String(Math.round(x * 100) / 100);
    function nodo(nome, attributi) {
        const e = document.createElementNS(NS, nome);
        for (const [k, v] of Object.entries(attributi)) if (v !== undefined && v !== null) e.setAttribute(k, v);
        return e;
    }
    function inSvg(disegno) {
        const g = nodo('g', {});
        for (const f of disegno.forme) {
            switch (f.tipo) {
                case 'rett': g.appendChild(nodo('rect', { x: n(f.x), y: n(f.y), width: n(f.w), height: n(f.h), fill: f.colore })); break;
                case 'ellisse': g.appendChild(nodo('ellipse', { cx: n(f.cx), cy: n(f.cy), rx: n(f.rx), ry: n(f.ry), fill: f.colore })); break;
                case 'poligono': g.appendChild(nodo('polygon', { points: f.punti.map(p => `${n(p[0])},${n(p[1])}`).join(' '), fill: f.colore })); break;
                case 'testo': {
                    const x = f.allinea === 'left' ? f.x : f.allinea === 'right' ? f.x + f.w : f.x + f.w / 2;
                    const t = nodo('text', {
                        x: n(x), y: n(f.y + (f.h - f.corpo * 1.172) / 2 + f.corpo * ASCESA),
                        'font-family': `${f.grassetto ? 'OrionTesserinoMedium' : 'OrionTesserinoRegular'}, Roboto, sans-serif`,
                        'font-weight': f.grassetto ? '500' : '400', 'font-size': n(f.corpo), fill: f.colore,
                        'text-anchor': f.allinea === 'left' ? 'start' : f.allinea === 'right' ? 'end' : 'middle',
                        'letter-spacing': f.spaziatura ? n(f.spaziatura) : undefined, style: 'white-space:pre'
                    });
                    t.textContent = f.testo;
                    g.appendChild(t);
                    break;
                }
                case 'immagine':
                    g.appendChild(nodo('image', { href: f.src, x: n(f.x), y: n(f.y), width: n(f.w), height: n(f.h),
                        preserveAspectRatio: f.riempi ? 'xMidYMid slice' : 'xMinYMin meet' }));
                    break;
                case 'qr': g.appendChild(nodo('rect', { x: n(f.x), y: n(f.y), width: n(f.lato), height: n(f.lato), fill: '#cbd5e1' })); break;
                case 'moduli': {
                    const q = nodo('g', { transform: `translate(${n(f.x)} ${n(f.y)})`, fill: '#000', 'shape-rendering': 'crispEdges' });
                    f.righe.forEach(r => q.appendChild(nodo('rect', { x: n(r.x), y: n(r.y), width: n(r.w), height: n(r.h) })));
                    g.appendChild(q);
                    break;
                }
                case 'barre': {
                    const b = nodo('g', { transform: `translate(${n(f.x)} ${n(f.y)})`, fill: '#000' });
                    f.barre.forEach(x => b.appendChild(nodo('rect', { x: n(x.x * f.modulo), y: '0', width: n(x.w * f.modulo), height: n(f.h) })));
                    g.appendChild(b);
                    break;
                }
            }
        }
        return g;
    }

    window.Tesserino = {
        LARGHEZZA: W, ALTEZZA: H, PUNTO, COLORI, NOMI_COLORI, TESTI, ELEMENTI, PER_ID,
        automatiche, automaticheRetro, normalizza, varianti, posizioni, componi, facciate, conRetro, inPdf, inSvg, nodo, caratteri,
        // Almeno tre punti (0,254 mm) per modulo.
        LARGHEZZA_MINIMA_CODICE: (MODULI_CF + 2 * RISPETTO) * 3 * PUNTO
    };
})();
