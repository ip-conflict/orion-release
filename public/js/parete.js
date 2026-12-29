// Lo schermo a parete: legge e basta, si aggiorna da solo con gli eventi della sala.
(function () {
    const CHIAVE_VISTA = 'orion.parete.vista';
    const $ = (id) => document.getElementById(id);
    let mappa = null, livelloSegnalazioni = null, livelloSquadre = null, livelloElementi = null;
    let impostazioni = {};
    let emergenza = null;
    let inAttesa = null;

    const COLORI_ELEMENTI = { strada_chiusa: '#dc2626', zona_interdetta: '#b91c1c' };

    function ora() {
        $('parete-ora').textContent = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    }

    function vistaSalvata() {
        try {
            const v = JSON.parse(localStorage.getItem(CHIAVE_VISTA));
            return Number.isFinite(v?.lat) && Number.isFinite(v?.lon) && Number.isFinite(v?.zoom) ? v : null;
        } catch { return null; }
    }

    // La mappa non si sposta mai da sola, perché chi la guarda da lontano si orienta sui posti che conosce;
    // se in sala la si sistema a mano, quella vista resta per questo schermo.
    function preparaMappa() {
        const salvata = vistaSalvata();
        const centro = salvata ? [salvata.lat, salvata.lon] : [Number(impostazioni.map_center_lat) || 42.5, Number(impostazioni.map_center_lon) || 12.5];
        const zoom = salvata ? salvata.zoom : Number(impostazioni.map_zoom_level) || 13;
        mappa = L.map('mappa-parete', { zoomControl: false, attributionControl: true }).setView(centro, zoom);
        mappa.on('moveend', () => {
            const c = mappa.getCenter();
            try { localStorage.setItem(CHIAVE_VISTA, JSON.stringify({ lat: c.lat, lon: c.lng, zoom: mappa.getZoom() })); } catch { /* resta per questa volta */ }
        });
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        }).addTo(mappa);
        livelloElementi = L.layerGroup().addTo(mappa);
        livelloSegnalazioni = L.layerGroup().addTo(mappa);
        livelloSquadre = L.layerGroup().addTo(mappa);
    }

    function disegnaSegnalazioni(segnalazioni) {
        livelloSegnalazioni.clearLayers();
        const aperte = segnalazioni.filter(r => r.status !== 'Closed');
        const conSquadra = aperte.filter(r => (r.assigned_teams || []).length > 0);
        const daAssegnare = aperte.filter(r => !(r.assigned_teams || []).length && !r.no_team_reason);
        $('conto-aperte').textContent = aperte.length;
        $('conto-con-squadra').textContent = conSquadra.length;
        $('conto-da-assegnare').textContent = daAssegnare.length;
        const lato = (alta) => Math.round(parseFloat(getComputedStyle(document.documentElement).fontSize) * (alta ? 2.6 : 2.15));
        for (const r of aperte) {
            const lat = Number(r.latitude), lon = Number(r.longitude);
            if (!Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) continue;
            const classi = ['parete-segnaposto', (r.assigned_teams || []).length ? 'con-squadra' : '', r.priority === 'High' ? 'alta' : ''].filter(Boolean).join(' ');
            const numero = document.createElement('div');
            numero.className = classi;
            numero.textContent = String(r.emergency_report_number ?? r.id);
            const l = lato(r.priority === 'High');
            L.marker([lat, lon], { icon: L.divIcon({ className: '', html: numero.outerHTML, iconSize: [l, l], iconAnchor: [l / 2, l / 2] }), interactive: false })
                .addTo(livelloSegnalazioni);
        }
    }

    function disegnaSquadre(squadre, posizioni) {
        const barra = $('parete-squadre');
        const gruppo = (s) => (s.coc ? 0 : s.active_target_info ? 1 : 2);
        const ordinate = [...squadre].sort((a, b) => gruppo(a) - gruppo(b) || String(a.nome_radio).localeCompare(String(b.nome_radio), 'it'));
        barra.replaceChildren(...ordinate.map(s => {
            const voce = document.createElement('span');
            voce.className = `parete-squadra${s.coc ? ' coc' : s.active_target_info ? ' impegnata' : ''}${s.qualifica ? ' esterna' : ''}`;
            voce.textContent = s.nome_radio || '?';
            const esterna = window.Qualifiche?.stile(s.qualifica);
            if (esterna) {
                voce.style.borderColor = Qualifiche.bordo(s.qualifica);
                voce.insertAdjacentHTML('afterbegin', Qualifiche.bollino(s.qualifica));
            }
            const dove = document.createElement('small');
            dove.textContent = s.coc ? 'in sala' : s.active_target_info ? `→ #${s.active_target_info.target_report_progressive_number ?? s.active_target_info.report_id}` : 'libera';
            voce.append(dove);
            return voce;
        }));
        livelloSquadre.clearLayers();
        const qualificaDi = new Map(squadre.map(s => [s.id, s.qualifica]));
        for (const p of posizioni) {
            const lat = Number(p.latitude), lon = Number(p.longitude);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
            if (p.precisione_m > 100) L.circle([lat, lon], { radius: p.precisione_m, color: '#1d4ed8', weight: 1, dashArray: '6 6', fillOpacity: 0.08, interactive: false }).addTo(livelloSquadre);
            const etichetta = document.createElement('div');
            etichetta.className = 'parete-mezzo';
            etichetta.textContent = p.nome_radio || '?';
            const esterna = window.Qualifiche?.stile(qualificaDi.get(p.squadra_id));
            if (esterna) {
                etichetta.classList.add('esterna');
                etichetta.style.background = esterna.colore;
                etichetta.style.color = esterna.testo;
                etichetta.style.setProperty('--anello-ente', esterna.anello);
                etichetta.textContent = `${esterna.sigla} ${p.nome_radio || '?'}`;
            }
            L.marker([lat, lon], { icon: L.divIcon({ className: '', html: etichetta.outerHTML, iconSize: null }), interactive: false }).addTo(livelloSquadre);
        }
    }

    function disegnaElementi(elementi) {
        livelloElementi.clearLayers();
        for (const e of elementi) {
            if (!e.geometria) continue;
            const colore = COLORI_ELEMENTI[e.tipo] || '#7c3aed';
            L.geoJSON(e.geometria, {
                style: { color: colore, weight: e.tipo === 'strada_chiusa' ? 7 : 3, fillOpacity: 0.15, dashArray: e.tipo === 'strada_chiusa' ? '10 8' : null },
                pointToLayer: (_, punto) => L.circleMarker(punto, { radius: 8, color: colore }),
                interactive: false
            }).addTo(livelloElementi);
        }
    }

    // Tutti i droni in onda, uno accanto all'altro nella fascia in basso: la parete non ha pulsanti, li mostra da sé.
    const dirette = new Map();
    const RIPROVA_DRONE_MS = 15_000;

    function riquadroDrone(drone) {
        const riquadro = document.createElement('figure');
        riquadro.className = 'parete-diretta';
        riquadro.dataset.chiave = String(drone.id);
        const video = document.createElement('video');
        video.autoplay = true; video.muted = true; video.playsInline = true;
        const nome = document.createElement('figcaption');
        nome.className = 'parete-drone-nome';
        nome.textContent = drone.nome;
        const nota = document.createElement('span');
        nota.className = 'parete-drone-nota';
        nota.textContent = 'Collegamento alla diretta…';
        riquadro.append(video, nome, nota);
        return { riquadro, video, nota };
    }

    async function apriDiretta(drone) {
        const d = dirette.get(drone.id);
        d.nota.hidden = false;
        d.nota.textContent = 'Collegamento alla diretta…';
        try {
            d.visione = await DroneVideo.guarda(drone.id, d.video, {
                suFine: () => { d.visione = null; d.riprova = setTimeout(() => dirette.has(drone.id) && apriDiretta(drone), 3000); }
            });
            d.nota.hidden = true;
        } catch (e) {
            // Il riquadro resta con il nome: il drone è in onda anche se qui il video non arriva, e si riprova da soli.
            console.error('[Parete] Diretta non visibile:', e);
            d.nota.textContent = 'Video non visibile: riprovo';
            d.riprova = setTimeout(() => dirette.has(drone.id) && apriDiretta(drone), RIPROVA_DRONE_MS);
        }
    }

    async function aggiornaDroni() {
        let inOnda = [];
        try {
            const stato = emergenza ? await fetchApi('/api/drone/stato') : null;
            if (stato?.attivo) inOnda = ((await fetchApi('/api/drone/dirette'))?.chiavi || []).filter(k => k.in_onda);
        } catch { return; }
        const fascia = $('parete-droni');
        const ancora = new Set(inOnda.map(k => k.id));
        for (const [id, d] of dirette) {
            if (ancora.has(id)) continue;
            clearTimeout(d.riprova);
            d.visione?.chiudi();
            d.riquadro.remove();
            dirette.delete(id);
        }
        for (const drone of inOnda) {
            if (dirette.has(drone.id) || !window.DroneVideo) continue;
            dirette.set(drone.id, riquadroDrone(drone));
            fascia.append(dirette.get(drone.id).riquadro);
            apriDiretta(drone);
        }
        const prima = fascia.hidden;
        fascia.hidden = dirette.size === 0;
        fascia.style.setProperty('--dirette', String(Math.max(1, dirette.size)));
        if (prima !== fascia.hidden) mappa.invalidateSize();
    }

    async function aggiorna() {
        try {
            const stato = await fetchApi('/api/emergencies/status');
            emergenza = stato?.active ? stato.emergency : null;
            const nome = impostazioni.association_name || 'ORION';
            $('parete-emergenza').textContent = emergenza ? `${emergenza.code}${emergenza.name ? ` · ${emergenza.name}` : ''}` : nome;
            $('parete-conti').hidden = !emergenza;
            $('parete-vuota').hidden = !!emergenza;
            $('parete-vuota').textContent = `${nome}\nNessuna emergenza aperta`;
            const [squadre, posizioni, elementi, segnalazioni] = await Promise.all([
                fetchApi('/api/squadre').catch(() => []),
                emergenza ? fetchApi('/api/location').catch(() => []) : [],
                fetchApi('/api/mappa/elementi').catch(() => ({ emergenza: [] })),
                emergenza ? fetchApi(`/api/reports?status_type=active&limit=1000&emergency_id=${encodeURIComponent(emergenza.id)}`).catch(() => ({ reports: [] })) : { reports: [] }
            ]);
            disegnaSquadre(Array.isArray(squadre) ? squadre : [], Array.isArray(posizioni) ? posizioni : []);
            disegnaElementi(elementi?.emergenza || []);
            disegnaSegnalazioni(segnalazioni?.reports || []);
            aggiornaDroni();
        } catch (e) {
            console.error('[Parete] Aggiornamento non riuscito:', e);
        }
    }

    // Tanti eventi in fila (una squadra che si muove) diventano un aggiornamento solo.
    function aggiornaPresto() {
        clearTimeout(inAttesa);
        inAttesa = setTimeout(aggiorna, 700);
    }

    document.addEventListener('DOMContentLoaded', async () => {
        ora();
        setInterval(ora, 15000);
        impostazioni = await fetch('/api/branding/settings', { credentials: 'same-origin' }).then(r => r.json()).catch(() => ({}));
        try {
            const logo = await fetch('/api/branding', { credentials: 'same-origin' }).then(r => r.json());
            if (logo?.marchioUrl) $('parete-logo').src = `${logo.marchioUrl}?v=${logo.marchioVersion}`;
        } catch { /* resta il logo di serie */ }
        preparaMappa();
        await aggiorna();
        for (const evento of ['reload_reports', 'new_report_update', 'reload_squadre', 'team_location_update', 'reload_mappa', 'emergency_status_change', 'branding_updated', 'reload_drone']) {
            document.addEventListener(`ws:${evento}`, aggiornaPresto);
        }
        setInterval(aggiorna, 60000);
    });
})();
