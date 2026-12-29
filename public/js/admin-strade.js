(function () {
    const $ = (id) => document.getElementById(id);
    if (!$('strade-territorio')) return;

    const numero = (n) => Math.round(n).toLocaleString('it-IT');
    const mb = (b) => `${(b / 1048576).toLocaleString('it-IT', { maximumFractionDigits: 1 })} MB`;
    const giorno = (d) => new Date(d).toLocaleDateString('it-IT');
    const COLORE = '#2563eb';

    let stato = null;
    let anello = null;
    let mappa = null;
    let forma = null;
    let attesa = null;
    let toccato = false;

    function errore(testo) {
        $('strade-errore').textContent = testo || '';
        $('strade-errore').hidden = !testo;
    }

    const inPoligono = () => $('strade-forma').value === 'poligono';
    const raggio = () => Number($('strade-raggio').value);

    function areaKm2() {
        if (!inPoligono()) return raggio() > 0 ? Math.PI * raggio() ** 2 : 0;
        if (!anello) return 0;
        const lat0 = anello.reduce((s, p) => s + p[1], 0) / anello.length;
        const p = anello.map(([lon, lat]) => [(lon - anello[0][0]) * 111.32 * Math.cos(lat0 * Math.PI / 180), (lat - anello[0][1]) * 111.32]);
        return Math.abs(p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y; }, 0)) / 2;
    }

    function misura() {
        const area = areaKm2();
        const troppo = area > stato.limiti.area_massima_km2 + 1;
        $('strade-misura').textContent = area
            ? `Area ${numero(area)} km², circa ${mb(area * stato.limiti.kb_per_km2 * 1024)} su ogni telefono.${troppo ? ` Troppo grande: al massimo ${numero(stato.limiti.area_massima_km2)} km².` : ''}`
            : '';
        $('strade-misura').style.color = troppo ? 'var(--danger-text)' : '';
        $('strade-salva').disabled = troppo || !area;
    }

    function preparaMappa() {
        if (mappa) return;
        mappa = L.map('strade-mappa').setView(stato.centro ? [stato.centro[1], stato.centro[0]] : [42.5, 12.5], stato.centro ? 9 : 5);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(mappa);
        mappa.on('pm:create', (ev) => {
            anello = ev.layer.toGeoJSON().geometry.coordinates[0].slice(0, -1);
            ev.layer.remove();
            toccato = true;
            disegna();
        });
        // Dentro un pannello appena mostrato Leaflet misura zero.
        new ResizeObserver(() => mappa.invalidateSize()).observe($('strade-mappa'));
    }

    function disegna() {
        forma?.remove();
        forma = null;
        if (inPoligono() && anello) {
            forma = L.polygon(anello.map(([lon, lat]) => [lat, lon]), { color: COLORE });
            forma.on('pm:edit', () => {
                anello = forma.toGeoJSON().geometry.coordinates[0].slice(0, -1);
                toccato = true;
                misura();
            });
        } else if (!inPoligono() && stato.centro && raggio() > 0) {
            forma = L.circle([stato.centro[1], stato.centro[0]], { radius: raggio() * 1000, color: COLORE });
        }
        if (forma) {
            forma.addTo(mappa);
            mappa.fitBounds(forma.getBounds());
            if (inPoligono()) forma.pm.enable({ allowSelfIntersection: false });
        }
        $('strade-raggio-riga').hidden = inPoligono();
        $('strade-raggio-riga').style.display = inPoligono() ? 'none' : 'flex';
        $('strade-disegna').hidden = !inPoligono();
        misura();
    }

    function racconta() {
        const righe = [];
        if (!stato.attivo) righe.push('I Percorsi sicuri sono spenti: le strade non si scaricano.');
        else if (stato.scelto.tipo === 'cerchio' && !stato.centro) righe.push('Manca il centro della mappa: sceglilo più sopra, in Mappa e centro operativo.');
        if (stato.presente) {
            righe.push(`Sui telefoni: ${numero(stato.strade)} strade, ${numero(stato.km)} km, ${mb(stato.byte)}, del ${giorno(stato.generata_il)}${stato.origine === 'caricato' ? ' (file caricato a mano)' : ''}.`);
        } else if (!stato.in_corso) {
            righe.push('Nessuna strada scaricata, per ora.');
        }
        if (stato.in_corso) righe.push(`Scarico in corso: ${stato.in_corso.avanzamento}%. Può durare mezz'ora, si può chiudere la pagina.`);
        else if (stato.attivo && stato.da_aggiornare && stato.emergenza_aperta) righe.push("Il nuovo territorio si scarica alla chiusura dell'emergenza.");
        if (stato.errore && !stato.in_corso) righe.push(`Ultimo tentativo non riuscito: ${stato.errore.messaggio}`);
        $('strade-stato').replaceChildren(...righe.map(t => { const d = document.createElement('div'); d.textContent = t; return d; }));
        $('strade-aggiorna').disabled = !stato.attivo || !!stato.in_corso || stato.emergenza_aperta;
        clearTimeout(attesa);
        if (stato.in_corso) attesa = setTimeout(() => leggi(), 5000);
    }

    function mostra(nuovo) {
        stato = nuovo;
        preparaMappa();
        racconta();
        if (toccato) return;
        $('strade-forma').value = stato.scelto.tipo;
        $('strade-raggio').min = stato.limiti.raggio_minimo_km;
        $('strade-raggio').max = stato.limiti.raggio_massimo_km;
        $('strade-raggio').value = stato.scelto.raggio_km ?? 30;
        anello = stato.scelto.geometria?.coordinates[0].slice(0, -1) ?? anello;
        disegna();
    }

    async function leggi() {
        try { mostra(await fetchApi('/api/mappa/strade')); } catch (e) { $('strade-stato').textContent = e.message; }
    }

    $('strade-forma').addEventListener('change', () => { toccato = true; disegna(); });
    $('strade-raggio').addEventListener('input', () => { toccato = true; disegna(); });
    $('strade-disegna').addEventListener('click', () => {
        errore('');
        forma?.remove();
        forma = null;
        mappa.pm.enableDraw('Polygon', { allowSelfIntersection: false });
    });

    $('strade-salva').addEventListener('click', async () => {
        errore('');
        const corpo = inPoligono()
            ? { tipo: 'poligono', geometria: { type: 'Polygon', coordinates: [[...anello, anello[0]]] } }
            : { tipo: 'cerchio', raggio_km: raggio() };
        try {
            const nuovo = await fetchApi('/api/mappa/strade/territorio', { method: 'PUT', body: JSON.stringify(corpo) });
            toccato = false;
            mostra(nuovo);
            notifica('Territorio salvato.', 'successo');
        } catch (e) { errore(e.message); }
    });

    $('strade-aggiorna').addEventListener('click', async () => {
        errore('');
        try { mostra(await fetchApi('/api/mappa/strade/aggiorna', { method: 'POST' })); } catch (e) { errore(e.message); }
    });

    $('strade-file').addEventListener('change', async () => {
        const file = $('strade-file').files[0];
        if (!file) return;
        errore('');
        try {
            const r = await fetch('/api/mappa/strade/file', {
                method: 'POST', body: file, credentials: 'same-origin',
                headers: { 'Content-Type': 'application/octet-stream', ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}) }
            });
            const dati = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(dati.message || `Errore ${r.status}`);
            mostra(dati);
            notifica('Strade caricate.', 'successo');
        } catch (e) {
            errore(e.message);
        } finally {
            $('strade-file').value = '';
        }
    });

    document.addEventListener('modulo-cambiato', (e) => { if (e.detail.chiave === 'percorsi_enabled') leggi(); });
    leggi();
})();
