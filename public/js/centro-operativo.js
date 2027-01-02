
import DOMPurify from '/js/lib/purify.es.js';
import { creaRicerca, calcolaPercorso, cercaIndirizzi, distanzaMetri, distanzaLeggibile, durataLeggibile } from '/js/mappa-strumenti.js';
import { percorsoConLeChiusure } from '/js/percorso-sala.js';
import { montaElementiMappa, creaControlloLivelli, aggiungiCartografia } from '/js/mappa-elementi.js';
import { aggiungiRadar } from '/js/radar-meteo.js';
import { aggiungiCorsiAcqua } from '/js/corsi-acqua.js';

let elementiMappa = null;
// Finché non sono arrivate restano null: un percorso calcolato senza non può dire di evitarle.
let zoneSullaMappa = null;

// Tenute nel browser: se il server non risponde la sala vede l'ultima situazione invece del vuoto.
window.OrionRete?.salvaLetture([
    /^\/api\/me\/status$/, /^\/api\/branding/, /^\/api\/emergencies\/status$/,
    /^\/api\/reports\?/, /^\/api\/reports\/\d+$/, /^\/api\/location$/, /^\/api\/squadre$/,
    /^\/api\/mappa\/elementi$/, /^\/api\/emergencies\/\d+\/eventi/, /^\/api\/letture$/,
    /^\/api\/rubrica$/, /^\/api\/funzioni$/, /^\/api\/regia\/comunicazioni/
]);
const restaInCoda = (esito, cosa) => {
    if (!esito?.in_coda) return false;
    notifica(`${cosa}: il server non risponde, resta in coda e parte da sola appena torna.`, 'attenzione', 7000);
    return true;
};

// Sul telefono l'intestazione va a capo: gli avvisi partono da dove finisce, per non coprire i pulsanti.
function segnaFondoTestata() {
    const testata = document.querySelector('body > header');
    if (testata) document.documentElement.style.setProperty('--fondo-testata', `${Math.round(testata.getBoundingClientRect().bottom)}px`);
}
if (window.ResizeObserver && document.querySelector('body > header')) new ResizeObserver(segnaFondoTestata).observe(document.querySelector('body > header'));
window.addEventListener('resize', segnaFondoTestata);

const reportListBody = document.getElementById('report-list-body');
const createNewReportBtn = document.getElementById('createNewReportBtn');
const reportImageUploadInput = document.getElementById('report-image-upload-input');
const reportsManagementDiv = document.getElementById('reports-inbox-sidebar');

const bottomPanel = document.getElementById('report-detail-side-panel'); 
const bottomPanelCloseBtn = document.getElementById('close-side-panel-btn');
const sidePanel = document.getElementById('report-detail-side-panel');
const bottomPanelReportIdSpan = document.getElementById('bottom-detail-report-id');
const bottomPanelMainContent = document.getElementById('bottom-detail-main');
const bottomPanelUpdatesList = document.getElementById('bottom-updates-list');
const bottomPanelAddUpdateForm = document.getElementById('bottom-add-update-form');
const bottomPanelNewUpdateText = document.getElementById('bottom-new-update-text');

const createReportModal = document.getElementById('createReportModal');
const closeCreateReportModalBtn = document.getElementById('closeCreateReportModal');
const cancelCreateReportBtn = document.getElementById('cancelCreateReportBtn');
const createReportForm = document.getElementById('createReportForm');
const createLatitudeInput = document.getElementById('create-latitude');
const createLongitudeInput = document.getElementById('create-longitude');
const createSelectOnMapBtn = document.getElementById('create-select-on-map-btn');
const mapSelectionFeedback = document.getElementById('map-selection-feedback');

const editReportModal = document.getElementById('editReportModal');
const closeEditReportModalBtn = document.getElementById('closeEditReportModal');
const cancelEditReportBtn = document.getElementById('cancelEditReportBtn');
const editReportForm = document.getElementById('editReportForm');
const editReportIdSpan = document.getElementById('edit-report-id');
const editLatitudeInput = document.getElementById('edit-latitude');
const editLongitudeInput = document.getElementById('edit-longitude');
const editSelectOnMapBtn = document.getElementById('edit-select-on-map-btn');
const editMapSelectionFeedback = document.getElementById('edit-map-selection-feedback');

const openEmergencyModalElement = document.getElementById('open-emergency-modal');
const openEmergencyForm = document.getElementById('open-emergency-form');
mostraSpuntaTelegram(document.getElementById('spunta-telegram-emergenza'));
const emergencyExternalCodeInput = document.getElementById('emergency-external-code');
const closeOpenEmergencyModalBtn = document.getElementById('closeOpenEmergencyModalBtn');
const cancelOpenEmergencyBtn = document.getElementById('cancelOpenEmergencyBtn');
const openEmergencyBtn = document.getElementById('open-emergency-btn');
const closeEmergencyBtn = document.getElementById('close-emergency-btn');

const toggleDocsPanelBtn = document.getElementById('toggle-docs-panel-btn');
const emergencyDocsManagementDiv = document.getElementById('emergency-docs-management');
const emergencyDocsListContainer = document.getElementById('emergency-docs-list-container');
const uploadNewDocBtn = document.getElementById('uploadNewDocBtn');
const uploadDocModal = document.getElementById('uploadDocModal');
const closeUploadDocModalBtn = document.getElementById('closeUploadDocModalBtn');
const cancelUploadDocBtn = document.getElementById('cancelUploadDocBtn');
const uploadDocForm = document.getElementById('uploadDocForm');
const docFileInput = document.getElementById('doc-file-input');

const assignTeamModal = document.getElementById('assignTeamModal');
const closeAssignTeamModalBtn = document.getElementById('closeAssignTeamModal');
const doneAssignTeamBtn = document.getElementById('doneAssignTeamBtn');
const assignModalReportIdSpan = document.getElementById('assign-modal-report-id');
const assignModalReportTitleSpan = document.getElementById('assign-modal-report-title');
const assignedTeamsListUl = document.getElementById('assigned-teams-list');
const availableTeamsListUl = document.getElementById('available-teams-list');
const assignTeamSearchInput = document.getElementById('assign-team-search');

const teamMembersModal = document.getElementById('teamMembersModal');
const closeTeamMembersModalBtn = document.getElementById('closeTeamMembersModalBtn');
const okTeamMembersModalBtn = document.getElementById('okTeamMembersModalBtn');
const teamMembersModalTitle = document.getElementById('teamMembersModalTitle');
const teamMembersModalList = document.getElementById('teamMembersModalList');
const teamMembersModalLocation = document.getElementById('teamMembersModalLocation');
const teamMembersModalTimestamp = document.getElementById('teamMembersModalTimestamp');

const adminDashboardBtn = document.getElementById('admin-dashboard-btn');
const manageTeamsBtn = document.getElementById('manage-teams-btn');
document.getElementById('esterni-temporanei-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    const menu = document.getElementById('top-menu-content');
    if (menu) menu.style.display = 'none';
    window.EsterniTemporanei?.apri();
});
document.getElementById('rubrica-btn')?.addEventListener('click', () => window.Rubrica?.apri());
document.getElementById('funzioni-btn')?.addEventListener('click', () => window.Funzioni?.apriPannello());
document.addEventListener('orion:apri-segnalazione', (ev) => {
    const id = Number(ev.detail?.id);
    if (!id) return;
    showReportDetails(id);
    const marker = reportMarkerReferences?.[id];
    if (marker && map) map.flyTo(marker.getLatLng(), Math.max(map.getZoom(), 16), { duration: 0.6 });
});
document.addEventListener('orion:funzioni-pronte', () => {
    reportListBody?.querySelectorAll('.inbox-card').forEach(card => {
        const r = currentReports.find(x => String(x.id) === card.dataset.reportId);
        if (r) createOrUpdateReportRow(r);
    });
});
document.getElementById('situazione-btn')?.addEventListener('click', () => window.open('/situazione.html', '_blank', 'noopener'));
const profileBtn = document.getElementById('profile-btn');

const teamStatusContentDiv = document.getElementById('team-status-content');
const reportTableWrapper = document.getElementById('report-list-container');
const toggleClosedBtn = document.getElementById('toggle-closed-reports-btn');

const ACTIVE_REPORT_STATUSES = ['New', 'Open', 'InProgress'];
const TERMINAL_REPORT_STATUSES = ['Closed'];

// Ripiego: il valore vero viene dalle impostazioni.
let MINUTI_ATTESA_CRITICA = 15;

// Gli stessi codici sono in src/costanti.js.
const ETICHETTA_STATO = { New: 'Nuova', Open: 'Aperta', InProgress: 'In corso', Closed: 'Chiusa', Resolved: 'Risolta' };
const ETICHETTA_PRIORITA = { High: 'Alta', Medium: 'Media', Low: 'Bassa' };

const MOTIVI_SENZA_SQUADRA = {
    altro_ente: { etichetta: 'ALTRO ENTE', descrizione: 'Gestita da altro ente' },
    monitoraggio: { etichetta: 'MONITORAGGIO', descrizione: 'Solo monitoraggio' },
    nessun_intervento: { etichetta: 'NESSUN INTERVENTO', descrizione: 'Nessun intervento necessario' }
};
const STALE_TIMESTAMP_THRESHOLD = 5 * 60 * 1000;

const defaultReportIcon = L.icon({
    iconUrl: '/leaflet/images/marker-icon.png',
    shadowUrl: '/leaflet/images/marker-shadow.png',
    iconSize:    [25, 41],
    iconAnchor:  [12, 41],
    popupAnchor: [1, -34],
    shadowSize:  [41, 41]
});

const iconNewVerified = L.icon({
    iconUrl: '/assets/icons/marker-icon-red.png', 
    shadowUrl: '/leaflet/images/marker-shadow.png', 
    iconSize:    [25, 41], 
    iconAnchor:  [12, 41], 
    popupAnchor: [1, -34],
    shadowSize:  [41, 41]
});

const iconAssignedInProgress = L.icon({
    iconUrl: '/leaflet/images/marker-icon.png', 
    shadowUrl: '/leaflet/images/marker-shadow.png',
    iconSize:    [25, 41],
    iconAnchor:  [12, 41],
    popupAnchor: [1, -34],
    shadowSize:  [41, 41]
});

const iconResolved = L.icon({
    iconUrl: '/assets/icons/marker-report-resolved.png',
    shadowUrl: '/leaflet/images/marker-shadow.png',
    iconSize:    [25, 41],
    iconAnchor:  [12, 41],
    popupAnchor: [1, -34],
    shadowSize:  [41, 41]
});

const iconClosedCancelled = L.icon({
    iconUrl: '/assets/icons/marker-icon-grey.png', 
    shadowUrl: '/leaflet/images/marker-shadow.png',
    iconSize:    [25, 41],
    iconAnchor:  [12, 41],
    popupAnchor: [1, -34],
    shadowSize:  [41, 41]
});

let map;
let reportMarkersLayer;
let teamMarkersLayer;
let currentReports = [];
let currentAvailableTeamsAssign  = [];
let currentlyDisplayedReportId = null;
let isSelectingOnMap = false;
let allTeamsList = [];
const mittentiPosizione = new Map();
// Oltre questi metri il punto da solo ingannerebbe: si disegna il cerchio in cui la squadra può essere.
const PRECISIONE_DA_MOSTRARE_M = 100;
const cerchiPrecisione = new Map();
let squadreSegnalazioneAperta = [];
let currentReportForAssignment = null;
let currentReportListPage = 1;
let totalReportPages = 1;
let isLoadingMore = false;
let reportMarkerReferences = {};
let activeEmergency = null;
let showOnlyClosedReports = false;
let teamMarkerReferences = {};
let isTogglingView = false;
const emergencyStatusDisplay = document.getElementById('emergency-status-display');
let teamLastUpdateTimestamps = new Map();
let currentUserRole = null;
let isUpdatingCoordsFromPanel = false;
let reportIdForCoordUpdate = null;
class InsiemeNovita extends Set {
    add(id) { const esito = super.add(id); queueMicrotask(() => aggiornaNovitaSegnaposto(id)); return esito; }
    delete(id) { const esito = super.delete(id); queueMicrotask(() => aggiornaNovitaSegnaposto(id)); return esito; }
}
let blinkingReportIds = new InsiemeNovita();
window.reportLastViewedLogTimestamp = new Map();
let currentlyDisplayedTeamIdInModal = null;
let reloadSquadreTimeout = null;
let tempSelectionMarker = null;

let brandingSettings = {
    association_name: 'Centro Operativo',
    map_center_lat: 41.9,
    map_center_lon: 12.5,
    map_zoom_level: 6,
    logoUrl: '/marchio.png'
};

setInterval(() => {
    document.body.classList.toggle('sync-blink-state');
}, 800);

document.addEventListener('DOMContentLoaded', async () => {
    console.log("Pagina Centro Operativo caricata.");
    preparaMenuScorrevole();
    await loadAndApplyBranding();
    try {
        const meResponse = await fetchApi('/api/me/status');
        currentUserRole = meResponse.role;
        salvaRuoliEPermessi(meResponse);
    } catch (error) {
        // In manutenzione il velo è già a schermo: niente rimando all'accesso.
        if (error?.manutenzione || window.__orionManutenzione) return;
        console.error("Errore verifica sessione, reindirizzamento al login...");
        window.location.href = '/login.html';
        return;
    }
    updateUserInterfaceForRole(currentUserRole);
    
    if (!reportListBody || !bottomPanel || !createReportModal || !editReportModal ) {
        console.error("ERRORE CRITICO: Uno o più elementi HTML fondamentali non trovati.");
        document.body.innerHTML = '<h1 style="color:red; text-align:center; margin-top: 50px;">Errore: Impossibile inizializzare la pagina.</h1>';
        return;
    }
    
    loadReadStatusFromStorage();
    initMap();

    try {
        const currentEmergencyId = await fetchEmergencyStatus();
        console.log(`[DOMContentLoaded] Stato emergenza caricato. ID Attivo: ${currentEmergencyId}`);

        await Promise.all([
            loadAllTeams(),
            loadTeamLocations()
        ]);
        
        await loadAllMapMarkers(currentEmergencyId);
        updateTeamStatusPanel();
        loadReports(1, 25, false, currentEmergencyId);

        console.log("Caricamento iniziale completato.");
    } catch (initialLoadError) {
        console.error("Errore grave durante il caricamento iniziale:", initialLoadError);
        loadReports(1, 25, false, activeEmergency?.id);
    }
    
    setupEventListeners();
});

document.addEventListener('orion:rete', async (e) => {
    if (e.detail?.senzaRete) return;
    try {
        const id = await fetchEmergencyStatus();
        await Promise.all([loadAllTeams(), loadTeamLocations()]);
        await loadAllMapMarkers(id);
        updateTeamStatusPanel();
        loadReports(1, 25, showOnlyClosedReports, id);
        caricaEventi();
        if (currentlyDisplayedReportId) showReportDetails(currentlyDisplayedReportId);
    } catch (err) {
        console.error('Ricarica dopo il ritorno del server non riuscita:', err);
    }
});

async function loadAndApplyBranding() {
    console.log("Caricamento impostazioni di branding...");
    try {
        const settings = await fetchApi('/api/branding/settings');
        if (settings) {
            brandingSettings.association_name = settings.association_name || brandingSettings.association_name;
            brandingSettings.map_center_lat = parseFloat(settings.map_center_lat) || brandingSettings.map_center_lat;
            brandingSettings.map_center_lon = parseFloat(settings.map_center_lon) || brandingSettings.map_center_lon;
            brandingSettings.map_zoom_level = parseInt(settings.map_zoom_level, 10) || brandingSettings.map_zoom_level;
            brandingSettings.magazzino_enabled = settings.magazzino_enabled;
            try {
                const conf = typeof settings.segreteria_config === 'string'
                    ? JSON.parse(settings.segreteria_config) : settings.segreteria_config;
                brandingSettings.segreteria_attiva = !!conf?.enabled;
            } catch { brandingSettings.segreteria_attiva = false; }

            const minutiConfigurati = parseInt(settings.minuti_attesa_critica, 10);
            if (Number.isInteger(minutiConfigurati) && minutiConfigurati > 0 && minutiConfigurati <= 240) {
                MINUTI_ATTESA_CRITICA = minutiConfigurati;
            }
        }
        
        const logoInfo = await fetchApi('/api/branding');
        if (logoInfo && logoInfo.marchioUrl) {
            brandingSettings.logoUrl = `${logoInfo.marchioUrl}?v=${logoInfo.marchioVersion}`;
            const logoImg = document.getElementById('main-app-logo');
            if (logoImg) logoImg.src = brandingSettings.logoUrl;
        }

        document.title = brandingSettings.association_name;
    } catch (error) {
        console.error("Errore branding:", error);
    }
}

function setupEventListeners() {
    if (reportTableWrapper) {
        reportTableWrapper.addEventListener('scroll', () => {
            const { scrollHeight, scrollTop, clientHeight } = reportTableWrapper;
            const isNearBottom = scrollHeight - scrollTop - clientHeight < 250;
            const hasMorePages = currentReportListPage < totalReportPages;
            if (isNearBottom && hasMorePages && !isLoadingMore) {
                loadMoreReports(showOnlyClosedReports, activeEmergency?.id);
            }
        });
    }

    if (bottomPanelCloseBtn) bottomPanelCloseBtn.addEventListener('click', closeBottomPanel);
    document.getElementById('torna-elenco-btn')?.addEventListener('click', closeBottomPanel);
    collocaDettaglio();
    colonnaStretta.addEventListener('change', collocaDettaglio);
    if (bottomPanelAddUpdateForm) bottomPanelAddUpdateForm.addEventListener('submit', handleAddUpdateSubmit);
    if (bottomPanelNewUpdateText) {
        bottomPanelNewUpdateText.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                handleAddUpdateSubmit(event);
            }
        });
    }

    if (createNewReportBtn) createNewReportBtn.addEventListener('click', openCreateModal);
    if (closeCreateReportModalBtn) closeCreateReportModalBtn.addEventListener('click', closeCreateModal);
    if (cancelCreateReportBtn) cancelCreateReportBtn.addEventListener('click', closeCreateModal);
    if (createReportForm) createReportForm.addEventListener('submit', handleCreateReportSubmit);
    if (createSelectOnMapBtn) createSelectOnMapBtn.addEventListener('click', toggleMapSelectionMode);

    if (closeEditReportModalBtn) closeEditReportModalBtn.addEventListener('click', closeEditModal);
    if (cancelEditReportBtn) cancelEditReportBtn.addEventListener('click', closeEditModal);
    if (editReportForm) editReportForm.addEventListener('submit', handleEditReportSubmit);
    if (editSelectOnMapBtn) editSelectOnMapBtn.addEventListener('click', toggleMapSelectionModeEdit);

    if (closeAssignTeamModalBtn) closeAssignTeamModalBtn.addEventListener('click', closeAssignTeamModal);
    if (doneAssignTeamBtn) doneAssignTeamBtn.addEventListener('click', closeAssignTeamModal);
    const selettoreMotivoSquadra = document.getElementById('no-team-reason-select');
    if (selettoreMotivoSquadra) {
        selettoreMotivoSquadra.addEventListener('change', async (e) => {
            if (!currentReportForAssignment) return;
            const reportId = currentReportForAssignment.id;
            const precedente = currentReportForAssignment.no_team_reason || '';
            const scelto = e.target.value;
            e.target.disabled = true;
            try {
                restaInCoda(await fetchApi(`/api/reports/${reportId}`, {
                    method: 'PUT',
                    body: JSON.stringify({ no_team_reason: scelto }),
                    coda: `Segnalazione n. ${reportId}: squadra non necessaria`
                }), 'La scelta');
                currentReportForAssignment.no_team_reason = scelto || null;
            } catch (error) {
                console.error('Errore impostazione motivo squadra non richiesta:', error);
                notifica(`Impossibile salvare la scelta: ${error.message}`, 'errore');
                e.target.value = precedente;
            } finally {
                e.target.disabled = false;
            }
        });
    }
    if (assignTeamSearchInput) {
        assignTeamSearchInput.addEventListener('input', (e) => {
            if (currentReportForAssignment) {
                const searchTerm = e.target.value;
                const filteredAvailable = (window.currentAvailableTeamsAssign || []).filter(team =>
                    team.nome.toLowerCase().includes(searchTerm.toLowerCase())
                );
                const assignedTeamIds = (currentReportForAssignment.assigned_teams || []).map(team => team.id);
                const trulyAvailableFiltered = filteredAvailable.filter(team => !assignedTeamIds.includes(team.id));
                populateTeamAssignmentList(availableTeamsListUl, trulyAvailableFiltered, 'add');
            }
        });
    }
    
    if (closeTeamMembersModalBtn) closeTeamMembersModalBtn.addEventListener('click', closeTeamMembersModal);
    if (okTeamMembersModalBtn) okTeamMembersModalBtn.addEventListener('click', closeTeamMembersModal);
    if (teamStatusContentDiv) {
        teamStatusContentDiv.addEventListener('click', (event) => {
            const teamItem = event.target.closest('.team-status-item');
            if (teamItem?.dataset.teamId) {
                const teamId = parseInt(teamItem.dataset.teamId, 10);
                const teamData = allTeamsList.find(t => t.id === teamId);
                if (teamData) apriMenuSquadra(teamData, teamItem);
            }
        });
    }

    if (openEmergencyBtn) openEmergencyBtn.addEventListener('click', openEmergencyModal);
    if (closeOpenEmergencyModalBtn) closeOpenEmergencyModalBtn.addEventListener('click', closeEmergencyModal);
    if (cancelOpenEmergencyBtn) cancelOpenEmergencyBtn.addEventListener('click', closeEmergencyModal);
    if (openEmergencyForm) openEmergencyForm.addEventListener('submit', handleOpenEmergencySubmit);
    if (closeEmergencyBtn) closeEmergencyBtn.addEventListener('click', handleCloseEmergencyClick);

    if (toggleDocsPanelBtn) toggleDocsPanelBtn.addEventListener('click', handleToggleDocsPanel);
    if (uploadNewDocBtn) uploadNewDocBtn.addEventListener('click', openUploadDocModal);
    if (closeUploadDocModalBtn) closeUploadDocModalBtn.addEventListener('click', closeUploadDocModal);
    if (cancelUploadDocBtn) cancelUploadDocBtn.addEventListener('click', closeUploadDocModal);
    if (uploadDocForm) uploadDocForm.addEventListener('submit', handleUploadDocSubmit);
    
    if (toggleClosedBtn) toggleClosedBtn.addEventListener('click', handleToggleClosedReports);

    if (reportImageUploadInput) {
        reportImageUploadInput.addEventListener('change', (event) => {
            if (currentlyDisplayedReportId && event.target.files && event.target.files.length > 0) {
                handleImageUpload(currentlyDisplayedReportId, event.target.files);
            }
            event.target.value = null;
        });
    } else {
        console.error("ERRORE CRITICO: Elemento input '#report-image-upload-input' non trovato!");
    }

    setupWebSocketListeners();
}

setInterval(() => {
    if (!map || !teamMarkersLayer) return;
    
    const now = Date.now();
    
    teamLastUpdateTimestamps.forEach((lastUpdate, teamId) => {
        let isStale = false;
        
        if (lastUpdate) {
            const lastUpdateTs = new Date(lastUpdate).getTime();
            if (!isNaN(lastUpdateTs)) {
                isStale = (now - lastUpdateTs > STALE_TIMESTAMP_THRESHOLD); 
            }
        } else {
            isStale = true; 
        }

        const marker = teamMarkerReferences[teamId];
        if (marker) {
            const iconElement = marker.getElement(); 
            if (iconElement) {
                if (isStale) {
                    iconElement.classList.add('team-marker-stale');
                } else {
                    iconElement.classList.remove('team-marker-stale');
                }
            }
        }

        const panelSpan = document.getElementById('team-status-content')?.querySelector(`.team-status-item[data-team-id="${teamId}"]`);
        if (panelSpan) {
            if (isStale) {
                panelSpan.classList.add('team-marker-stale');
            } else {
                panelSpan.classList.remove('team-marker-stale');
            }
        }
    });
}, 30000); 

function updateUserInterfaceForRole(role) {
    currentUserRole = role;
    console.log(`[UI Update] Applicazione permessi per ruolo: ${currentUserRole}`);

    const isEsterno = currentUserRole === 'esterno';

    if (createNewReportBtn) createNewReportBtn.style.display = isEsterno ? 'none' : 'inline-block';
    
    if (isEsterno) {
        if (openEmergencyBtn) openEmergencyBtn.style.display = 'none';
        if (closeEmergencyBtn) closeEmergencyBtn.style.display = 'none';
    }
    if (profileBtn) profileBtn.style.display = 'block';
    if (manageTeamsBtn) manageTeamsBtn.style.display = isEsterno ? 'none' : 'block';
    const rubricaBtn = document.getElementById('rubrica-btn');
    if (rubricaBtn) rubricaBtn.style.display = '';
    window.Funzioni?.inizia({ interno: !isEsterno });
    if (!isEsterno) preparaScorciatoieSquadre();
    mostraVociDelMenu();
}

// Si richiama anche quando i permessi cambiano mentre la pagina è aperta (evento orion:permessi).
function mostraVociDelMenu() {
    const isAdmin = haRuolo('admin');
    const isEsterno = !isAdmin && ruoliUtente().includes('esterno');
    if (adminDashboardBtn) adminDashboardBtn.style.display = (isEsterno || !isAdmin) ? 'none' : 'block';
    const segreteriaMenuBtn = document.getElementById('segreteria-menu-btn');
    if (segreteriaMenuBtn) {
        segreteriaMenuBtn.style.display = (haPermesso('volontari.sanitario', 'volontari.anagrafica') && brandingSettings.segreteria_attiva) ? 'block' : 'none';
    }
    const archivioMenuBtn = document.getElementById('archivio-menu-btn');
    if (archivioMenuBtn) archivioMenuBtn.style.display = !isEsterno && haPermesso('emergenze.archivio') ? 'block' : 'none';
    const volontariMenuBtn = document.getElementById('volontari-menu-btn');
    if (volontariMenuBtn) volontariMenuBtn.style.display = !isEsterno && haPermesso('volontari.anagrafica') ? 'block' : 'none';
    const calendarioMenuBtn = document.getElementById('calendario-menu-btn');
    if (calendarioMenuBtn) calendarioMenuBtn.style.display = !isEsterno && String(brandingSettings?.attivita_enabled) !== 'false' ? 'block' : 'none';
    const magazzinoMenuBtn = document.getElementById('magazzino-menu-btn');
    if (magazzinoMenuBtn) {
        const acceso = String(brandingSettings?.magazzino_enabled) === 'true';
        magazzinoMenuBtn.style.display = (acceso && !isEsterno) ? 'block' : 'none';
    }
    
}

function initMap() {
    map = L.map('map-segnalazioni', { zoomControl: false }).setView(
        [brandingSettings.map_center_lat, brandingSettings.map_center_lon], 
        brandingSettings.map_zoom_level
    );

    const osmLayer = L.tileLayer(
        'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', 
        { 
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' 
        }
    );

    const satelliteLayer = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', 
        {
            attribution: 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community'
        }
    );

    osmLayer.addTo(map);
    window.mappaCentroOperativo = map;
    
    reportMarkersLayer = L.markerClusterGroup({
        maxClusterRadius: 50,
        spiderfyOnMaxZoom: true,
        showCoverageOnHover: false, 
        zoomToBoundsOnClick: true, 
        disableClusteringAtZoom: 16,
        iconCreateFunction: iconaGruppoSegnalazioni
    }).addTo(map);

    teamMarkersLayer = L.layerGroup().addTo(map);

    const baseMaps = {
        "Mappa Stradale": osmLayer,
        "Satellite": satelliteLayer
    };

    const overlayMaps = {
        "Segnalazioni": reportMarkersLayer,
        "Posizione Squadre": teamMarkersLayer
    };

    creaRicerca(map, { cercaLocale: cercaSullaMappa, suScelta: usaRisultatoRicerca });
    const controlloLivelli = creaControlloLivelli(baseMaps, overlayMaps, { position: 'bottomleft' }).addTo(map);
    aggiungiCartografia(map, controlloLivelli, [osmLayer, satelliteLayer]);
    aggiungiRadar(map, controlloLivelli);
    aggiungiCorsiAcqua(map, controlloLivelli, { mostraAvviso });
    livelloPercorso = L.layerGroup().addTo(map);
    elementiMappa = montaElementiMappa(map, controlloLivelli, {
        calcolaPercorso,
        interno: !ruoliUtente().includes('esterno'),
        admin: haPermesso('emergenze.piano'),
        emergenzaAperta: () => !!activeEmergency,
        suNovita: (elementi) => {
            zoneSullaMappa = elementi;
            if (percorsoAttivo) aggiornaPercorsoSeServe(percorsoAttivo.teamId, { subito: true });
        }
    });
    sidePanel?.addEventListener('transitionend', (e) => { if (e.target === sidePanel) elementiMappa?.aggiornaEtichette(); });

    console.log("Mappa Segnalazioni inizializzata.");
}

const senzaAccenti = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function cercaSullaMappa(testo) {
    const cercato = senzaAccenti(testo).replace(/^#/, '').trim();
    if (!cercato) return [];
    const parole = cercato.split(/\s+/);
    const numero = /^\d+$/.test(cercato) ? cercato : null;
    const voci = [];
    Object.values(reportMarkerReferences).forEach(marker => {
        const d = marker.dati;
        if (!d) return;
        const testoReport = senzaAccenti(`${d.titolo} ${d.indirizzo || ''}`);
        const corrisponde = numero ? String(d.numero) === numero : parole.every(p => testoReport.includes(p));
        if (!corrisponde) return;
        const { lat, lng } = marker.getLatLng();
        voci.push({ nome: `#${d.numero} ${d.titolo}`, dettaglio: d.indirizzo || null, lat, lng, fonte: 'segnalazione', reportId: marker.reportId });
    });
    if (!numero) {
        allTeamsList.forEach(squadra => {
            const testoSquadra = senzaAccenti(`${squadra.nome_radio || ''} ${squadra.nome || ''}`);
            if (!parole.every(p => testoSquadra.includes(p))) return;
            const marker = teamMarkerReferences[squadra.id];
            const posizione = marker?.getLatLng();
            voci.push({
                nome: squadra.nome_radio || 'Squadra',
                dettaglio: [squadra.nome, posizione ? null : 'nessuna posizione ricevuta'].filter(Boolean).join(' · ') || null,
                lat: posizione?.lat, lng: posizione?.lng, fonte: 'squadra', teamId: squadra.id
            });
        });
    }
    return voci.slice(0, 6);
}

let segnoRicerca = null;
function usaRisultatoRicerca(r) {
    if (r.fonte === 'squadra') return trovaSquadra(r.teamId);
    if (r.fonte === 'segnalazione') {
        const marker = reportMarkerReferences[r.reportId];
        if (marker) reportMarkersLayer.zoomToShowLayer(marker, () => marker.openPopup());
        return;
    }
    const centro = L.latLng(r.lat, r.lng);
    if (createReportModal && createReportModal.style.display !== 'none') {
        if (createLatitudeInput) createLatitudeInput.value = centro.lat.toFixed(6);
        if (createLongitudeInput) createLongitudeInput.value = centro.lng.toFixed(6);
        if (mapSelectionFeedback) mapSelectionFeedback.textContent = `Indirizzo: ${r.nome}`;
        if (isSelectingOnMap) deactivateMapSelectionMode();
        return;
    }
    if (editReportModal && editReportModal.style.display !== 'none') {
        if (editLatitudeInput) editLatitudeInput.value = centro.lat.toFixed(6);
        if (editLongitudeInput) editLongitudeInput.value = centro.lng.toFixed(6);
        if (editMapSelectionFeedback) editMapSelectionFeedback.textContent = `Indirizzo: ${r.nome}`;
        if (isSelectingOnMap) deactivateMapSelectionModeEdit();
        return;
    }
    map.setView(centro, Math.max(map.getZoom(), 16));
    if (segnoRicerca) segnoRicerca.remove();
    segnoRicerca = L.circleMarker(centro, { radius: 14, color: '#2477b3', weight: 3, fillColor: '#2477b3', fillOpacity: 0.15, className: 'segno-ricerca' })
        .bindTooltip(r.nome, { direction: 'top', offset: [0, -12] })
        .addTo(map);
    segnoRicerca.openTooltip();
    const questo = segnoRicerca;
    setTimeout(() => { if (segnoRicerca === questo) { questo.remove(); segnoRicerca = null; } }, 12000);
}

const DISTANZA_SUL_POSTO = 150;
let livelloPercorso = null;
let percorsoAttivo = null; // { teamId, reportId, calcolatoIl }

function destinazioneSquadra(squadra) {
    const meta = squadra?.active_target_info;
    if (!meta) return null;
    const marker = reportMarkerReferences[meta.report_id];
    return {
        reportId: meta.report_id,
        numero: meta.target_report_progressive_number ?? meta.report_id,
        titolo: meta.target_report_title || '',
        posizione: marker ? marker.getLatLng() : null
    };
}

function quandoRelativo(iso) {
    if (!iso) return null;
    const minuti = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (!Number.isFinite(minuti)) return null;
    if (minuti < 1) return 'adesso';
    if (minuti < 60) return `${minuti} min fa`;
    const ore = Math.floor(minuti / 60);
    return ore < 24 ? `${ore} h fa` : new Date(iso).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function nomePersona(p) {
    return p ? ([p.nome, p.cognome].filter(Boolean).join(' ') || p.username || '') : '';
}

function contattoCaposquadra(capo) {
    const span = document.createElement('span');
    span.className = 'contatto-caposquadra';
    const stella = document.createElement('i');
    stella.className = 'fas fa-star';
    stella.setAttribute('aria-hidden', 'true');
    span.append(stella, ` ${nomePersona(capo)}`);
    if (capo?.telefono) {
        const tel = document.createElement('a');
        tel.href = `tel:${capo.telefono.replace(/[^0-9+]/g, '')}`;
        tel.textContent = capo.telefono;
        tel.title = `Chiama ${nomePersona(capo)}`;
        span.append(' · ', tel);
    }
    return span;
}

function htmlSquadreAssegnate(assegnate) {
    if (!Array.isArray(assegnate) || assegnate.length === 0) {
        return '<span style="font-style: italic; color: var(--text-muted); font-size: 0.85rem;">Nessuna squadra assegnata</span>';
    }
    return assegnate.map(t => {
        const capo = allTeamsList.find(s => s.id === t.id)?.caposquadra;
        const contatto = capo ? `<span class="contatto-caposquadra squadra-assegnata-capo"><i class="fas fa-star" aria-hidden="true"></i> ${escapeHTML(nomePersona(capo))}` +
            (capo.telefono ? ` · <a href="tel:${escapeHTML(capo.telefono.replace(/[^0-9+]/g, ''))}" title="Chiama ${escapeHTML(nomePersona(capo))}">${escapeHTML(capo.telefono)}</a>` : '') + '</span>' : '';
        const cartellino = window.Qualifiche?.cartellino(t.qualifica, t.nome_radio || t.nome || '?')
            || `<span class="cartellino-squadra"><i class="fas fa-truck-pickup"></i> ${escapeHTML(t.nome_radio || t.nome || '?')}</span>`;
        return `<span class="squadra-assegnata">${cartellino}${sceltaStatoSquadra(t)}${contatto}</span>`;
    }).join(' ');
}

const PULSANTE_PUNTO = { scegli: '<i class="fas fa-map-marker-alt"></i> Mappa', annulla: '<i class="fas fa-times" style="color: var(--danger-text);"></i> Annulla' };
const luogoDi = (report, senza) => report.location_address || (report.latitude != null && report.longitude != null ? 'Punto sulla mappa' : senza);

const STATI_SQUADRA = [['assegnata', 'Assegnata'], ['partita', 'Partita'], ['sul_posto', 'Sul posto'], ['conclusa', 'Intervento concluso'], ['rientrata', 'Rientrata']];
const ETICHETTE_STATO_SQUADRA = Object.fromEntries(STATI_SQUADRA);
// Gli interni correggono anche all'indietro (lo stesso controllo del server); gli esterni della squadra solo avanti.
function sceltaStatoSquadra(t) {
    if (t.id == null) return '';
    const attuale = STATI_SQUADRA.findIndex(([c]) => c === (t.stato || 'assegnata'));
    const soloAvanti = ruoliUtente().includes('esterno') && !haRuolo('admin');
    const opzioni = STATI_SQUADRA.map(([codice, nome], i) =>
        `<option value="${codice}"${i === attuale ? ' selected' : ''}${soloAvanti && i < attuale ? ' disabled' : ''}>${nome}</option>`).join('');
    return `<select class="stato-squadra stato-${escapeHTML(t.stato || 'assegnata')}" data-team-id="${escapeHTML(String(t.id))}" data-prima="${escapeHTML(t.stato || 'assegnata')}" aria-label="Stato della squadra ${escapeHTML(t.nome_radio || '')}">${opzioni}</select>`;
}
document.addEventListener('change', async (e) => {
    const scelta = e.target.closest?.('select.stato-squadra');
    if (!scelta || !currentlyDisplayedReportId) return;
    const prima = scelta.dataset.prima;
    try {
        await fetchApi(`/api/reports/${currentlyDisplayedReportId}/teams/${scelta.dataset.teamId}/stato`, {
            method: 'POST', body: JSON.stringify({ stato: scelta.value }), coda: `stato della squadra: ${ETICHETTE_STATO_SQUADRA[scelta.value]}`
        });
        scelta.dataset.prima = scelta.value;
        scelta.className = `stato-squadra stato-${scelta.value}`;
    } catch (err) {
        scelta.value = prima;
        notifica(err.message, 'errore');
    }
});

function mostraPrecisione(teamId, centro, metri) {
    const cerchio = cerchiPrecisione.get(teamId);
    if (!centro || !(metri > PRECISIONE_DA_MOSTRARE_M)) {
        if (cerchio) teamMarkersLayer.removeLayer(cerchio);
        cerchiPrecisione.delete(teamId);
        return;
    }
    if (cerchio) { cerchio.setLatLng(centro).setRadius(metri); return; }
    const nuovo = L.circle(centro, { radius: metri, color: '#1d4ed8', weight: 1, dashArray: '6 6', fillOpacity: 0.08, interactive: false });
    cerchiPrecisione.set(teamId, nuovo);
    teamMarkersLayer.addLayer(nuovo);
}

function testoMittente(teamId, squadra) {
    const da = mittentiPosizione.get(teamId);
    if (!da) return '';
    const capo = squadra?.caposquadra ? squadra.caposquadra.username === da.username : da.caposquadra;
    return ` · dal telefono di ${nomePersona(da)}${capo ? ' (caposquadra)' : ''}`;
}

// Si costruisce all'apertura, così è sempre aggiornato.
function riquadroSquadra(teamId) {
    const squadra = allTeamsList.find(t => t.id === teamId) || {};
    const marker = teamMarkerReferences[teamId];
    const posizione = marker?.getLatLng();
    const meta = destinazioneSquadra(squadra);
    const ultimo = teamLastUpdateTimestamps.get(teamId) || squadra.last_update;
    const ferma = !ultimo || (Date.now() - new Date(ultimo).getTime() > STALE_TIMESTAMP_THRESHOLD);

    const box = document.createElement('div');
    box.className = 'riquadro-squadra';
    const testa = document.createElement('div');
    testa.className = 'rs-testa';
    const lettera = document.createElement('span');
    lettera.className = 'rs-lettera';
    lettera.textContent = (squadra.nome_radio || '?').charAt(0).toUpperCase();
    const nomi = document.createElement('div');
    const nome = document.createElement('strong');
    nome.textContent = squadra.nome_radio || `Squadra ${teamId}`;
    nomi.appendChild(nome);
    if (squadra.nome) {
        const desc = document.createElement('span');
        desc.textContent = squadra.nome;
        nomi.appendChild(desc);
    }
    testa.append(lettera, nomi);
    box.appendChild(testa);

    const stato = document.createElement('div');
    if (!meta) {
        stato.className = 'rs-stato libera';
        stato.textContent = 'Libera';
    } else {
        const distanza = posizione && meta.posizione ? distanzaMetri(posizione, meta.posizione) : null;
        const sulPosto = distanza != null && distanza <= DISTANZA_SUL_POSTO;
        stato.className = 'rs-stato ' + (sulPosto ? 'sul-posto' : 'in-viaggio');
        stato.textContent = `${sulPosto ? 'Sul posto' : 'Verso'} #${meta.numero}${meta.titolo ? ' · ' + meta.titolo : ''}`;
        if (distanza != null && !sulPosto) {
            const d = document.createElement('span');
            d.className = 'rs-distanza';
            d.textContent = `${distanzaLeggibile(distanza)} in linea d'aria`;
            stato.appendChild(d);
        }
    }
    box.appendChild(stato);

    const righe = document.createElement('dl');
    righe.className = 'rs-righe';
    const riga = (etichetta, valore, classe) => {
        const dt = document.createElement('dt');
        dt.textContent = etichetta;
        const dd = document.createElement('dd');
        dd.textContent = valore;
        if (classe) dd.className = classe;
        righe.append(dt, dd);
    };
    riga('Posizione', posizione ? (quandoRelativo(ultimo) || '—') + (ferma ? ' · non si aggiorna' : '') + testoMittente(teamId, squadra) : 'mai ricevuta', ferma ? 'attenzione' : null);
    const incertezza = cerchiPrecisione.get(teamId)?.getRadius();
    if (incertezza) riga('Precisione', `approssimata, entro circa ${distanzaLeggibile(incertezza)}`, 'attenzione');
    if (squadra.caposquadra) {
        const dt = document.createElement('dt');
        dt.textContent = 'Caposquadra';
        const dd = document.createElement('dd');
        dd.appendChild(contattoCaposquadra(squadra.caposquadra));
        righe.append(dt, dd);
    }
    const membri = (squadra.membri || []).filter(m => !m.caposquadra).map(m => [m.cognome, m.nome].filter(Boolean).join(' ') || m.username);
    riga(squadra.caposquadra ? 'Con lui' : 'Membri', membri.length ? (membri.slice(0, 3).join(', ') + (membri.length > 3 ? ` e altri ${membri.length - 3}` : '')) : (squadra.caposquadra ? 'nessun altro' : 'nessuno'));
    box.appendChild(righe);

    const azioni = document.createElement('div');
    azioni.className = 'rs-azioni';
    if (meta) {
        const apri = document.createElement('button');
        apri.type = 'button';
        apri.className = 'button-style button-secondary button-small';
        apri.textContent = `Apri #${meta.numero}`;
        apri.addEventListener('click', () => { map.closePopup(); showReportDetails(meta.reportId); });
        azioni.appendChild(apri);
        if (posizione && meta.posizione && percorsoAttivo?.teamId !== teamId && distanzaMetri(posizione, meta.posizione) > DISTANZA_SUL_POSTO) {
            const strada = document.createElement('button');
            strada.type = 'button';
            strada.className = 'button-style button-small';
            strada.textContent = 'Percorso';
            strada.addEventListener('click', () => trovaSquadra(teamId));
            azioni.appendChild(strada);
        }
    }
    if (azioni.children.length) box.appendChild(azioni);
    return box;
}

async function trovaSquadra(teamId) {
    const squadra = allTeamsList.find(t => t.id === teamId);
    const nome = squadra?.nome_radio || 'La squadra';
    const marker = teamMarkerReferences[teamId];
    if (!marker) {
        notifica(`${nome} non ha ancora mandato la sua posizione: serve l'app aperta da almeno un membro.`, 'attenzione');
        return;
    }
    if (!map.hasLayer(teamMarkersLayer)) teamMarkersLayer.addTo(map);
    if (document.body.classList.contains('dettaglio-aperto')) closeBottomPanel?.();
    const posizione = marker.getLatLng();
    const meta = destinazioneSquadra(squadra);
    evidenziaSquadra(marker);
    if (meta?.posizione && distanzaMetri(posizione, meta.posizione) > DISTANZA_SUL_POSTO) {
        await mostraPercorso(squadra, meta, { inquadra: true });
        // Sulla mappa bassa del telefono il riquadro coprirebbe il percorso.
        if (map.getSize().y < 500) return;
    } else {
        togliPercorso();
        map.flyTo(posizione, Math.max(map.getZoom(), 16), { duration: 0.6 });
        if (meta && !meta.posizione) notifica(`La segnalazione #${meta.numero} non ha una posizione sulla mappa: il percorso non si può disegnare.`, 'info');
    }
    marker.openPopup();
}

function evidenziaSquadra(marker) {
    const el = marker.getElement();
    if (!el) return;
    el.classList.remove('team-marker-cercato');
    void el.offsetWidth; // riparte l'animazione
    el.classList.add('team-marker-cercato');
    setTimeout(() => el.classList.remove('team-marker-cercato'), 3200);
}

const METRI_FUORI_PERCORSO = 200;
const NOMI_ZONE_PERCORSO = {
    strada_chiusa: ['strada chiusa', 'strade chiuse'], zona_interdetta: ['zona interdetta', 'zone interdette'], pericolo: ['zona di pericolo', 'zone di pericolo']
};

function contaZone(zone) {
    const quante = new Map();
    for (const z of zone) {
        const tipo = NOMI_ZONE_PERCORSO[z.tipo] ? z.tipo : 'pericolo';
        quante.set(tipo, (quante.get(tipo) || 0) + 1);
    }
    return [...quante].map(([tipo, n]) => `${n} ${NOMI_ZONE_PERCORSO[tipo][n === 1 ? 0 : 1]}`).join(', ');
}

const nomiZone = (zone) => zone.map(z => z.nome || (NOMI_ZONE_PERCORSO[z.tipo] ?? NOMI_ZONE_PERCORSO.pericolo)[0]).join(', ');

const righeZone = ({ attraversa, evita, conDiretto }) => [
    ...(attraversa.length ? [`Attraversa ${contaZone(attraversa)}`] : []),
    ...(evita.length ? [`Evita ${contaZone(evita)}${conDiretto ? ' (puntini grigi: la strada più diretta)' : ''}`] : [])
];

async function percorsoDalTelefono(squadra, meta) {
    try {
        const { percorso } = await fetchApi(`/api/squadre/${squadra.id}/percorso`);
        return percorso?.segnalazione_id === meta.reportId && percorso.linea?.length > 1 ? percorso : null;
    } catch {
        return null;
    }
}

function trattoCheManca(percorso, posizione) {
    const punti = percorso.linea.map(([lng, lat]) => L.latLng(lat, lng));
    const k = Math.cos(posizione.lat * Math.PI / 180);
    let vicino = { metri: Infinity };
    for (let i = 1; i < punti.length; i++) {
        const a = punti[i - 1], b = punti[i];
        const dx = (b.lng - a.lng) * k, dy = b.lat - a.lat, lungo = dx * dx + dy * dy;
        const t = lungo ? Math.min(1, Math.max(0, ((posizione.lng - a.lng) * k * dx + (posizione.lat - a.lat) * dy) / lungo)) : 0;
        const punto = L.latLng(a.lat + dy * t, a.lng + (b.lng - a.lng) * t);
        const metri = distanzaMetri(posizione, punto);
        if (metri < vicino.metri) vicino = { metri, punto, i };
    }
    const lunghezza = (l) => l.slice(1).reduce((somma, p, i) => somma + distanzaMetri(l[i], p), 0);
    const resto = [vicino.punto, ...punti.slice(vicino.i)];
    const quota = Math.min(1, lunghezza(resto) / (lunghezza(punti) || 1));
    return { fuoriDi: vicino.metri, tutti: punti, resto, metri: percorso.metri * quota, secondi: percorso.secondi * quota };
}

async function mostraPercorso(squadra, meta, { inquadra }) {
    const marker = teamMarkerReferences[squadra.id];
    if (!marker || !meta?.posizione) return;
    const da = marker.getLatLng();
    const stesso = percorsoAttivo?.teamId === squadra.id && percorsoAttivo.reportId === meta.reportId;
    percorsoAttivo = { teamId: squadra.id, reportId: meta.reportId, calcolatoIl: Date.now(), fuoriDal: stesso ? percorsoAttivo.fuoriDal : null };
    const questo = percorsoAttivo;
    if (!stesso) mostraInfoPercorso(squadra, meta, null);
    const scelto = await percorsoDalTelefono(squadra, meta);
    const serveCalcolo = !scelto || scelto.evita.length > 0;
    const calcolato = serveCalcolo && zoneSullaMappa ? await percorsoConLeChiusure(da, meta.posizione, zoneSullaMappa) : null;
    // Il servizio esterno riceve la posizione della squadra e quella dell'intervento: si interroga solo se la sala non sa calcolare.
    const esterno = serveCalcolo && (!calcolato || calcolato.esito === 'senza_strade_vicine') ? await calcolaPercorso(da, meta.posizione) : null;
    if (percorsoAttivo !== questo) return; // nel frattempo se ne e' chiesto un altro
    const puntiniGrigi = esterno?.stradale ? esterno.punti : calcolato?.diretta ?? [];
    let percorso = esterno;
    let opzioni = esterno && !esterno.stradale ? { dashArray: '8 10' } : {};
    if (!scelto && calcolato?.esito === 'trovato') percorso = { ...calcolato, inSala: true, conDiretto: puntiniGrigi.length > 0 };
    else if (!scelto && calcolato?.esito === 'nessuna_strada') percorso = { ...calcolato, inSala: true, punti: [] };
    if (scelto) {
        const manca = trattoCheManca(scelto, da);
        const fuori = manca.fuoriDi > METRI_FUORI_PERCORSO;
        questo.fuoriDal = fuori ? questo.fuoriDal ?? Date.now() : null;
        percorso = { ...scelto, ...manca, dalTelefono: true, fuori, fuoriDal: questo.fuoriDal, punti: fuori ? manca.tutti : manca.resto, conDiretto: puntiniGrigi.length > 0 };
        if (fuori) opzioni = { dashArray: '8 10' };
    }
    livelloPercorso.clearLayers();
    if (percorso.conDiretto) L.polyline(puntiniGrigi, { color: '#4b5563', weight: 4, dashArray: '1 8', interactive: false }).addTo(livelloPercorso);
    L.polyline(percorso.punti, { color: '#ffffff', weight: 9, opacity: 0.9, interactive: false }).addTo(livelloPercorso);
    const linea = L.polyline(percorso.punti, { color: '#2477b3', weight: 5, opacity: 0.95, interactive: false, ...opzioni }).addTo(livelloPercorso);
    L.circleMarker(meta.posizione, { radius: 18, color: '#d4453c', weight: 3, fill: false, interactive: false, className: 'meta-percorso' }).addTo(livelloPercorso);
    mostraInfoPercorso(squadra, meta, percorso);
    if (inquadra) {
        const larghezza = (id) => document.getElementById(id)?.getBoundingClientRect().width || 0;
        const aperti = 40 + (document.body.classList.contains('eventi-aperti') ? larghezza('contenuto-eventi') : 0)
            + (document.body.classList.contains('voce-aperta') ? larghezza('contenuto-voce') : 0);
        const alta = map.getSize().y >= 500;
        map.fitBounds(linea.getBounds().extend(da).extend(meta.posizione), {
            paddingTopLeft: alta ? [60, 250] : [70, 70],
            paddingBottomRight: alta ? [aperti + 60, 170] : [30, 70],
            maxZoom: 17
        });
    }
}

function togliPercorso() {
    percorsoAttivo = null;
    livelloPercorso?.clearLayers();
    document.getElementById('info-percorso')?.remove();
}

function mostraInfoPercorso(squadra, meta, percorso) {
    let info = document.getElementById('info-percorso');
    if (!info) {
        info = document.createElement('div');
        info.id = 'info-percorso';
        info.setAttribute('role', 'status');
        document.getElementById('map-container')?.appendChild(info);
    }
    info.innerHTML = '';
    const testo = document.createElement('span');
    const titolo = document.createElement('strong');
    titolo.textContent = `${squadra.nome_radio} → #${meta.numero}`;
    const dettaglio = document.createElement('span');
    dettaglio.className = 'dettaglio-percorso';
    const altro = [];
    const senzaStrada = percorso?.esito === 'nessuna_strada';
    info.classList.toggle('fuori-percorso', !!percorso?.fuori || senzaStrada);
    info.classList.toggle('stimato', !!percorso && !percorso.dalTelefono && !senzaStrada);
    if (!percorso) dettaglio.textContent = 'calcolo del percorso…';
    else if (senzaStrada) {
        titolo.textContent += ' · nessuna strada libera';
        dettaglio.textContent = percorso.bloccano.length ? `Ogni strada è bloccata: ${nomiZone(percorso.bloccano)}` : 'Ogni strada passa da una chiusura o da una zona interdetta';
    } else if (percorso.inSala) {
        titolo.textContent += ` · circa ${durataLeggibile(percorso.secondi)} · ${distanzaLeggibile(percorso.metri)}`;
        dettaglio.textContent = 'Calcolato in sala: la squadra non ha ancora scelto il navigatore';
        altro.push(...righeZone(percorso));
    }
    else if (percorso.dalTelefono) {
        if (percorso.fuori) {
            const minuti = Math.floor((Date.now() - percorso.fuoriDal) / 60000);
            titolo.textContent += ' · fuori dal percorso';
            dettaglio.textContent = `A circa ${distanzaLeggibile(percorso.fuoriDi)} dalla strada prevista${minuti ? ` da ${minuti} min` : ''}`;
        } else {
            titolo.textContent += ` · circa ${durataLeggibile(percorso.secondi)} · ${distanzaLeggibile(percorso.metri)}`;
            dettaglio.textContent = percorso.navigatore === 'google' ? 'Percorso consigliato: Google Maps può scegliere altre strade' : 'Navigatore: Orion Maps';
        }
        altro.push(...righeZone(percorso));
        altro.push(`Inviato dal telefono${percorso.scelto_da ? ` di ${percorso.scelto_da}` : ''} · ${quandoRelativo(percorso.scelto_il)}`);
    } else {
        dettaglio.textContent = percorso.stradale ? `${distanzaLeggibile(percorso.metri)} su strada · circa ${durataLeggibile(percorso.secondi)}`
            : `${distanzaLeggibile(percorso.metri)} in linea d'aria · percorso stradale non disponibile`;
        if (percorso.stradale) altro.push('Calcolato qui: non tiene conto delle chiusure');
    }
    testo.append(titolo, dettaglio, ...altro.map(t => {
        const riga = document.createElement('span');
        riga.className = 'dettaglio-percorso';
        riga.textContent = t;
        return riga;
    }));
    const chiudi = document.createElement('button');
    chiudi.type = 'button';
    chiudi.setAttribute('aria-label', 'Nascondi il percorso');
    chiudi.title = 'Nascondi il percorso';
    chiudi.innerHTML = '&times;';
    chiudi.addEventListener('click', togliPercorso);
    info.append(testo, chiudi);
}

// Al massimo ogni 30 secondi, senza spostare la mappa.
function aggiornaPercorsoSeServe(teamId, { subito = false } = {}) {
    if (!percorsoAttivo || percorsoAttivo.teamId !== teamId) return;
    if (!subito && Date.now() - percorsoAttivo.calcolatoIl < 30000) return;
    const squadra = allTeamsList.find(t => t.id === teamId);
    const meta = destinazioneSquadra(squadra);
    const marker = teamMarkerReferences[teamId];
    if (!meta?.posizione || meta.reportId !== percorsoAttivo.reportId || !marker) return togliPercorso();
    if (distanzaMetri(marker.getLatLng(), meta.posizione) <= DISTANZA_SUL_POSTO) {
        togliPercorso();
        notifica(`${squadra.nome_radio} e' arrivata alla segnalazione #${meta.numero}.`, 'successo');
        return;
    }
    mostraPercorso(squadra, meta, { inquadra: false });
}

function updateEmergencyStatusUI(emergencyData) {
    activeEmergency = emergencyData ? emergencyData.emergency : null;
    mostraPrimiPassi();
    aggiornaMiaSquadra();

    elementiMappa?.carica();
    const esterniBtn = document.getElementById('esterni-temporanei-btn');
    if (esterniBtn) esterniBtn.style.display = activeEmergency && !ruoliUtente().includes('esterno') ? 'block' : 'none';
    const situazioneBtn = document.getElementById('situazione-btn');
    if (situazioneBtn) situazioneBtn.style.display = activeEmergency && !ruoliUtente().includes('esterno') ? '' : 'none';
    window.Chiamata?.emergenza(activeEmergency);

    const isAdmin = haRuolo('admin');
    const canUpload = !ruoliUtente().includes('esterno');

    console.log(`[UI Update] Emergenza Attiva: ${!!activeEmergency}, Utente Admin: ${isAdmin}`);

    if (emergencyStatusDisplay) {
        if (activeEmergency) {
            const startTime = new Date(activeEmergency.start_time).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
            emergencyStatusDisplay.innerHTML = '<span class="emergenza-dettaglio">Emergenza Attiva: </span><strong>' + escapeHTML(activeEmergency.code) + '</strong><span class="emergenza-dettaglio"> (Aperta da: ' + escapeHTML(startTime) + ')</span>';
            emergencyStatusDisplay.title = `Emergenza attiva ${activeEmergency.code}, aperta da ${startTime}`;
            emergencyStatusDisplay.style.backgroundColor = 'var(--danger-soft-bg)';
            emergencyStatusDisplay.style.color = 'var(--danger-text)';
            emergencyStatusDisplay.style.border = '1px solid var(--danger-text)';
        } else {
            emergencyStatusDisplay.innerHTML = '<span>Nessuna Emergenza Attiva</span>';
            emergencyStatusDisplay.title = '';
            emergencyStatusDisplay.style.backgroundColor = 'var(--success-soft-bg)';
            emergencyStatusDisplay.style.color = 'var(--success-text)';
            emergencyStatusDisplay.style.border = '1px solid var(--success-text)';
        }
    } else {
        console.error("Elemento #emergency-status-display non trovato.");
    }

    const apreEChiude = haPermesso('emergenze.apertura');
    if (openEmergencyBtn) {
        openEmergencyBtn.style.display = !activeEmergency && apreEChiude ? 'inline-block' : 'none';
    }
    if (closeEmergencyBtn) {
        closeEmergencyBtn.style.display = activeEmergency && apreEChiude ? 'inline-block' : 'none';
    }

    if (uploadNewDocBtn) {
        uploadNewDocBtn.style.display = activeEmergency && canUpload ? 'inline-block' : 'none';
    }
    if (toggleDocsPanelBtn) {
        if (activeEmergency) {
            toggleDocsPanelBtn.style.display = 'inline-flex';
        } else {
            toggleDocsPanelBtn.style.display = 'none';
            if (emergencyDocsManagementDiv) {
                reportsManagementDiv.classList.remove('showing-docs'); 
            }
            toggleDocsPanelBtn.classList.remove('is-active');
            toggleDocsPanelBtn.style.display = 'none';
        }
    }
    loadEmergencyDocuments(activeEmergency ? activeEmergency.id : null);
    if (pannelloEventi) {
        pannelloEventi.style.display = activeEmergency ? 'flex' : 'none';
        if (activeEmergency) caricaEventi();
    }

    showOnlyClosedReports = false;
    if (toggleClosedBtn) {
        toggleClosedBtn.disabled = !activeEmergency;
    }
    toggleReportActions(!!activeEmergency); 
    window.Regia?.emergenza(activeEmergency);
}

async function fetchEmergencyStatus() {
    console.log("Recupero stato emergenza iniziale...");
    try {
        const statusData = await fetchApi('/api/emergencies/status');
        console.log("Stato emergenza ricevuto:", statusData);
        updateEmergencyStatusUI(statusData);
        return activeEmergency?.id;
    } catch (error) {
        console.error("Errore recupero stato emergenza:", error);
        updateEmergencyStatusUI({ active: false, emergency: null });
        return null;
    }
}

function toggleReportActions(enable) {
    const disabledState = !enable;
    const targetOpacity = enable ? '1' : '0.5';
    const targetPointerEvents = enable ? 'auto' : 'none';

    if (createNewReportBtn) createNewReportBtn.disabled = disabledState;

    const editBtn = document.getElementById('bottom-panel-edit-btn');
    const assignBtn = document.getElementById('bottom-panel-assign-btn');
    const addImgBtn = document.getElementById('details-panel-add-images-btn');
    const printLink = document.getElementById('generate-print-link');
    const saveStatusBtn = document.getElementById('detail-save-status-btn');
    const statusSelect = document.getElementById('detail-status-select');

    if (editBtn) editBtn.disabled = disabledState;
    if (assignBtn) assignBtn.disabled = disabledState;
    if (addImgBtn) addImgBtn.disabled = disabledState;
    if (saveStatusBtn) saveStatusBtn.disabled = disabledState;
    if (statusSelect) statusSelect.disabled = disabledState;

    if (bottomPanelAddUpdateForm) {
         if (bottomPanelNewUpdateText) bottomPanelNewUpdateText.disabled = disabledState;
         bottomPanelAddUpdateForm.style.opacity = targetOpacity;
         bottomPanelAddUpdateForm.style.pointerEvents = targetPointerEvents;
    }

     document.querySelectorAll('#report-detail-side-panel button:not(#close-bottom-panel-btn), #createNewReportBtn').forEach(btn => {
         if(btn) btn.style.opacity = targetOpacity;
     });

}

// Ricaricando la pagina tornano i contatori e il lampeggio di quello che non ho visto.
async function caricaLettureServer() {
    let letture;
    try { letture = (await fetchApi('/api/letture'))?.letture || []; } catch { return; }
    letture.forEach(l => {
        const id = Number(l.report_id);
        const locale = window.reportLastViewedLogTimestamp.get(String(id));
        if (!locale || new Date(l.letta_il) > new Date(locale)) window.reportLastViewedLogTimestamp.set(String(id), l.letta_il);
        if (id === currentlyDisplayedReportId) return;
        if (l.non_lette > (nonLettiPerSegnalazione.get(id) || 0)) nonLettiPerSegnalazione.set(id, l.non_lette);
        if (l.forti > 0) blinkingReportIds.add(id);
    });
    reportListBody?.querySelectorAll('.inbox-card').forEach(card => {
        const id = Number(card.dataset.reportId);
        const vista = window.reportLastViewedLogTimestamp.get(String(id));
        const modificata = card.dataset.modificata;
        card.dataset.maiAperta = (card.dataset.terminale !== 'si' && modificata && (!vista || new Date(modificata) > new Date(vista))) ? 'si' : 'no';
        card.classList.toggle('unread-blink', blinkingReportIds.has(id));
        disegnaSegnalatoreCard(id);
    });
    aggiornaTitoloScheda();
}

function getCurrentUserId() {
    return localStorage.getItem('userId');
}

function loadReadStatusFromStorage() {
    const userId = getCurrentUserId();
    if (!userId) return;
    try {
        const storedTimestamps = localStorage.getItem(`unreadLogTimestamps_${userId}`);
        if (storedTimestamps) {
            const parsedTimestamps = JSON.parse(storedTimestamps);
            window.reportLastViewedLogTimestamp = new Map(Object.entries(parsedTimestamps));
            console.log('Stato lettura log caricato da localStorage.');
        }
    } catch (e) {
        console.error('Errore caricamento stato lettura log:', e);
        window.reportLastViewedLogTimestamp = new Map();
    }
}

function saveReadStatusToStorage(reportId, timestamp) {
    const userId = getCurrentUserId();
    if (!userId || reportId === null || timestamp === undefined) return;
    
    const precedente = window.reportLastViewedLogTimestamp.get(String(reportId));
    if (precedente && new Date(precedente) >= new Date(timestamp)) return;
    window.reportLastViewedLogTimestamp.set(String(reportId), timestamp);
    fetchApi(`/api/letture/${reportId}`, { method: 'PUT', body: JSON.stringify({ letta_il: timestamp }) }).catch(() => {});
    
    try {
        const objectToStore = Object.fromEntries(window.reportLastViewedLogTimestamp);
        localStorage.setItem(`unreadLogTimestamps_${userId}`, JSON.stringify(objectToStore));
    } catch (e) {
        console.error('Errore salvataggio stato lettura log:', e);
    }
}

function situazioneSegnalazione(report) {
    if (report.status === 'Closed') return 'chiusa';
    if (report.status === 'Resolved') return 'risolta';
    if (Array.isArray(report.assigned_teams) && report.assigned_teams.length > 0) return 'con_squadra';
    if (report.no_team_reason) return 'senza_squadra';
    return 'da_assegnare';
}

function haNovita(id) {
    return blinkingReportIds.has(Number(id));
}

function createReportDivIcon(report) {
    if (!report?.id) return defaultReportIcon;
    const alta = report.priority === 'High';
    const [w, h] = alta ? [34, 47] : [28, 39];
    const classi = ['pin-segnalazione', `sit-${situazioneSegnalazione(report)}`];
    if (alta) classi.push('prio-alta');
    if (dellaMiaSquadra(report)) classi.push('della-mia-squadra');
    if (haNovita(report.id)) classi.push('con-novita');
    const numero = report.emergency_report_number ?? report.id ?? '?';
    const html = `<div class="${escapeHTML(classi.join(' '))}"><span class="anello-novita"></span>`
        + '<svg viewBox="0 0 30 42" aria-hidden="true"><path d="M15 1.5C7.5 1.5 1.5 7.4 1.5 14.8 1.5 24.9 15 40.5 15 40.5S28.5 24.9 28.5 14.8C28.5 7.4 22.5 1.5 15 1.5z"/></svg>'
        + `<span class="marker-id">${escapeHTML(String(numero))}</span></div>`;
    return L.divIcon({
        className: 'custom-leaflet-div-icon',
        html,
        iconSize: [w, h],
        iconAnchor: [w / 2, h],
        popupAnchor: [0, -h - 3]
    });
}

function aggiornaNovitaSegnaposto(id) {
    const marker = reportMarkerReferences[id] || reportMarkerReferences[Number(id)];
    if (!marker?.datiReport) return;
    marker.setIcon(createReportDivIcon(marker.datiReport));
    reportMarkersLayer?.refreshClusters?.(marker);
}

const ORDINE_SITUAZIONI = ['da_assegnare', 'con_squadra', 'senza_squadra', 'risolta', 'chiusa'];
function iconaGruppoSegnalazioni(gruppo) {
    const figli = gruppo.getAllChildMarkers();
    const piuUrgente = ORDINE_SITUAZIONI.find(sit => figli.some(m => m.situazione === sit)) || 'chiusa';
    const classi = ['gruppo-segnalazioni', `sit-${piuUrgente}`];
    if (figli.some(m => haNovita(m.reportId))) classi.push('con-novita');
    return L.divIcon({
        className: 'custom-leaflet-div-icon',
        html: `<div class="${escapeHTML(classi.join(' '))}"><span class="anello-novita"></span><span class="gruppo-numero">${escapeHTML(String(gruppo.getChildCount()))}</span></div>`,
        iconSize: [38, 38]
    });
}

// Le squadre di fuori hanno un cerchio nel colore dell'ente, con l'anello bianco e la sigla sotto: in mezzo ai
// cerchi arancioni del gruppo si vedono subito, e la lettera resta unica come il nome radio.
function createTeamDivIcon(teamData, isStale = false) {
    const prefix = teamData?.nome_radio || '';
    const letter = prefix ? prefix.charAt(0).toUpperCase() : '?';
    const letterClass = `prefix-letter-${letter}`;
    const staleClass = isStale ? ' team-marker-stale' : '';
    const qualifica = allTeamsList.find(s => s.id === (teamData?.squadra_id ?? teamData?.id))?.qualifica;
    const esterna = window.Qualifiche?.stile(qualifica);

    const iconHtml = esterna ? Qualifiche.segnaposto(qualifica, letter) : `<span class="marker-letter">${letter}</span>`;
    const iconWidth = 30;
    const iconHeight = 30;

    return L.divIcon({
        className: `team-marker-div-icon ${esterna ? 'squadra-esterna-marker' : letterClass}${staleClass}`,
        html: iconHtml,
        iconSize: [iconWidth, iconHeight],
        iconAnchor: [iconWidth / 2, iconHeight / 2],
        popupAnchor: [0, -iconHeight / 2 - 5] 
    });
}

function updateSingleTeamMarker(teamData) {
    if (!teamMarkersLayer || !map || !teamData) return;

    const { squadra_id: teamId, nome_radio: prefix, latitude: lat, longitude: lon, last_update: lastUpdate } = teamData;
    const parsedLat = parseFloat(lat);
    const parsedLon = parseFloat(lon);
    
    if (teamId == null || isNaN(parsedLat) || isNaN(parsedLon)) {
        console.warn(`[Coordinate invalide] Squadra ${teamId} ignorata. Lat: ${lat}, Lon: ${lon}`);
        return;
    }

    if (lastUpdate) {
        teamLastUpdateTimestamps.set(teamId, lastUpdate);
    }
    if (teamData.inviata_da) mittentiPosizione.set(teamId, teamData.inviata_da);

    const position = [parsedLat, parsedLon];
    mostraPrecisione(teamId, position, teamData.precisione_m);
    
    const now = Date.now();
    const isStale = lastUpdate && (now - new Date(lastUpdate).getTime() > STALE_TIMESTAMP_THRESHOLD);
    
    const existingMarker = teamMarkerReferences[teamId];

    if (existingMarker) {
        existingMarker.setLatLng(position);
        if (existingMarker.isPopupOpen()) existingMarker.setPopupContent(riquadroSquadra(teamId));
        
        const iconElement = existingMarker.getElement();
        if (iconElement && !isStale) iconElement.classList.remove('team-marker-stale');
        
    } else {
        const icon = createTeamDivIcon(teamData, isStale); 
        teamMarkersLayer.addLayer(nuovoMarkerSquadra(teamId, position, icon));
    }
    aggiornaPercorsoSeServe(teamId);
}

function nuovoMarkerSquadra(teamId, position, icon) {
    const marker = L.marker(position, { icon })
        .bindPopup(() => riquadroSquadra(teamId), { className: 'popup-orion', minWidth: 240, maxWidth: 300, autoPan: false });
    marker.off('click', marker._openPopup);
    marker.on('click', () => trovaSquadra(teamId));
    teamMarkerReferences[teamId] = marker;
    return marker;
}

function updateTeamMarkers(teamLocations) {
    if (!teamMarkersLayer || !map) return;
    console.log(`[updateTeamMarkers] Ricevute ${teamLocations?.length || 0} posizioni squadra.`);
    const receivedTeamIds = new Set();
    const now = Date.now();

    if (Array.isArray(teamLocations)) {
        teamLocations.forEach(loc => {
            const { squadra_id: teamId, nome_radio: prefix, latitude: lat, longitude: lon, last_update: lastUpdate } = loc;
            const parsedLat = parseFloat(lat);
            const parsedLon = parseFloat(lon);
    
            if (teamId == null || isNaN(parsedLat) || isNaN(parsedLon)) {
                console.warn(`[Coordinate invalide] Squadra ${teamId} ignorata. Lat: ${lat}, Lon: ${lon}`);
                return;
            }

            receivedTeamIds.add(teamId);
            if (loc.inviata_da) mittentiPosizione.set(teamId, loc.inviata_da);

            let isStale = true;
            if (lastUpdate) {
                try {
                    const lastUpdateTs = new Date(lastUpdate).getTime();
                    if (!isNaN(lastUpdateTs)) isStale = (now - lastUpdateTs > STALE_TIMESTAMP_THRESHOLD);
                    else console.warn(`[updateTeamMarkers] Timestamp non valido per team ${teamId}: ${lastUpdate}`);
                } catch (e) { console.error(`[updateTeamMarkers] Errore parsing timestamp per team ${teamId}: ${lastUpdate}`, e); }
            }
            console.log(`[updateTeamMarkers] Team ${teamId} - Timestamp: ${lastUpdate}, Is Stale: ${isStale}`);

            const icon = createTeamDivIcon(loc, isStale);
            const position = [parsedLat, parsedLon];
            const existingMarker = teamMarkerReferences[teamId];
            mostraPrecisione(teamId, position, loc.precisione_m);

            if (lastUpdate) {
                teamLastUpdateTimestamps.set(teamId, lastUpdate);
                console.log(`[updateTeamMarkers] Timestamp per team ${teamId} salvato/aggiornato in teamLastUpdateTimestamps:`, lastUpdate);
            } else {
                teamLastUpdateTimestamps.delete(teamId);
                console.log(`[updateTeamMarkers] Timestamp per team ${teamId} rimosso da teamLastUpdateTimestamps (valore nullo).`);
            }
            console.log(`[updateTeamMarkers] Stato attuale teamLastUpdateTimestamps:`, new Map(teamLastUpdateTimestamps));

            if (existingMarker) {
                existingMarker.setLatLng(position).setIcon(icon);
                if (existingMarker.isPopupOpen()) existingMarker.setPopupContent(riquadroSquadra(teamId));
            } else {
                teamMarkersLayer.addLayer(nuovoMarkerSquadra(teamId, position, icon));
            }
            aggiornaPercorsoSeServe(teamId);
        });
    }
    if (percorsoAttivo && !receivedTeamIds.has(percorsoAttivo.teamId)) togliPercorso();

    Object.keys(teamMarkerReferences).forEach(teamIdStr => {
        const teamId = parseInt(teamIdStr, 10);
        if (!receivedTeamIds.has(teamId)) {
            console.log(`--- Rimuovo marker e timestamp squadra ${teamId}`);
            if(teamMarkersLayer && teamMarkerReferences[teamId]) {
                try { teamMarkersLayer.removeLayer(teamMarkerReferences[teamId]); }
                catch(removeErr) { console.error(`Errore rimozione layer team ${teamId}:`, removeErr); }
            }
            mostraPrecisione(teamId, null);
            delete teamMarkerReferences[teamId];
            teamLastUpdateTimestamps.delete(teamId);
        }
    });
    console.log(`[updateTeamMarkers] Fine. Marker attivi: ${Object.keys(teamMarkerReferences).length}. Timestamp salvati: ${teamLastUpdateTimestamps.size}`);
}

async function loadTeamLocations() {
    console.log("Caricamento posizioni squadre...");
    try {
        const locations = await fetchApi('/api/location');
        updateTeamMarkers(locations || []);
    } catch (error) {
        console.error("Errore caricamento posizioni squadre:", error);

    }
}

function openEmergencyModal() {
    if (openEmergencyModalElement && openEmergencyForm) {
        openEmergencyForm.reset();
        openEmergencyModalElement.style.display = 'flex';
        if(emergencyExternalCodeInput) emergencyExternalCodeInput.focus();
        mostraSquadreEsistenti();
    } else { console.error("Elementi modale apertura emergenza non trovati."); }
}

async function mostraSquadreEsistenti() {
    const blocco = document.getElementById('blocco-squadre-esistenti');
    if (!blocco) return;
    blocco.hidden = true;
    // Interrompendo una simulazione le squadre restano: niente scelta.
    if (activeEmergency?.simulazione) return;
    const squadre = await fetchApi('/api/squadre').catch(() => []);
    if (!Array.isArray(squadre) || squadre.length === 0) return;
    document.getElementById('testo-squadre-esistenti').textContent = squadre.length === 1
        ? 'C\'è già una squadra formata: entra nell\'emergenza così com\'è.'
        : `Ci sono già ${squadre.length} squadre formate: entrano nell'emergenza così come sono.`;
    const elenco = document.getElementById('elenco-squadre-esistenti');
    elenco.innerHTML = '';
    squadre.forEach(s => {
        const quanti = (s.membri || []).length;
        const li = document.createElement('li');
        li.textContent = `${s.nome_radio}${s.nome ? ' - ' + s.nome : ''} (${quanti} ${quanti === 1 ? 'volontario' : 'volontari'})`;
        elenco.appendChild(li);
    });
    document.getElementById('sciogli-squadre-esistenti').checked = false;
    blocco.hidden = false;
}

function closeEmergencyModal() {
    if (openEmergencyModalElement) {
        openEmergencyModalElement.style.display = 'none';
    }
}

async function loadAllMapMarkers(emergencyId) {
    console.log(`[loadAllMapMarkers] Inizio caricamento marker per Emergency ID: ${emergencyId}`);
    if (!reportMarkersLayer || !map) {
        console.error("[loadAllMapMarkers] Mappa o layer marker non inizializzati.");
        return;
    }

    reportMarkersLayer.clearLayers();
    reportMarkerReferences = {};
    console.log("[loadAllMapMarkers] Layer e riferimenti marker puliti.");

    if (emergencyId === null || emergencyId === undefined) {
        console.log("[loadAllMapMarkers] Nessun ID emergenza fornito, mappa marker vuota.");
        return;
    }

    try {
        const apiUrl = `/api/reports?limit=1000&status_type=all&emergency_id=${emergencyId}`;
        console.log(`[loadAllMapMarkers] Chiamata API: ${apiUrl}`);
        const data = await fetchApi(apiUrl);

        if (!data?.reports) {
            console.warn("[loadAllMapMarkers] Nessun report ricevuto dall'API per i marker.");
            return;
        }

        const allReports = data.reports;
        console.log(`[loadAllMapMarkers] Ricevuti ${allReports.length} report totali per emergenza ${emergencyId}.`);

        addReportMarkers(allReports);
        console.log("[loadAllMapMarkers] Caricamento marker iniziali completato.");

    } catch (error) {
        console.error(`[loadAllMapMarkers] Errore durante caricamento marker iniziali per emergenza ${emergencyId}:`, error);
    }
}

async function loadReports(page = 1, limit = 25, showClosed = false, emergencyId = null) {
    const statusFilter = showClosed ? 'closed' : 'active';
    console.log(`[loadReports - INBOX] Caricamento pagina ${page}, filtro: ${statusFilter}, Emergenza ID: ${emergencyId}`);

    const tableBody = reportListBody;
    const tableWrapper = reportTableWrapper;
    if (!tableBody || !tableWrapper) { console.error("Elementi lista report mancanti!"); return; }

    isLoadingMore = true;
    tableWrapper.classList.add('loading-data');

    if (page === 1) {
        tableBody.innerHTML = `<div style="text-align: center; padding: 20px; color: var(--text-muted);"><i class="fas fa-spinner fa-spin"></i> Caricamento segnalazioni ${statusFilter}...</div>`;
    }

    if (emergencyId === null || emergencyId === undefined) {
        console.log("[loadReports - INBOX] Nessun ID emergenza, lista vuota.");
        if (page === 1) tableBody.innerHTML = `<div style="text-align: center; padding: 20px; color: var(--text-muted);">Nessuna emergenza attiva.</div>`;
        isLoadingMore = false;
        tableWrapper.classList.remove('loading-data');
        return;
    }

    try {
        const apiUrl = `/api/reports?page=${page}&limit=${limit}&status_type=${statusFilter}&emergency_id=${emergencyId}`;
        const data = await fetchApi(apiUrl);

        if (!data?.reports || !data.pagination) throw new Error('Formato dati API non corretto.');

        const { reports: tableReports, pagination: paginationInfo } = data;

        currentReportListPage = paginationInfo.currentPage || 1;
        totalReportPages = paginationInfo.totalPages || 1;

        if (page === 1) tableBody.innerHTML = '';
        appendReportRows(tableReports);
        if (!showClosed) caricaLettureServer();

    } catch (error) {
        console.error(`[loadReports - INBOX] Errore caricamento reports:`, error);
        if (page === 1) tableBody.innerHTML = `<div style="text-align: center; padding: 20px; color: var(--danger-text);">Errore: ${escapeHTML(error.message)}</div>`;
        else document.getElementById('loading-more-row')?.remove();
    } finally {
        isLoadingMore = false;
        tableWrapper.classList.remove('loading-data');
    }
}

function highlightTableRow(reportId) {
    if (!reportListBody) return;
    const rows = reportListBody.querySelectorAll('.inbox-card');
    rows.forEach(row => row.classList.remove('selected-row'));
    if (reportId !== null) {
         const rowToSelect = reportListBody.querySelector(`.inbox-card[data-report-id="${reportId}"]`);
         if (rowToSelect) {
             rowToSelect.classList.add('selected-row');
         }
    }
}

function closeBottomPanel() {
    if (!sidePanel) return;
    const closedReportId = currentlyDisplayedReportId;
    if (closedReportId !== null) {
        if (blinkingReportIds.has(closedReportId)) {
            blinkingReportIds.delete(closedReportId);
            const reportCard = reportListBody?.querySelector(`.inbox-card[data-report-id="${closedReportId}"]`);
            if (reportCard) {
                reportCard.classList.remove('unread-blink');
            }
        }
        if (bottomPanelUpdatesList) {
            const logItems = bottomPanelUpdatesList.querySelectorAll('li[data-log-timestamp]');
            if (logItems.length > 0) {
                const latestTimestamp = logItems[logItems.length - 1].dataset.logTimestamp;
                if (latestTimestamp) saveReadStatusToStorage(closedReportId, latestTimestamp);
            }
        }
    }
    
    sidePanel.style.left = '-100%';
    // Fuori dallo schermo ma non nascosto: senza inert il Tab finirebbe nei suoi pulsanti invisibili.
    sidePanel.inert = true;
    document.body.classList.remove('dettaglio-aperto');
    highlightTableRow(null);
    currentlyDisplayedReportId = null;
    
    setTimeout(() => {
        if (map) map.invalidateSize();
    }, 300);
}

async function showReportDetails(reportId) {
    if (!bottomPanel || !reportListBody || !bottomPanelMainContent || !bottomPanelUpdatesList || !bottomPanelReportIdSpan) {
        console.error("Elementi pannello dettagli mancanti!");
        return;
    }

    const previousReportId = currentlyDisplayedReportId;
    if (previousReportId !== null && previousReportId !== reportId) {
        if (isUpdatingCoordsFromPanel && reportIdForCoordUpdate === previousReportId) {
            cancelCoordinateUpdateFromPanel();
        }
        if (bottomPanelUpdatesList) {
            const logItems = bottomPanelUpdatesList.querySelectorAll('li[data-log-timestamp]');
            if (logItems.length > 0) {
                const latestTimestamp = logItems[logItems.length - 1].dataset.logTimestamp;
                if (latestTimestamp) saveReadStatusToStorage(previousReportId, latestTimestamp);
            }
        }
        if (blinkingReportIds.has(previousReportId)) {
            blinkingReportIds.delete(previousReportId);
            reportListBody?.querySelector(`.inbox-card[data-report-id="${previousReportId}"]`)?.classList.remove('report-updated-blink', 'report-updated-flash');
        }
    }

    currentlyDisplayedReportId = reportId;
    highlightTableRow(reportId);
    chiudiAvvisiDi(reportId);
    bottomPanelMainContent.innerHTML = '<p style="text-align: center; padding: 20px;">Caricamento dettagli...</p>';
    bottomPanelUpdatesList.innerHTML = '<li>Caricamento aggiornamenti...</li>';
    if (bottomPanelNewUpdateText) bottomPanelNewUpdateText.value = '';
    bottomPanel.style.display = 'flex';
    if (sidePanel) { sidePanel.style.left = '0px'; sidePanel.inert = false; }
    document.body.classList.add('dettaglio-aperto');

    try {
        const data = await fetchApi(`/api/reports/${reportId}`);
        if (!data?.report) throw new Error(`Dati report ${reportId} non trovati.`);

        const report = data.report;
        const updates = data.updates || [];

        const reportIndex = currentReports.findIndex(r => r.id === report.id);
        if (reportIndex > -1) currentReports[reportIndex] = report;
        else currentReports.push(report);

        const reportIsModifiableByCurrentUser = activeEmergency && report.emergency_id === activeEmergency.id;

        const displayValue = report.emergency_report_number ?? report.id;
        bottomPanelReportIdSpan.textContent = displayValue;
        bottomPanelMainContent.innerHTML = '';

        let priorityColor = '#10b981';
        let priorityIcon = 'fa-arrow-down';
        if (report.priority === 'High') { priorityColor = '#ef4444'; priorityIcon = 'fa-exclamation-triangle'; }
        else if (report.priority === 'Medium') { priorityColor = '#f59e0b'; priorityIcon = 'fa-arrow-up'; }

        let statusBadgeClass = 'active';
        if (['New', 'Open'].includes(report.status)) statusBadgeClass = 'suspended';
        else if (['Closed', 'Cancelled'].includes(report.status)) statusBadgeClass = 'warning';

        const createdAt = report.created_at ? new Date(report.created_at).toLocaleString('it-IT') : 'N/D';
        squadreSegnalazioneAperta = report.assigned_teams || [];
        const teamNames = htmlSquadreAssegnate(report.assigned_teams);
        const coordsText = report.latitude ? `${parseFloat(report.latitude).toFixed(5)}, ${parseFloat(report.longitude).toFixed(5)}` : 'Non presenti';

        // Sempre presente (nascosto se vuoto): i rischi possono arrivare dopo, dalle zone di pericolo.
        const hazardHTML = `
            <div id="dyn-hazard" ${report.environmental_hazard ? '' : 'hidden'} style="background: var(--danger-soft-bg); color: var(--danger-text, #991b1b); padding: 6px 10px; border-radius: 4px; border-left: 4px solid #ef4444; font-size: 0.85rem; font-weight: 600; display: flex; gap: 8px; align-items: center; margin-bottom: 8px;">
                <i class="fas fa-biohazard"></i> <span style="flex: 1; white-space: pre-line;">PERICOLO: <span id="dyn-hazard-testo">${escapeHTML(report.environmental_hazard || '')}</span></span>
            </div>
        `;

        const detailsWrapper = document.createElement('div');
        detailsWrapper.style.display = 'flex';
        detailsWrapper.style.flexDirection = 'column';

        detailsWrapper.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 8px;">
                <h2 style="margin: 0; font-size: 1.15rem; line-height: 1.2; color: var(--text-color); font-weight: 700;">
                    ${escapeHTML(report.title || 'N/D')}
                </h2>
            </div>

            <div style="display: flex; align-items: center; gap: 8px; font-size: 0.75rem; flex-wrap: wrap; margin-bottom: 12px;">
                <div id="quick-status-area" style="display: flex; align-items: center;">
                    <span class="status-badge ${statusBadgeClass}" style="box-sizing: border-box; height: 26px; display: inline-flex; align-items: center; padding: 0 8px; margin: 0; border: 1px solid transparent; border-radius: 4px;" id="dyn-status"><i class="fas fa-info-circle" style="margin-right: 4px;"></i> ${escapeHTML(ETICHETTA_STATO[report.status] || report.status || 'N/D')}</span>
                </div>
                <div id="quick-priority-area" style="display: flex; align-items: center;">
                    <span style="box-sizing: border-box; height: 26px; display: inline-flex; align-items: center; color: ${priorityColor}; font-weight: 600; padding: 0 8px; border: 1px solid ${priorityColor}40; border-radius: 4px; background: ${priorityColor}10;" id="dyn-priority"><i class="fas ${priorityIcon}" style="margin-right: 4px;"></i> Priorità ${escapeHTML(ETICHETTA_PRIORITA[report.priority] || report.priority || 'N/D')}</span>
                </div>
                <span style="color: var(--text-muted); margin-left: auto; display: inline-flex; align-items: center; height: 26px;"><i class="far fa-clock" style="margin-right: 4px;"></i> <span id="dyn-updated">${createdAt}</span> - ${escapeHTML(report.creator_fullname || 'Sconosciuto')}</span>
            </div>

            ${hazardHTML}

            <div class="descrizione-segnalazione">
                <!-- L'unico campo in cui vogliamo del markup: gli a capo. La lista
                     degli attributi e' VUOTA di proposito: con la sola lista dei tag,
                     un <br style="position:fixed;inset:0"> resta un <br> valido e
                     copre lo schermo della sala operativa. -->
                ${DOMPurify.sanitize(report.description || '<em style="color:var(--text-muted);">Nessuna descrizione.</em>', { ALLOWED_TAGS: ['br'], ALLOWED_ATTR: [], ALLOW_DATA_ATTR: false })}
            </div>
            <div id="action-bar-icons" class="azioni-segnalazione"></div>

            <div class="dati-segnalazione">
                <div style="display: flex; gap: 8px; align-items: flex-start;">
                    <i class="fas fa-map-marker-alt" style="color: var(--info-text); margin-top: 2px; width: 14px; text-align: center;"></i>
                    <div style="flex: 1; min-width: 0;">
                        <div id="dyn-address" style="font-weight: 600; line-height: 1.2;">${escapeHTML(luogoDi(report, 'Indirizzo N/D'))}</div>
                        <div id="dyn-coords" style="color: var(--text-muted); font-size: 0.7rem; margin-top: 2px;">${coordsText}</div>
                    </div>
                </div>
                <div style="display: flex; gap: 8px; align-items: flex-start;">
                    <i class="fas fa-user" style="color: var(--warning-text); margin-top: 2px; width: 14px; text-align: center;"></i>
                    <div style="flex: 1; min-width: 0;">
                        <div style="font-weight: 600; line-height: 1.2;">${escapeHTML(report.reporter_name || 'N/D')}</div>
                        <div style="font-weight: 600; color: var(--success-text); margin-top: 2px;"><i class="fas fa-phone-alt" style="font-size: 0.7rem;"></i> ${escapeHTML(report.reporter_contact || 'N/D')}</div>
                    </div>
                </div>
                <div style="display: flex; gap: 12px; align-items: center; grid-column: 1 / -1; border-top: 1px solid var(--border-light-color); padding-top: 8px;">
                    <i class="fas fa-truck-pickup" style="color: #8b5cf6; width: 14px; text-align: center; font-size: 1.1rem;"></i>
                    <div style="flex: 1; display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                        <span style="font-weight: 700; color: var(--text-muted); font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.5px;">Squadre Assegnate:</span>
                        <div style="display: flex; gap: 6px; flex-wrap: wrap;" id="dyn-teams">${teamNames}</div>
                    </div>
                    ${(currentUserRole !== 'esterno' && reportIsModifiableByCurrentUser) ? `<button id="bottom-panel-assign-btn" class="button-style">Gestisci</button>` : ''}
                </div>
            </div>

            <div style="display: flex; flex-direction: column; gap: 5px; margin-bottom: 10px;">
                <div id="dynamic-image-gallery" style="display: flex; gap: 5px; overflow-x: auto; padding-bottom: 2px;"></div>
            </div>
        `;
        bottomPanelMainContent.appendChild(detailsWrapper);
        const sezioneFunzioni = document.createElement('div');
        detailsWrapper.querySelector('#dynamic-image-gallery')?.parentElement?.before(sezioneFunzioni);
        window.Funzioni?.montaIncarichi(sezioneFunzioni, report, { modificabile: reportIsModifiableByCurrentUser });

        const actionBarIcons = detailsWrapper.querySelector('#action-bar-icons');
        const quickStatusArea = detailsWrapper.querySelector('#quick-status-area');
        const quickPriorityArea = detailsWrapper.querySelector('#quick-priority-area');
        const imageGallery = detailsWrapper.querySelector('#dynamic-image-gallery');

        const assignBtn = document.getElementById('bottom-panel-assign-btn');
        if (assignBtn) {
            assignBtn.onclick = () => openAssignTeamModal(report);
        }

        if (currentUserRole !== 'esterno' && reportIsModifiableByCurrentUser) {
            quickStatusArea.innerHTML = `
                <select id="detail-status-select" style="box-sizing: border-box; height: 26px; margin: 0; padding: 0 4px; border-radius: 4px; font-size: 0.75rem; font-weight: bold; cursor: pointer; outline: none; transition: all 0.2s;">
                    <option value="New" class="tono-rosso">Nuova</option>
                    <option value="Open" class="tono-rosso">Aperta</option>
                    <option value="InProgress" class="tono-verde">In corso</option>
                    <option value="Closed" class="tono-grigio">Chiusa</option>
                </select>
            `;
            const statusSelect = quickStatusArea.querySelector('#detail-status-select');
            statusSelect.value = report.status || 'New';
            
            const updateStatusColor = () => coloraScelta(statusSelect);
            updateStatusColor();

            statusSelect.addEventListener('change', () => { 
                updateStatusColor();
                const fakeFeedback = document.createElement('span');
                handleSaveStatus(report, statusSelect.value, fakeFeedback, statusSelect, report.status);
            });

            quickPriorityArea.innerHTML = `
                <select id="detail-priority-select" style="box-sizing: border-box; height: 26px; margin: 0; padding: 0 4px; border-radius: 4px; font-size: 0.75rem; font-weight: bold; cursor: pointer; outline: none; transition: all 0.2s;">
                    <option value="Low" class="tono-verde">Bassa</option>
                    <option value="Medium" class="tono-ambra">Media</option>
                    <option value="High" class="tono-rosso">Alta</option>
                </select>
            `;
            const prioritySelect = quickPriorityArea.querySelector('#detail-priority-select');
            prioritySelect.value = report.priority || 'Medium';

            const updatePriorityColor = () => coloraScelta(prioritySelect);
            updatePriorityColor();

            prioritySelect.addEventListener('change', async () => { 
                updatePriorityColor();
                prioritySelect.disabled = true;
                try {
                    restaInCoda(await fetchApi('/api/reports/' + report.id, {
                        method: 'PUT',
                        body: JSON.stringify({ priority: prioritySelect.value }),
                        coda: `Segnalazione n. ${report.id}: priorità ${prioritySelect.selectedOptions[0]?.textContent || prioritySelect.value}`
                    }), 'La priorità');
                } catch (error) {
                    console.error('Errore aggiornamento priorità:', error);
                    prioritySelect.value = report.priority;
                    updatePriorityColor();
                    notifica('Errore durante l\'aggiornamento della priorità: ' + error.message, 'errore');
                } finally {
                    prioritySelect.disabled = false;
                }
            });
        }

        if (report.image_urls?.length > 0) {
            report.image_urls.forEach(imageUrl => {
                const imgLink = document.createElement('a');
                imgLink.href = imageUrl; imgLink.target = '_blank';
                imgLink.innerHTML = `<img src="${imageUrl}" alt="Img" style="height: 40px; width: 40px; object-fit: cover; border-radius: 4px; border: 1px solid var(--border-color);">`;
                imageGallery.appendChild(imgLink);
            });
        }

        if (reportIsModifiableByCurrentUser) {
            const updateCoordsBtn = document.createElement('button');
            updateCoordsBtn.id = 'details-panel-update-coords-btn';
            updateCoordsBtn.className = 'button-style button-secondary';
            updateCoordsBtn.title = 'Scegli il punto sulla mappa';
            updateCoordsBtn.innerHTML = isUpdatingCoordsFromPanel && reportIdForCoordUpdate === report.id ? PULSANTE_PUNTO.annulla : PULSANTE_PUNTO.scegli;
            updateCoordsBtn.addEventListener('click', () => {
                if (isUpdatingCoordsFromPanel && reportIdForCoordUpdate === report.id) cancelCoordinateUpdateFromPanel();
                else initiateCoordinateUpdateFromPanel(report.id);
            });
            actionBarIcons.appendChild(updateCoordsBtn);
        }

        if (currentUserRole !== 'esterno' && reportIsModifiableByCurrentUser) {
            const editBtn = document.createElement('button');
            editBtn.id = 'bottom-panel-edit-btn';
            editBtn.className = 'button-style button-secondary';
            editBtn.innerHTML = '<i class="fas fa-pencil-alt"></i> Modifica';
            editBtn.addEventListener('click', () => openEditModal(report.id));
            actionBarIcons.appendChild(editBtn);

            const addImgBtn = document.createElement('button');
            addImgBtn.id = 'details-panel-add-images-btn';
            addImgBtn.className = 'button-style button-secondary';
            addImgBtn.innerHTML = '<i class="fas fa-camera"></i> Foto';
            addImgBtn.onclick = () => { if (reportImageUploadInput) reportImageUploadInput.click(); };
            actionBarIcons.appendChild(addImgBtn);
        }
        
        const printLink = document.createElement('a');
        printLink.href = `/print-report.html?id=${reportId}`;
        printLink.target = '_blank';
        printLink.className = 'button-style button-secondary';
        printLink.innerHTML = '<i class="fas fa-print"></i> Stampa';
        actionBarIcons.appendChild(printLink);

        bottomPanelUpdatesList.innerHTML = '';
        let lastViewedTimestampStr = window.reportLastViewedLogTimestamp.get(String(reportId));
        let lastViewedDate = null;
        if(lastViewedTimestampStr) { try { lastViewedDate = new Date(lastViewedTimestampStr); } catch(e) {} }
        const currentUserIdInt = parseInt(getCurrentUserId(), 10);

        if (updates.length > 0) {
            const nonLette = updates.filter(u => {
                if (!u?.update_timestamp) return false;
                if (u.user_id === currentUserIdInt) return false;
                const quando = new Date(u.update_timestamp);
                return !lastViewedDate || quando > lastViewedDate;
            });
            const primaNonLetta = nonLette.length > 0 ? nonLette[0].id : null;

            updates.forEach(update => {
                if (!update?.id || !update.update_timestamp) return;

                if (update.id === primaNonLetta) {
                    bottomPanelUpdatesList.appendChild(creaSeparatoreNuovi(nonLette.length));
                }

                const isMyOwnUpdate = update.user_id === currentUserIdInt;
                const quando = new Date(update.update_timestamp);
                const nuova = !isMyOwnUpdate && (!lastViewedDate || quando > lastViewedDate);
                bottomPanelUpdatesList.appendChild(creaVoceLog(update, isMyOwnUpdate, nuova));
            });

            const ultimaVoce = updates[updates.length - 1]?.update_timestamp;
            if (ultimaVoce) saveReadStatusToStorage(reportId, ultimaVoce);

            setTimeout(() => {
                const separatore = bottomPanelUpdatesList.querySelector('.separatore-nuovi');
                if (separatore) separatore.scrollIntoView({ block: 'center' });
                else bottomPanelUpdatesList.scrollTop = bottomPanelUpdatesList.scrollHeight;
            }, 50);
        } else {
            bottomPanelUpdatesList.innerHTML = '<li class="chat-bubble chat-system placeholder-log">Nessun aggiornamento. Inizia la conversazione.</li>';
            setTimeout(() => { bottomPanelUpdatesList.scrollTop = bottomPanelUpdatesList.scrollHeight; }, 50);
        }

        if (bottomPanelNewUpdateText) {
            bottomPanelNewUpdateText.value = '';
            const myUsername = localStorage.getItem('username') || 'Te';
            bottomPanelNewUpdateText.placeholder = `Scrivi nota come ${myUsername} e premi Invio...`;
        }
        
        bottomPanel.style.display = 'flex';

        toggleReportActions(!!activeEmergency && report.emergency_id === activeEmergency.id);

    } catch (error) {
        console.error(`Errore nel caricare i dettagli per report ${reportId}:`, error);
        bottomPanelMainContent.innerHTML = `<p style="color: red;">Impossibile caricare i dettagli: ${escapeHTML(error.message)}</p>`;
        bottomPanelUpdatesList.innerHTML = '<li>Errore caricamento aggiornamenti.</li>';
        toggleReportActions(false);
    }
}

function initiateCoordinateUpdateFromPanel(reportId) {
    if (isUpdatingCoordsFromPanel) { 
        cancelCoordinateUpdateFromPanel();
        return;
    }

    if (!map || !activeEmergency) {
        showTemporaryFeedback("Impossibile attivare la selezione sulla mappa. Emergenza non attiva.", "error");
        return;
    }
    
    reportIdForCoordUpdate = reportId;
    isUpdatingCoordsFromPanel = true; 

    const coordButton = document.getElementById('details-panel-update-coords-btn');
    if (coordButton) {
        coordButton.innerHTML = PULSANTE_PUNTO.annulla;
        coordButton.title = 'Annulla Selezione Coordinate';
    }

    map.on('click', handleMapClickForPanelCoordUpdate); 
    sceltaPunto(true);
    
    toggleActionButtonsAvailability(false, 'details-panel-update-coords-btn');
}

// Un punto dentro un'area aprirebbe il riquadro dell'area invece di sceglierlo.
// La finestra sparisce mentre si sceglie: la fascia sulla mappa dice cosa fare e come tornare indietro.
let annullaSceltaPunto = null;
function sceltaPunto(si, { annulla = null } = {}) {
    if (!map) return;
    const contenitore = map.getContainer();
    contenitore.style.cursor = si ? 'crosshair' : '';
    contenitore.classList.toggle('lm-disegnando', si);
    contenitore.classList.toggle('scelta-punto', si && !!annulla);
    let fascia = document.getElementById('fascia-scelta-punto');
    if (si && annulla) {
        if (!fascia) {
            fascia = document.createElement('div');
            fascia.id = 'fascia-scelta-punto';
            fascia.className = 'fascia-scelta-punto';
            fascia.setAttribute('role', 'status');
            const testo = document.createElement('span');
            testo.textContent = 'Clicca sulla mappa dove si trova la segnalazione · Esc per annullare';
            const pulsante = document.createElement('button');
            pulsante.type = 'button';
            pulsante.className = 'button-style button-secondary button-small';
            pulsante.textContent = 'Annulla';
            pulsante.addEventListener('click', (e) => { e.stopPropagation(); annullaSceltaPunto?.(); });
            fascia.append(testo, pulsante);
            L.DomEvent.disableClickPropagation(fascia);
            contenitore.appendChild(fascia);
        }
        fascia.hidden = false;
        annullaSceltaPunto = annulla;
    } else {
        if (fascia) fascia.hidden = true;
        annullaSceltaPunto = null;
    }
    if (si) map.closePopup();
}
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && annullaSceltaPunto) { e.preventDefault(); annullaSceltaPunto(); }
});

function cancelCoordinateUpdateFromPanel() {
    if (!isUpdatingCoordsFromPanel) return; 

    isUpdatingCoordsFromPanel = false;
    map.off('click', handleMapClickForPanelCoordUpdate); 
    sceltaPunto(false);
    
    const coordButton = document.getElementById('details-panel-update-coords-btn');
    if (coordButton) { 
        coordButton.innerHTML = PULSANTE_PUNTO.scegli;
        coordButton.title = 'Scegli il punto sulla mappa';
    }
    
    reportIdForCoordUpdate = null; 
    toggleActionButtonsAvailability(true);
}

async function handleMapClickForPanelCoordUpdate(e) { 
    if (!reportIdForCoordUpdate || !isUpdatingCoordsFromPanel) {
        cancelCoordinateUpdateFromPanel();
        return;
    }
    const { lat, lng } = e.latlng;
    const reportObject = currentReports.find(r => r.id === reportIdForCoordUpdate);
    const reportIdentifier = reportObject?.emergency_report_number || reportIdForCoordUpdate;

    map.off('click', handleMapClickForPanelCoordUpdate);
    sceltaPunto(false);
    if (await submitCoordinatesFromPanel(reportIdForCoordUpdate, lat, lng)) {
        notifica(`Segnalazione #${reportIdentifier} spostata.`, 'successo');
    }
    cancelCoordinateUpdateFromPanel(); 
}

async function submitCoordinatesFromPanel(reportId, latitude, longitude) { 
    console.log(`[PanelCoordUpdate] Invio nuove coordinate per report ${reportId}: Lat ${latitude}, Lon ${longitude}`);
    const updateCoordsBtn = document.getElementById('details-panel-update-coords-btn'); 
    if (updateCoordsBtn) {
        updateCoordsBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
        updateCoordsBtn.disabled = true;
    }

    try {
        await fetchApi(`/api/reports/${reportId}/coordinates`, {
            method: 'PUT',
            body: JSON.stringify({ latitude, longitude })
        });
        return true;
    } catch (error) {
        console.error(`[PanelCoordUpdate] Errore API aggiornamento coordinate per report ${reportId}:`, error);
        showTemporaryFeedback(`Errore aggiornamento coordinate: ${error.message}`, "error");
        return false;
    } finally {

        if (updateCoordsBtn && updateCoordsBtn.disabled) {
             updateCoordsBtn.disabled = false;
        }

    }
}

function toggleActionButtonsAvailability(enable, excludeButtonId = null) {
    const actionBarIcons = document.getElementById('action-bar-icons');
    if (actionBarIcons) {
        const buttons = actionBarIcons.querySelectorAll('button, a');
        buttons.forEach(button => {
            if (button.id !== excludeButtonId) { 
                button.disabled = !enable;
                button.style.opacity = enable ? '1' : '0.5';
                button.style.pointerEvents = enable ? 'auto' : 'none';
            }
        });
    }
}

async function handleSaveStatus(report, newStatus, feedbackElement, buttonElement, originalStatus) {
    const reportId = report.id;
    console.log(`Salvo stato '${newStatus}' per report ${reportId}`);
    if (!reportId || !newStatus || !feedbackElement || !buttonElement) return;

    feedbackElement.textContent = 'Salvataggio...';
    feedbackElement.style.color = '';
    buttonElement.disabled = true;

    const isClosingReport = TERMINAL_REPORT_STATUSES.includes(newStatus);
    const isReopeningReport = TERMINAL_REPORT_STATUSES.includes(originalStatus) && ACTIVE_REPORT_STATUSES.includes(newStatus);

    try {
        // Lo stato che avevo davanti: se arriva tardi e intanto è cambiato, il server non scrive.
        const updatedReportData = await fetchApi(`/api/reports/${reportId}`, {
            method: 'PUT',
            body: JSON.stringify({ status: newStatus, stato_atteso: originalStatus }),
            coda: `Segnalazione n. ${reportId}: stato "${newStatus}"`
        });
        if (restaInCoda(updatedReportData, 'Il cambio di stato')) {
            feedbackElement.textContent = 'In coda: parte quando torna il server.';
            feedbackElement.style.color = '';
            return;
        }

        console.log(`Stato report ${reportId} aggiornato a ${newStatus} nel backend.`);
        feedbackElement.textContent = 'Stato salvato!';
        if (isClosingReport && ACTIVE_REPORT_STATUSES.includes(originalStatus)) offriAnnullaChiusura(updatedReportData, originalStatus);
        feedbackElement.style.color = 'green';

        if (reportMarkerReferences[reportId]) {
            const reportToUpdate = currentReports.find(r => r.id === reportId);
            if (reportToUpdate) {
                reportToUpdate.status = newStatus;
                const selectedIcon = createReportDivIcon(reportToUpdate);
                reportMarkerReferences[reportId].setIcon(selectedIcon);
            }
        } else { 
            console.warn(`Marker mappa per report ${reportId} non trovato.`); 
        }

        if (isClosingReport && !showOnlyClosedReports) {
            console.log(`Report ${reportId} (${newStatus}) chiuso/risolto e vista attiva. Rimuovo riga da UI.`);
            const reportRow = reportListBody?.querySelector(`.inbox-card[data-report-id="${reportId}"]`);
            if (reportRow) { reportRow.remove(); console.log(` - Riga tabella rimossa.`); }
            else { console.warn(` - Riga tabella per report ${reportId} non trovata.`); }
            if (currentlyDisplayedReportId === parseInt(reportId, 10)) {
                 console.log(" - Chiudo pannello dettagli perché il report è stato chiuso/risolto.");
                 closeBottomPanel();
            }
        }
        else if (currentlyDisplayedReportId === parseInt(reportId, 10)) {
             console.log(" - Ricarico dettagli pannello.");
             showReportDetails(parseInt(reportId, 10));
        }

        // Le squadre tornano libere; il server lo conferma con reload_squadre.
        if (isClosingReport || isReopeningReport) {
             console.log(`Aggiornamento stato locale squadre per report ${reportId} (nuovo stato: ${newStatus})`);
             const teamIdsAffected = (report.assigned_teams || []).map(t => t.id);

             teamIdsAffected.forEach(teamId => {
                 const teamIndex = allTeamsList.findIndex(t => t.id === teamId);
                 if (teamIndex > -1) {

                     allTeamsList[teamIndex].active_target_info = null;
                     console.log(`  -> Stato locale team ${teamId} aggiornato: active_target_info = null (report ${isClosingReport ? 'chiuso' : 'riaperto'})`);
                 } else {
                     console.warn(`  -> Team ${teamId} (precedentemente assegnato a report ${reportId}) non trovato in allTeamsList.`);
                 }
             });
             updateTeamStatusPanel();
        }

        setTimeout(() => { feedbackElement.textContent = ''; feedbackElement.style.color = ''; }, 3000);

    } catch (error) {
        console.error(`Errore salvataggio stato report ${reportId}:`, error);
        feedbackElement.textContent = `Errore: ${error.message}`;
        feedbackElement.style.color = 'red';
        const statusSelect = document.getElementById('detail-status-select');
        if(statusSelect && typeof originalStatus !== 'undefined') statusSelect.value = originalStatus;
    } finally {
        buttonElement.disabled = false;
    }
}

function openCreateModal() {
    if (!createReportModal || !createReportForm) return;
    createReportForm.reset();
    disegnaSceltaTipo('altro');
    const avvisoVicine = document.getElementById('vicine-avviso');
    if (avvisoVicine) { avvisoVicine.hidden = true; delete avvisoVicine.dataset.confermata; }
    mapSelectionFeedback.textContent = '';
    deactivateMapSelectionMode();
    createReportModal.style.display = 'flex';
    document.getElementById('create-title').focus();
    console.log("Modale creazione aperto.");
}

// Esc chiude la finestra solo se non c'è niente da perdere.
[createReportForm, editReportForm, uploadDocForm, openEmergencyForm].forEach(modulo => {
    modulo?.addEventListener('input', () => { modulo.dataset.toccato = 'si'; });
    modulo?.addEventListener('reset', () => { delete modulo.dataset.toccato; });
});
const inVista = (finestra) => !!finestra && finestra.style.display !== 'none';
document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const toccato = (modulo) => modulo?.dataset.toccato === 'si';
    if (inVista(teamMembersModal)) closeTeamMembersModal();
    else if (inVista(assignTeamModal)) closeAssignTeamModal();
    else if (inVista(createReportModal)) {
        const altro = document.querySelector('#create-tipo [aria-checked="true"]')?.dataset.tipo !== 'altro' || createLatitudeInput.value;
        if (!toccato(createReportForm) && !altro) closeCreateModal();
    } else if (inVista(editReportModal)) { if (!toccato(editReportForm)) closeEditModal(); }
    else if (inVista(uploadDocModal)) { if (!toccato(uploadDocForm)) closeUploadDocModal(); }
    else if (inVista(openEmergencyModalElement)) { if (!toccato(openEmergencyForm)) closeEmergencyModal(); }
});

function closeCreateModal() {
    if (!createReportModal) return;
    if (isSelectingOnMap) { deactivateMapSelectionMode(); }
    createReportModal.style.display = 'none';
    if (tempSelectionMarker) {
        map.removeLayer(tempSelectionMarker);
        tempSelectionMarker = null;
    }
}

function toggleMapSelectionMode() {
     if (!map) return;
     isSelectingOnMap = !isSelectingOnMap;
     if (isSelectingOnMap) { activateMapSelectionMode(); }
     else { deactivateMapSelectionMode(); }
}

function activateMapSelectionMode(){
    if (!createReportModal || !map) return;
    isSelectingOnMap = true;
    createReportModal.style.display = 'none';
    map.on('click', onMapClickSelectCoord);
    sceltaPunto(true, { annulla: () => { deactivateMapSelectionMode(); createReportModal.style.display = 'flex'; } });
    mapSelectionFeedback.textContent = '';
    if(createSelectOnMapBtn) createSelectOnMapBtn.textContent = 'Annulla Selezione';
    console.log("Modalità selezione su mappa ATTIVATA, modale nascosto.");
}

function deactivateMapSelectionMode() {
    if (!map) return;
    isSelectingOnMap = false;
    map.off('click', onMapClickSelectCoord);
    sceltaPunto(false);
    if(createSelectOnMapBtn) createSelectOnMapBtn.textContent = 'Mappa';
    console.log("Modalità selezione su mappa DISATTIVATA");
}

function onMapClickSelectCoord(e) {
    if (!createLatitudeInput || !createLongitudeInput || !createReportModal) return;
    const { lat, lng } = e.latlng;
    createLatitudeInput.value = lat.toFixed(6);
    createLongitudeInput.value = lng.toFixed(6);
    mapSelectionFeedback.textContent = `Coordinate selezionate: ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    if (tempSelectionMarker) {
        tempSelectionMarker.setLatLng(e.latlng);
    } else {
        tempSelectionMarker = L.marker(e.latlng, { icon: defaultReportIcon }).addTo(map);
    }
    createReportModal.style.display = 'flex';
    deactivateMapSelectionMode();
    console.log("Coordinate selezionate su mappa, modale ri-mostrato (nessun marker aggiunto).");
}

async function handleCreateReportSubmit(event) {
    event.preventDefault();
    const title = document.getElementById('create-title').value.trim();
    const latitudeStr = document.getElementById('create-latitude').value;
    const longitudeStr = document.getElementById('create-longitude').value;
    const reporterName = document.getElementById('create-reporter-name').value.trim();
    const reporterContact = document.getElementById('create-reporter-contact').value.trim();

    if (!title) { notifica('Scrivi almeno cosa succede (il titolo).', 'attenzione'); return; }

    const latNum = latitudeStr ? parseFloat(latitudeStr) : null;
    const lonNum = longitudeStr ? parseFloat(longitudeStr) : null;
    
    let finalLat = null;
    let finalLon = null;
    if (latNum !== null && lonNum !== null && !isNaN(latNum) && !isNaN(lonNum)) {
         finalLat = latNum;
         finalLon = lonNum;
    } else if (latNum !== null || lonNum !== null) {

         notifica('Inserire entrambe le coordinate (Latitudine e Longitudine) o nessuna delle due. Assicurarsi siano numeri validi.', 'attenzione');
         return;
    }

    // Prima di creare, le aperte entro 100 metri: due telefonate per lo stesso albero non diventano due segnalazioni.
    const avvisoVicine = document.getElementById('vicine-avviso');
    if (finalLat !== null && avvisoVicine && avvisoVicine.dataset.confermata !== `${finalLat},${finalLon}`) {
        const vicine = await fetchApi(`/api/reports/vicine?lat=${finalLat}&lon=${finalLon}`).catch(() => []);
        if (Array.isArray(vicine) && vicine.length) {
            mostraVicine(vicine, `${finalLat},${finalLon}`);
            return;
        }
    }

    const reportData = {
        title,
        description: document.getElementById('create-description').value.trim() || null,
        priority: document.getElementById('create-priority').value,
        location_address: document.getElementById('create-location').value.trim() || null,
        latitude: finalLat,
        longitude: finalLon,
        reporter_name: reporterName,
        reporter_contact: reporterContact,
        tipo: document.querySelector('#create-tipo [aria-checked="true"]')?.dataset.tipo || 'altro'
    };
    const submitButton = event.target.querySelector('button[type="submit"]');
    try {
        if(submitButton) submitButton.disabled = true; submitButton.textContent = 'Creazione...';
        const newReport = await fetchApi('/api/reports', {
            method: 'POST', body: JSON.stringify(reportData), coda: `Nuova segnalazione "${reportData.title}"`
        });
        restaInCoda(newReport, 'La segnalazione');
        console.log('Segnalazione creata:', newReport);
        closeCreateModal();
    } catch (error) {
        console.error("Errore creazione segnalazione:", error);
        showTemporaryFeedback(`Errore creazione: ${error.message}`);
    } finally {
         if(submitButton) submitButton.disabled = false; submitButton.textContent = 'Crea segnalazione';
    }
}

async function openEditModal(reportId) {
    if (!editReportModal || !editReportForm || !reportId) { console.error("Elementi modale modifica o ID report mancanti."); return; }
    console.log(`Apertura modale modifica per report ${reportId}`);

    try {
        editReportForm.reset();
        if(editReportIdSpan) editReportIdSpan.textContent = `${reportId} (Caricamento...)`;
        editReportModal.style.display = 'flex';

        const data = await fetchApi(`/api/reports/${reportId}`);
        const report = data?.report;
        if (!report) throw new Error(`Dati report ${reportId} non trovati.`);

        const displayValue = report.emergency_report_number ?? report.id;
        if(editReportIdSpan) editReportIdSpan.textContent = displayValue;
        document.getElementById('edit-reportId-hidden').value = report.id;
        document.getElementById('edit-title').value = report.title || '';
        document.getElementById('edit-description').value = report.description || '';
        document.getElementById('edit-priority').value = report.priority || 'Medium';
        riempiTipi(document.getElementById('edit-tipo'), report.tipo || 'altro');
        const editStatusSelect = document.getElementById('edit-status');
        if (editStatusSelect) {
            editStatusSelect.innerHTML = `
                <option value="New">New</option>
                <option value="Open">Open</option>
                <option value="InProgress">In Progress</option>
                <option value="Closed">Closed</option>
            `;
            editStatusSelect.value = report.status || 'New';
            editStatusSelect.dataset.statoAtteso = report.status || '';
        }
        document.getElementById('edit-location').value = report.location_address || '';
        document.getElementById('edit-reporter-name').value = report.reporter_name || '';
        document.getElementById('edit-reporter-contact').value = report.reporter_contact || '';
        document.getElementById('edit-environmental-hazard').value = report.environmental_hazard || '';
        if(editLatitudeInput) editLatitudeInput.value = report.latitude ?? '';
        if(editLongitudeInput) editLongitudeInput.value = report.longitude ?? '';
        if(editMapSelectionFeedback) editMapSelectionFeedback.textContent = '';
        deactivateMapSelectionModeEdit();

    } catch (error) {
        console.error(`Errore apertura modale modifica report ${reportId}:`, error);
        closeEditModal();
    }
}

function toggleMapSelectionModeEdit() {
     if (!map) return;
     isSelectingOnMap = !isSelectingOnMap;
     if (isSelectingOnMap) { activateMapSelectionModeEdit(); }
     else { deactivateMapSelectionModeEdit(); }
}

function activateMapSelectionModeEdit(){
    if (!editReportModal || !map) return;
    isSelectingOnMap = true;
    editReportModal.style.display = 'none';
    map.on('click', onMapClickSelectCoordEdit);
    sceltaPunto(true, { annulla: () => { deactivateMapSelectionModeEdit(); editReportModal.style.display = 'flex'; } });
    if(editMapSelectionFeedback) editMapSelectionFeedback.textContent = '';
    if(editSelectOnMapBtn) editSelectOnMapBtn.textContent = 'Annulla Selezione';
    console.log("Modalità selezione su mappa ATTIVATA (Edit), modale nascosto.");
}

function deactivateMapSelectionModeEdit() {
    if (!map) return;
    isSelectingOnMap = false;
    map.off('click', onMapClickSelectCoordEdit); 
    sceltaPunto(false);
    if(editSelectOnMapBtn) editSelectOnMapBtn.textContent = 'Seleziona su Mappa';
    console.log("Modalità selezione su mappa DISATTIVATA (Edit)");
}

function onMapClickSelectCoordEdit(e) { 
    if (!editLatitudeInput || !editLongitudeInput || !editReportModal) return;
    const { lat, lng } = e.latlng;
    editLatitudeInput.value = lat.toFixed(6);
    editLongitudeInput.value = lng.toFixed(6); 
    if(editMapSelectionFeedback) editMapSelectionFeedback.textContent = `Coordinate selezionate: ${lat.toFixed(4)}, ${lng.toFixed(4)}`;

    if (tempSelectionMarker) {
        tempSelectionMarker.setLatLng(e.latlng);
    } else {
        tempSelectionMarker = L.marker(e.latlng, { icon: defaultReportIcon }).addTo(map);
    }

    editReportForm.dataset.toccato = 'si';
    editReportModal.style.display = 'flex';
    deactivateMapSelectionModeEdit();
    console.log("Coordinate selezionate su mappa (Edit), modale ri-mostrato.");
}

function closeEditModal() {
    if (!editReportModal) return;
    if (isSelectingOnMap) { 
       deactivateMapSelectionModeEdit();
    }
    editReportModal.style.display = 'none';
    if (tempSelectionMarker) {
        map.removeLayer(tempSelectionMarker);
        tempSelectionMarker = null;
    }
}

async function handleEditReportSubmit(event) {
    event.preventDefault();
    if (!editReportForm) return;
    const reportId = document.getElementById('edit-reportId-hidden').value;
    if (!reportId) { notifica("Errore: ID report mancante.", 'errore'); return; }
    const reporterName = document.getElementById('edit-reporter-name').value.trim();
    const reporterContact = document.getElementById('edit-reporter-contact').value.trim();
    const latitudeStr = editLatitudeInput.value.trim();
    const longitudeStr = editLongitudeInput.value.trim();
    let finalLat = null;
    let finalLon = null;

    if (latitudeStr !== '' || longitudeStr !== '') {
         const parsedLat = parseFloat(latitudeStr);
         const parsedLon = parseFloat(longitudeStr);
         if (!isNaN(parsedLat) && !isNaN(parsedLon)) {
              finalLat = parsedLat;
              finalLon = parsedLon;
         } else {
              notifica('Se inserite, entrambe le coordinate devono essere numeri validi.', 'attenzione');
              return;
         }
    }

    const updatedData = {
        title: document.getElementById('edit-title').value.trim(),
        description: document.getElementById('edit-description').value.trim(),
        priority: document.getElementById('edit-priority').value,
        tipo: document.getElementById('edit-tipo').value || 'altro',
        status: document.getElementById('edit-status').value,
        stato_atteso: document.getElementById('edit-status').dataset.statoAtteso || undefined,
        location_address: document.getElementById('edit-location').value.trim(),
        reporter_name: reporterName,
        reporter_contact: reporterContact,
        environmental_hazard: document.getElementById('edit-environmental-hazard').value.trim() || null,
        latitude: finalLat,
        longitude: finalLon
    };

    if (!updatedData.title) { notifica('Il titolo è obbligatorio.', 'attenzione'); return; }

    const submitButton = editReportForm.querySelector('button[type="submit"]');
    console.log(`Salvataggio modifiche (incluse coordinate?) per report ${reportId}:`, updatedData);

    try {
        if(submitButton) submitButton.disabled = true; submitButton.textContent = 'Salvataggio...';
        const savedReport = await fetchApi(`/api/reports/${reportId}`, {
            method: 'PUT', body: JSON.stringify(updatedData), coda: `Segnalazione n. ${reportId}: modifiche alla scheda`
        });
        console.log('Report aggiornato:', savedReport);
        closeEditModal();
        if (restaInCoda(savedReport, 'La modifica')) return;
        if (savedReport.status === 'Closed' && ACTIVE_REPORT_STATUSES.includes(updatedData.stato_atteso)) offriAnnullaChiusura(savedReport, updatedData.stato_atteso);
        if (currentlyDisplayedReportId === parseInt(reportId, 10)) {
            showReportDetails(parseInt(reportId, 10));
        }
    } catch (error) {
        console.error(`Errore aggiornamento report ${reportId}:`, error);
        showTemporaryFeedback(`Errore salvataggio: ${error.message}`);
    } finally {
        if(submitButton) submitButton.disabled = false; submitButton.textContent = 'Salva';
    }
}

async function loadAllTeams() {

    try {
        console.log("Caricamento lista globale squadre...");
        const teams = await fetchApi('/api/squadre');
        allTeamsList = teams || [];
        console.log(`Caricate ${allTeamsList.length} squadre.`);
    } catch (error) {
        console.error("Errore caricamento lista globale squadre:", error);
        allTeamsList = [];
    }
}

async function openAssignTeamModal(report) {
    const modal = assignTeamModal;
    const assignedListUl = assignedTeamsListUl;
    const availableListUl = availableTeamsListUl;
    const reportIdSpan = assignModalReportIdSpan;
    const reportTitleSpan = assignModalReportTitleSpan;
    const searchInput = assignTeamSearchInput;

    if (!modal || !report || !assignedListUl || !availableListUl || !reportIdSpan || !reportTitleSpan || !searchInput) {
        console.error("Elementi modale assegnazione o dati report mancanti.");
        return;
    }
    console.log(`Apertura modale assegnazione per report ${report.id}. Dati report:`, JSON.parse(JSON.stringify(report)));
    currentReportForAssignment = report;

    const displayValue = report.emergency_report_number ?? report.id;
    reportIdSpan.textContent = displayValue;
    reportTitleSpan.textContent = report.title;

    searchInput.value = '';
    assignedListUl.innerHTML = '';
    availableListUl.innerHTML = '<li>Caricamento disponibili...</li>';

    const selettoreMotivo = document.getElementById('no-team-reason-select');
    if (selettoreMotivo) {
        selettoreMotivo.value = report.no_team_reason || '';
        selettoreMotivo.disabled = false;
    }

    const assignedTeamEntries = report.assigned_teams || [];
    console.log(`[openAssignTeamModal] Squadre da visualizzare come assegnate (da report.assigned_teams):`, JSON.parse(JSON.stringify(assignedTeamEntries)));
    populateTeamAssignmentList(assignedListUl, assignedTeamEntries, 'remove');

    modal.style.display = 'flex';

    try {
        console.log("Chiamata API per squadre disponibili (/api/squadre/disponibili)...");
        const availableTeamsFullData = await fetchApi(`/api/squadre/disponibili`);
        currentAvailableTeamsAssign = availableTeamsFullData || [];
        console.log(`[openAssignTeamModal] Squadre disponibili ricevute da API: ${currentAvailableTeamsAssign.length}`);

        const assignedTeamIds = new Set(assignedTeamEntries.map(t => t.id));
        const trulyAvailableTeams = currentAvailableTeamsAssign.filter(team => !assignedTeamIds.has(team.id));

        populateTeamAssignmentList(availableListUl, trulyAvailableTeams, 'add');
        console.log("Lista squadre disponibili popolata.");

    } catch (error) {
        console.error("Errore caricamento squadre disponibili:", error);
        availableListUl.innerHTML = '<li>Errore caricamento squadre disponibili.</li>';
        currentAvailableTeamsAssign = [];
    }
}

function populateAvailableTeamsList(assignedTeamIds = [], searchTerm = '') {
     if (!availableTeamsListUl) return;
     availableTeamsListUl.innerHTML = '';
     const lowerSearchTerm = searchTerm.toLowerCase();

     const availableTeams = allTeamsList.filter(team =>
         !assignedTeamIds.includes(team.id) &&
         (team.nome.toLowerCase().includes(lowerSearchTerm))
     );

     if (availableTeams.length === 0) {
         availableTeamsListUl.innerHTML = '<li>Nessuna squadra disponibile trovata.</li>';
         return;
     }

     availableTeams.forEach(team => {
         const li = document.createElement('li');
         li.innerHTML = `
             <span>${escapeHTML(team.nome)} (ID: ${escapeHTML(team.id)})</span>
             <button class="assign-team-btn" data-team-id="${escapeHTML(team.id)}">Assegna</button>
         `;
         li.querySelector('.assign-team-btn').addEventListener('click', (e) => {
             const teamIdToAdd = parseInt(e.currentTarget.dataset.teamId, 10);
             handleAddOrRemoveTeamAssignment(currentReportForAssignment.id, teamIdToAdd, 'add', e.currentTarget);
         });
         availableTeamsListUl.appendChild(li);
     });
}

function closeAssignTeamModal() {
    if (!assignTeamModal) return;
    assignTeamModal.style.display = 'none';
    currentReportForAssignment = null;
    console.log("Modale assegnazione chiuso.");
    if (currentlyDisplayedReportId) {
         showReportDetails(currentlyDisplayedReportId);
    }
}

async function updateTeamStatusPanel() {
    if (!teamStatusContentDiv) {
        console.error("Elemento #team-status-content non trovato!");
        return;
    }
    console.log("[updateTeamStatusPanel] Aggiornamento pannello UI...");
    teamStatusContentDiv.innerHTML = '';

    if (!allTeamsList || !allTeamsList.length) {
        teamStatusContentDiv.innerHTML = ruoliUtente().includes('esterno') ? '<span>Nessuna squadra.</span>'
            : '<span>Nessuna squadra: si compongono da <a href="/admin/squadre.html">Squadre</a>.</span>';
        return;
    }

    const now = Date.now();
    const currentTeamIdsOnPanel = new Set();
    
    allTeamsList.forEach((team) => {
        try {
            if (!team || team.id == null) {
                console.warn("[updateTeamStatusPanel] Saltato oggetto squadra non valido:", team);
                return;
            }
            const teamId = team.id;
            currentTeamIdsOnPanel.add(teamId);

            let teamSpan = teamStatusContentDiv.querySelector(`.team-status-item[data-team-id="${teamId}"]`);

            const lastUpdate = teamLastUpdateTimestamps.get(teamId);
            let isStale = true;
            if (lastUpdate) {
                 try {
                     const lastUpdateTs = new Date(lastUpdate).getTime();
                     if (!isNaN(lastUpdateTs)) isStale = (now - lastUpdateTs > STALE_TIMESTAMP_THRESHOLD);
                 } catch(e) { /* ignora */ }
            }

            let statusText = '';
            let breve = 'libera';
            let statusClass = 'team-available';
            const targetInfo = team.active_target_info;
            const prefix = team.nome_radio || 'N/D';
            const optionalName = team.nome && !team.coc ? ` (${team.nome})` : '';

            if (team.coc) {
                statusClass = 'team-coc';
                statusText = `(${team.membri?.length || 0} in sala)`;
                breve = `(${team.membri?.length || 0})`;
                isStale = false;
            } else if (!targetInfo) {
                statusText = '(Libera)';
            } else {
                statusClass = 'team-assigned';
                const progressiveNumber = targetInfo.target_report_progressive_number;
                const reportTitle = targetInfo.target_report_title;

                const statoSquadra = ETICHETTE_STATO_SQUADRA[targetInfo.stato] || 'Assegnata';
                if (progressiveNumber !== null && progressiveNumber !== undefined) {
                    statusText = `(${statoSquadra} &rarr; #${progressiveNumber})`;
                    breve = `${!targetInfo.stato || targetInfo.stato === 'assegnata' ? '&rarr;' : statoSquadra.toLowerCase()} #${progressiveNumber}`;
                } else {
                    statusText = `(Assegnata &rarr; ID: ${targetInfo.report_id})`;
                    breve = '&rarr; assegnata';
                    console.warn(`[updateTeamStatusPanel] Num. progressivo per report ${targetInfo.report_id} non trovato in active_target_info. Mostro ID.`);
                }
            }

            const newInnerHTML = `${window.Qualifiche?.bollino(team.qualifica) || ''}<strong>${escapeHTML(team.coc ? 'Sala' : prefix)}</strong> <span class="team-current-status">${breve}</span>`;
            const capo = team.caposquadra ? `\nCaposquadra: ${nomePersona(team.caposquadra)}${team.caposquadra.telefono ? ' · ' + team.caposquadra.telefono : ''}` : '';
            const newTitle = `Squadra: ${prefix}${optionalName}\nID: ${team.id}\nStato: ${statusText.replace('&rarr;', '→')}\nMembri: ${team.membri?.length || 0}${capo}`;
            const newClassName = `team-status-item ${statusClass}${team.qualifica ? ' squadra-esterna' : ''}${isStale ? ' team-marker-stale' : ''}`;

            if (teamSpan) {
                if (teamSpan.innerHTML !== newInnerHTML) teamSpan.innerHTML = newInnerHTML;
                if (teamSpan.title !== newTitle) teamSpan.title = newTitle;
                if (teamSpan.className !== newClassName) teamSpan.className = newClassName;
            } else {
                console.log(`[updateTeamStatusPanel] Creo nuovo span per team ${teamId}`);
                teamSpan = document.createElement('span');
                teamSpan.dataset.teamId = teamId;
                teamSpan.className = newClassName;
                teamSpan.innerHTML = newInnerHTML;
                teamSpan.title = newTitle;
                teamStatusContentDiv.appendChild(teamSpan);
            }

        } catch (loopError) {
            console.error(`[updateTeamStatusPanel] Errore durante elaborazione team ${team?.id} nel loop:`, loopError);
        }
    });
    const spansToRemove = [];
    teamStatusContentDiv.querySelectorAll('.team-status-item').forEach(span => {
        const spanTeamId = parseInt(span.dataset.teamId, 10);
        if (!currentTeamIdsOnPanel.has(spanTeamId)) {
            spansToRemove.push(span);
        }
    });
    spansToRemove.forEach(span => {
        console.log(`[updateTeamStatusPanel] Rimuovo span obsoleto per team ID ${span.dataset.teamId}`);
        span.remove();
    });
    // Prima la Sala operativa, poi le impegnate, poi le libere; dentro ogni gruppo per nome radio.
    const gruppo = (t) => (t.coc ? 0 : t.active_target_info ? 1 : 2);
    [...allTeamsList].filter(t => t?.id != null)
        .sort((a, b) => gruppo(a) - gruppo(b) || String(a.nome_radio || '').localeCompare(String(b.nome_radio || ''), 'it'))
        .forEach(t => {
            const span = teamStatusContentDiv.querySelector(`.team-status-item[data-team-id="${t.id}"]`);
            if (span) teamStatusContentDiv.appendChild(span);
        });
    aggiornaFrecceSquadre();

    if (teamStatusContentDiv.children.length === 0 && allTeamsList.length > 0) {
         teamStatusContentDiv.innerHTML = '<span>Errore: nessuna squadra da visualizzare?</span>';
    } else if (allTeamsList.length === 0){
         teamStatusContentDiv.innerHTML = '<span>Nessuna squadra configurata.</span>';
    }
    window.voceSala?.decoraBarraSquadre();
    // Un segnaposto nato prima dell'elenco delle squadre non sapeva della qualifica.
    for (const t of allTeamsList) {
        const marker = t?.id != null ? teamMarkerReferences[t.id] : null;
        if (marker) marker.setIcon(createTeamDivIcon({ squadra_id: t.id, nome_radio: t.nome_radio }, marker.getElement()?.classList.contains('team-marker-stale')));
    }

    console.log("[updateTeamStatusPanel] Pannello UI aggiornato.");
}

async function handleAddOrRemoveTeamAssignment(reportId, teamId, action, buttonElement) {
    if (!reportId || !teamId || !buttonElement) return;
    const isAssigning = action === 'add';
    const apiUrl = '/api/reports/' + reportId + '/teams' + (isAssigning ? '' : '/' + teamId);
    const apiMethod = isAssigning ? 'POST' : 'DELETE';
    const apiBody = isAssigning ? JSON.stringify({ teamId }) : null;

    const originalButtonText = buttonElement.textContent;
    buttonElement.disabled = true;
    buttonElement.textContent = '...';

    try {
        await fetchApi(apiUrl, { method: apiMethod, body: apiBody });

        updateLocalReportAssignment(reportId, teamId, isAssigning);
        const teamIndex = allTeamsList.findIndex(t => t.id === teamId);
        if (teamIndex > -1) {
            allTeamsList[teamIndex].active_target_info = isAssigning 
                ? { report_id: reportId, emergency_code: activeEmergency?.code || null } 
                : null;
        }

        const listItem = buttonElement.closest('li');
        if (listItem) {
            const targetList = isAssigning ? document.getElementById('assigned-teams-list') : document.getElementById('available-teams-list');
            const newAction = isAssigning ? 'remove' : 'add';
            
            const placeholder = targetList.querySelector('li:not([data-team-id])');
            if (placeholder) placeholder.remove();

            const newButton = document.createElement('button');
            newButton.dataset.teamId = teamId;
            newButton.innerHTML = isAssigning ? '<i class="fas fa-minus"></i> Rimuovi' : '<i class="fas fa-plus"></i> Assegna';
            newButton.style.cssText = isAssigning 
                ? 'background: #ef4444; color: white; border: none; border-radius: 50px; padding: 6px 14px; font-size: 0.75rem; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; box-shadow: 0 2px 4px rgba(239,68,68,0.2); transition: transform 0.1s;'
                : 'background: #10b981; color: white; border: none; border-radius: 50px; padding: 6px 14px; font-size: 0.75rem; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; box-shadow: 0 2px 4px rgba(16,185,129,0.2); transition: transform 0.1s;';
            
            newButton.addEventListener('mouseover', () => newButton.style.transform = 'scale(1.05)');
            newButton.addEventListener('mouseout', () => newButton.style.transform = 'scale(1)');
            newButton.addEventListener('click', (e) => {
                e.stopPropagation();
                handleAddOrRemoveTeamAssignment(reportId, teamId, newAction, e.currentTarget);
            });

            listItem.replaceChild(newButton, buttonElement);
            targetList.appendChild(listItem);

            const sourceList = isAssigning ? document.getElementById('available-teams-list') : document.getElementById('assigned-teams-list');
            if (sourceList.children.length === 0) {
                const emptyMsg = isAssigning ? 'Nessuna squadra disponibile.' : 'Nessuna squadra assegnata.';
                sourceList.innerHTML = `<li style="text-align: center; color: var(--text-muted); font-style: italic; padding: 15px; font-size: 0.9rem; border: none; background: transparent;">${emptyMsg}</li>`;
            }
        }

        updateTeamStatusPanel();

    } catch (error) {
        console.error(`Errore durante '${action}' team ${teamId} per report ${reportId}:`, error);
        showTemporaryFeedback(`Errore ${action === 'add' ? 'assegnazione' : 'rimozione'} squadra: ${error.message}`);
        buttonElement.disabled = false;
        buttonElement.textContent = originalButtonText;
    }
}

async function handleImageUpload(reportId, fileList) {
    if (!reportId || !fileList || fileList.length === 0) return;

    const formData = new FormData();
    for (let i = 0; i < fileList.length; i++) {
        formData.append('reportImages', fileList[i]);
    }

    const addImgBtnInPanel = document.getElementById('details-panel-add-images-btn');
    if (addImgBtnInPanel) {
        addImgBtnInPanel.disabled = true;
        addImgBtnInPanel.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    }

    try {
        await fetchApi(`/api/reports/${reportId}/images`, {
            method: 'POST',
            body: formData
        });
        showReportDetails(reportId);
    } catch (error) {
        console.error(`Errore upload immagini per report ${reportId}:`, error);
        showTemporaryFeedback(`Errore upload: ${error.message}`);
    } finally {
        if (addImgBtnInPanel) {
            addImgBtnInPanel.disabled = false;
            addImgBtnInPanel.innerHTML = '<i class="fas fa-images"></i>';
        }
    }
}

function mostraSigilloChiusura(codice, sigillo) {
    const finestra = document.createElement('dialog');
    finestra.className = 'sigillo-chiusura';
    const titolo = document.createElement('h2');
    titolo.textContent = codice ? `Emergenza ${codice} chiusa` : 'Emergenza chiusa';
    const spiega = document.createElement('p');
    spiega.textContent = "Questo è il sigillo dello storico alla chiusura: con questa riga si potrà dimostrare, anche fra anni, che diario e note dell'emergenza non sono stati cambiati. Copialo e conservalo fuori da ORION. Gli amministratori lo ricevono anche per email, se la posta è configurata, ed è stampato nel resoconto.";
    const testo = document.createElement('code');
    testo.textContent = sigillo;
    const esito = document.createElement('span');
    esito.className = 'sigillo-esito';
    esito.setAttribute('role', 'status');
    const copia = document.createElement('button');
    copia.type = 'button';
    copia.className = 'button-style';
    copia.textContent = 'Copia il sigillo';
    copia.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(sigillo);
            esito.textContent = 'Copiato.';
        } catch {
            const intervallo = document.createRange();
            intervallo.selectNodeContents(testo);
            const selezione = getSelection();
            selezione.removeAllRanges();
            selezione.addRange(intervallo);
            esito.textContent = 'Selezionato: copialo con Ctrl+C.';
        }
    });
    const chiudi = document.createElement('button');
    chiudi.type = 'button';
    chiudi.className = 'button-style button-secondary';
    chiudi.textContent = 'Chiudi';
    chiudi.addEventListener('click', () => finestra.close());
    finestra.addEventListener('close', () => finestra.remove());
    const azioni = document.createElement('div');
    azioni.className = 'sigillo-azioni';
    azioni.append(copia, chiudi, esito);
    finestra.append(titolo, spiega, testo, azioni);
    document.body.append(finestra);
    finestra.showModal();
}

async function chiediChiusuraEmergenza(codice) {
    let inVigore = [];
    try {
        const mappa = await fetchApi('/api/mappa/elementi');
        inVigore = (mappa?.emergenza || []).filter(m => m.emergency_id === activeEmergency?.id
            && ['strada_chiusa', 'zona_interdetta'].includes(m.tipo));
    } catch { /* senza l'elenco si chiude come sempre */ }
    return new Promise(risolvi => {
        const finestra = document.createElement('dialog');
        finestra.className = 'sigillo-chiusura chiusura-emergenza';
        const titolo = document.createElement('h2');
        titolo.textContent = `Chiudere l'emergenza ${codice}?`;
        const spiega = document.createElement('p');
        spiega.textContent = 'Le segnalazioni aperte vengono chiuse e archiviate e gli accessi esterni finiscono. Le squadre restano formate; si chiudono solo quelle rimaste vuote.';
        finestra.append(titolo, spiega);
        const caselle = [];
        if (inVigore.length) {
            const domanda = document.createElement('p');
            domanda.textContent = 'Queste strade chiuse e zone interdette non sono state tolte. Quelle spuntate restano sulla mappa anche dopo la chiusura, finché qualcuno non le toglie; le altre finiscono con l\'emergenza.';
            const elenco = document.createElement('div');
            elenco.className = 'chiusura-elenco';
            inVigore.forEach(m => {
                const riga = document.createElement('label');
                const casella = document.createElement('input');
                casella.type = 'checkbox';
                casella.checked = true;
                casella.value = m.id;
                const nome = document.createElement('span');
                nome.textContent = `${m.tipo === 'strada_chiusa' ? 'Strada chiusa' : 'Zona interdetta'}: ${m.nome || 'senza nome'}`;
                riga.append(casella, nome);
                elenco.append(riga);
                caselle.push(casella);
            });
            finestra.append(domanda, elenco);
        }
        const azioni = document.createElement('div');
        azioni.className = 'sigillo-azioni';
        const chiudi = document.createElement('button');
        chiudi.type = 'button';
        chiudi.className = 'button-style btn-pericolo';
        chiudi.textContent = 'Chiudi l\'emergenza';
        const annulla = document.createElement('button');
        annulla.type = 'button';
        annulla.className = 'button-style button-secondary';
        annulla.textContent = 'Annulla';
        azioni.append(chiudi, annulla);
        finestra.append(azioni);
        let scelta = null;
        chiudi.addEventListener('click', () => { scelta = caselle.filter(c => c.checked).map(c => Number(c.value)); finestra.close(); });
        annulla.addEventListener('click', () => finestra.close());
        finestra.addEventListener('close', () => { finestra.remove(); risolvi(scelta); });
        document.body.append(finestra);
        finestra.showModal();
        annulla.focus();
    });
}

async function handleCloseEmergencyClick() {
    if (!activeEmergency) {
        console.warn("Nessuna emergenza attiva da chiudere.");
        return;
    }
    const tieni = await chiediChiusuraEmergenza(activeEmergency.code);
    if (tieni) {
        if (closeEmergencyBtn) {
            closeEmergencyBtn.disabled = true;
            closeEmergencyBtn.textContent = 'Chiusura...';
        }
        try {
            // Il codice prima: il WebSocket può azzerare l'emergenza attiva prima della risposta.
            const codice = activeEmergency.code;
            const esito = await fetchApi('/api/emergencies/close', { method: 'POST', body: JSON.stringify({ tieni_in_vigore: tieni }) });
            if (esito?.sigillo) mostraSigilloChiusura(codice, esito.sigillo);
        } catch (error) {
            console.error("Errore durante la chiusura dell'emergenza:", error);
            showTemporaryFeedback(`Errore chiusura emergenza: ${error.message}`);
            if (closeEmergencyBtn) {
                closeEmergencyBtn.disabled = false;
                closeEmergencyBtn.innerHTML = '<i class="fas fa-door-closed"></i> Chiudi emergenza';
            }
        }
    }
}

function handleToggleDocsPanel() {
    if (!reportsManagementDiv) return;

    const isShowingDocs = reportsManagementDiv.classList.toggle('showing-docs');
    
    if (toggleDocsPanelBtn) {
        toggleDocsPanelBtn.classList.toggle('is-active', isShowingDocs);
    }
}

async function handleToggleClosedReports() {
    if (isTogglingView) {
        console.log("Toggle view bloccato: un altro caricamento è in corso.");
        return;
    }
    if (!activeEmergency) {
        console.warn("Toggle filtro ignorato: nessuna emergenza attiva.");
        return;
    }

    isTogglingView = true;
    if (toggleClosedBtn) toggleClosedBtn.disabled = true;

    try {
        showOnlyClosedReports = !showOnlyClosedReports;
        aggiornaRiepilogo();
        await loadReports(1, 25, showOnlyClosedReports, activeEmergency?.id);
    } catch (error) {
        console.error("Errore durante il cambio di vista dei report:", error);
    } finally {
        isTogglingView = false;
        if (toggleClosedBtn) toggleClosedBtn.disabled = false;
    }
}

function addReportMarkers(reports) {
    console.log(`[${new Date().toISOString()}] ==> addReportMarkers CALLED with ${reports.length} reports`);
    if (!reportMarkersLayer || !map || !Array.isArray(reports)) return;

    console.log(`[addReportMarkers] Processing ${reports.length} reports...`);

    reports.forEach(report => {

        let isValidCoord = false;
        let latNum = null;
        let lonNum = null;

        if (report.latitude != null && report.longitude != null) {
            latNum = parseFloat(report.latitude);
            lonNum = parseFloat(report.longitude);
            if (!isNaN(latNum) && !isNaN(lonNum)) {
                isValidCoord = true;
            }
        }

        if (isValidCoord) {
            
            let selectedIcon = createReportDivIcon(report);
            const reportId = report.id;
            const emergencyReportNumber = report.emergency_report_number;
            const displayValue = (emergencyReportNumber !== null && emergencyReportNumber !== undefined)
                                 ? emergencyReportNumber
                                 : reportId;
            const markerOptions = { icon: selectedIcon };
            
            const existingMarker = reportMarkerReferences[reportId];
            
            if (!existingMarker) {
                const marker = L.marker([latNum, lonNum], markerOptions);
                marker.reportId = reportId;
                marker.datiReport = report;
                marker.situazione = situazioneSegnalazione(report);
                marker.dati = { numero: displayValue, titolo: report.title || '', indirizzo: report.location_address || '' };
                marker.bindPopup(`<b>#${escapeHTML(displayValue)}: ${escapeHTML(report.title)}</b><br>Stato: ${escapeHTML(report.status)}`);
                marker.on('click', (e) => {
                    if (isUpdatingCoordsFromPanel) {
                        handleMapClickForPanelCoordUpdate(e);
                        return;
                    }
                    
                    if (isSelectingOnMap) {
                        if (createReportModal && createReportModal.style.display === 'none') {
                             onMapClickSelectCoord(e);
                        } else if (editReportModal && editReportModal.style.display === 'none') {
                             onMapClickSelectCoordEdit(e);
                        }
                        return;
                    }
                
                    showReportDetails(reportId);
                });
                reportMarkersLayer.addLayer(marker);
                console.log(`[${new Date().toISOString()}] +++ Added NEW Marker for report ${reportId}`);
                reportMarkerReferences[reportId] = marker;
            } else {
                console.log(`[${new Date().toISOString()}] ~~~ Updated Existing Marker for report ${reportId}`);
                existingMarker.setLatLng([latNum, lonNum]);
                existingMarker.datiReport = report;
                existingMarker.situazione = situazioneSegnalazione(report);
                existingMarker.setIcon(selectedIcon);
                reportMarkersLayer.refreshClusters?.(existingMarker);
                existingMarker.dati = { numero: displayValue, titolo: report.title || '', indirizzo: report.location_address || '' };
                existingMarker.setPopupContent(`<b>#${escapeHTML(displayValue)}: ${escapeHTML(report.title)}</b><br>Stato: ${escapeHTML(report.status)}`);
            }

        } else {
            
            if (reportMarkerReferences[report.id]) {
                console.log(`[addReportMarkers] Removing obsolete marker for report ${report.id} due to invalid/missing coordinates.`);
                reportMarkersLayer.removeLayer(reportMarkerReferences[report.id]);
                delete reportMarkerReferences[report.id];
            }
        }
    });

    console.log(`[addReportMarkers] Processing complete. Current marker references: ${Object.keys(reportMarkerReferences).length}`);
}

async function loadMoreReports(showClosed, emergencyId) { 
    if (isLoadingMore || currentReportListPage >= totalReportPages) return;
    isLoadingMore = true;
    const nextPage = currentReportListPage + 1;
    console.log(`Scroll Infinito: Carico INBOX pagina ${nextPage}...`);

    const loadingDiv = document.createElement('div');
    loadingDiv.id = 'loading-more-row';
    loadingDiv.innerHTML = `<div style="text-align: center; padding: 15px; font-style: italic; color: var(--text-muted);"><i class="fas fa-spinner fa-spin"></i> Caricamento...</div>`;
    if (reportListBody) reportListBody.appendChild(loadingDiv);

    try {
        await loadReports(nextPage, 25, showClosed, emergencyId); 
    } catch (error) {
        console.error("Errore nel caricare pagina successiva:", error);
    } finally {
         document.getElementById('loading-more-row')?.remove();
    }
}

function getTeamDataFromLi(listItem) {
     const teamId = parseInt(listItem.dataset.teamId, 10);
     const nameSpan = listItem.querySelector('span');
     const teamName = nameSpan ? nameSpan.textContent.split(' (ID:')[0] : `Squadra ${teamId}`;
     return { id: teamId, nome: teamName };
}

function updateLocalReportAssignment(reportId, teamId, isAssigning) {
    if (!currentReportForAssignment || currentReportForAssignment.id !== reportId) {
        console.warn("[updateLocalReportAssignment] currentReportForAssignment non valido o ID non corrispondente. Report:", currentReportForAssignment, "Report ID richiesto:", reportId);
        return;
    }

    if (!Array.isArray(currentReportForAssignment.assigned_teams)) {
        console.log(`[updateLocalReportAssignment] Inizializzo currentReportForAssignment.assigned_teams per report ${reportId} come array vuoto.`);
        currentReportForAssignment.assigned_teams = [];
    }

    if (isAssigning) {
        if (!currentReportForAssignment.assigned_teams.some(t => t.id === teamId)) {
            currentReportForAssignment.assigned_teams.push({ id: teamId });
            console.log(`[updateLocalReportAssignment] Aggiunto team ID ${teamId} a report ${reportId}. assigned_teams ora:`, JSON.parse(JSON.stringify(currentReportForAssignment.assigned_teams)));
        } else {
            console.log(`[updateLocalReportAssignment] Team ID ${teamId} già presente in assigned_teams per report ${reportId}.`);
        }
    } else {
        currentReportForAssignment.assigned_teams = currentReportForAssignment.assigned_teams.filter(t => t.id !== teamId);
        console.log(`[updateLocalReportAssignment] Rimosso team ID ${teamId} da report ${reportId}. assigned_teams ora:`, JSON.parse(JSON.stringify(currentReportForAssignment.assigned_teams)));
    }
}

async function handleOpenEmergencySubmit(event) {
    event.preventDefault();
    if (!emergencyExternalCodeInput) return;

    const externalCode = emergencyExternalCodeInput.value.trim();

    if (!externalCode) {
        notifica("Inserire il codice emergenza esterno.", 'attenzione');
        return;
    }

    const submitButton = openEmergencyForm.querySelector('button[type="submit"]');
    console.log(`Tentativo di apertura emergenza con codice esterno: ${externalCode}`);

    try {
        if (submitButton) { submitButton.disabled = true; submitButton.textContent = "Apertura..."; }

        const blocco = document.getElementById('blocco-squadre-esistenti');
        const azzeraSquadre = !!blocco && !blocco.hidden && document.getElementById('sciogli-squadre-esistenti').checked;

        const interrompi = activeEmergency?.simulazione === true;
        const requestBody = {
            external_code: externalCode,
            azzera_squadre: interrompi ? false : azzeraSquadre,
            interrompi_simulazione: interrompi,
            telegram: valoreSpuntaTelegram(document.getElementById('spunta-telegram-emergenza'))
        };

        const result = await fetchApi('/api/emergencies/open', {
             method: 'POST',
             body: JSON.stringify(requestBody)
        });
        closeEmergencyModal();
        if (result?.squadre_con_materiale?.length) {
            showTemporaryFeedback(`Emergenza aperta. Hanno ancora materiale in carico e restano, senza membri: ${result.squadre_con_materiale.join(', ')}. Sistema il materiale dalla pagina Squadre.`);
        } else if (result?.squadre_sciolte > 0) {
            showTemporaryFeedback(`Emergenza aperta. Sciolte ${result.squadre_sciolte} squadre preesistenti.`);
        } else if (result?.volontari_ereditati > 0) {
            const q = result.squadre_ereditate;
            const v = result.volontari_ereditati;
            showTemporaryFeedback(`Emergenza aperta con ${q} ${q === 1 ? 'squadra già formata' : 'squadre già formate'} (${v} ${v === 1 ? 'volontario' : 'volontari'}).`);
        }

    } catch (error) {
         console.error("Errore durante l'apertura dell'emergenza:", error);
         showTemporaryFeedback(`Errore apertura emergenza: ${error.message}`);
          if (submitButton) { submitButton.disabled = false; submitButton.textContent = "Apri emergenza"; }
    }
}

function openUploadDocModal() {
    if (!uploadDocModal || !uploadDocForm) return;
    uploadDocForm.reset();
    uploadDocModal.style.display = 'flex';
}

function closeUploadDocModal() {
    if (!uploadDocModal) return;
    uploadDocModal.style.display = 'none';
}

async function loadEmergencyDocuments(emergencyId) {
    if (!emergencyDocsListContainer) return;
    
    if (!emergencyId) {
        renderEmergencyDocuments([]);
        return;
    }

    emergencyDocsListContainer.innerHTML = '<p class="placeholder-text">Caricamento documenti...</p>';
    try {
        const documents = await fetchApi(`/api/emergencies/${emergencyId}/documents`);
        renderEmergencyDocuments(documents || []);
    } catch (error) {
        console.error("Errore caricamento documenti emergenza:", error);
        emergencyDocsListContainer.innerHTML = '<p class="placeholder-text error-message">Errore nel caricamento dei documenti.</p>';
    }
}

function renderEmergencyDocuments(documents) {
    if (!emergencyDocsListContainer) return;
    emergencyDocsListContainer.innerHTML = '';

    if (!documents || documents.length === 0) {
        emergencyDocsListContainer.innerHTML = '<p class="placeholder-text">Nessun documento per questa emergenza.</p>';
        return;
    }

    const isAdmin = currentUserRole === 'admin';

    documents.forEach(doc => {
        const docElement = document.createElement('div');
        docElement.className = 'doc-list-item';
        docElement.dataset.docId = doc.id;

        const uploadedAt = new Date(doc.uploaded_at).toLocaleString('it-IT', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
        
        // Il nome del file è testo, mai markup.
        docElement.innerHTML = `
            <a href="${escapeHTML(doc.file_path)}" target="_blank" class="doc-link" title="Apri ${escapeHTML(doc.original_filename)}">
                <i class="far fa-file-lines doc-icon"></i>
                <div class="doc-info">
                    <span class="doc-filename">${escapeHTML(doc.original_filename)}</span>
                    <small class="doc-meta">Caricato da ${escapeHTML(doc.uploader_fullname)} il ${escapeHTML(uploadedAt)}</small>
                </div>
            </a>
            ${isAdmin ? `<button class="delete-doc-btn" title="Elimina documento">&times;</button>` : ''}
        `;

        if (isAdmin) {
            docElement.querySelector('.delete-doc-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                handleDeleteDocClick(doc.id, doc.original_filename);
            });
        }
        emergencyDocsListContainer.appendChild(docElement);
    });
}

async function handleDeleteDocClick(docId, filename) {
    if (!confirm(`Sei sicuro di voler eliminare il documento "${filename}"? L'azione è irreversibile.`)) {
        return;
    }

    try {
        await fetchApi(`/api/documents/${docId}`, { method: 'DELETE' });
        showTemporaryFeedback('Documento eliminato con successo.', 'success');
    } catch (error) {
        console.error(`Errore eliminazione documento ${docId}:`, error);
        showTemporaryFeedback(`Errore: ${error.message}`, 'error');
    }
}

async function handleUploadDocSubmit(event) {
    event.preventDefault();
    if (!docFileInput.files || docFileInput.files.length === 0) {
        notifica('Seleziona un file da caricare.', 'attenzione');
        return;
    }

    const formData = new FormData();
    formData.append('emergencyDocument', docFileInput.files[0]);

    const submitButton = uploadDocForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    submitButton.textContent = 'Caricamento...';

    try {
        await fetchApi('/api/emergencies/documents', {
            method: 'POST',
            body: formData
        });
        closeUploadDocModal();
        showTemporaryFeedback('Documento caricato con successo.', 'success');
    } catch (error) {
        console.error('Errore upload documento:', error);
        showTemporaryFeedback(`Errore upload: ${error.message}`);
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = 'Carica';
    }
}

function setupWebSocketListeners() {
    document.addEventListener('ws:reload_reports', async (event) => {
        console.log(`[${new Date().toISOString()}] ==> WS:reload_reports received:`, event.detail);
        const messageData = event.detail || {};
        const updatedReportId = messageData.updatedReportId;
        const createdReportId = messageData.createdReportId;
        const deletedReportId = messageData.deletedReportId;
        const reportIdToProcess = updatedReportId || createdReportId;
        // La modifica l'ho fatta io: per me non è una novità.
        const mia = messageData.daUtente != null && Number(messageData.daUtente) === parseInt(getCurrentUserId(), 10);

        if (deletedReportId) {
            console.log(`WS: Removing report row and marker for deleted ID: ${deletedReportId}`);
            reportListBody?.querySelector(`.inbox-card[data-report-id="${deletedReportId}"]`)?.remove();
            blinkingReportIds.delete(deletedReportId);
            if (reportMarkerReferences[deletedReportId]) {
                reportMarkersLayer?.removeLayer(reportMarkerReferences[deletedReportId]);
                delete reportMarkerReferences[deletedReportId];
            }
            if (currentlyDisplayedReportId === deletedReportId) closeBottomPanel();
            return;
        }

        if (reportIdToProcess) {
            try {
                console.log(`WS: Fetching updated/created report data for ID: ${reportIdToProcess}`);
                const data = await fetchApi(`/api/reports/${reportIdToProcess}`);
                if (data?.report) {
                    const updatedReport = data.report;
                    console.log(`WS: Dati report ${reportIdToProcess} ricevuti. Nuovo Stato: ${updatedReport.status}`);

                    addReportMarkers([updatedReport]);

                    if (createdReportId) {
                        aggiungiEvento({
                            quando: updatedReport.created_at,
                            tipo: 'segnalazione_aperta',
                            chi: updatedReport.creator_fullname,
                            testo: updatedReport.title,
                            report_id: updatedReport.id,
                            numero: updatedReport.emergency_report_number,
                            priorita: updatedReport.priority
                        });
                    }

                    if (mia && updatedReport.updated_at) saveReadStatusToStorage(updatedReport.id, updatedReport.updated_at);
                    const rowElement = createOrUpdateReportRow(updatedReport, false);
                    const newStatus = updatedReport.status;
                    const terminalStatuses = ['Resolved', 'Closed', 'Cancelled'];
                    const shouldBeVisible = (showOnlyClosedReports && TERMINAL_REPORT_STATUSES.includes(newStatus)) || (!showOnlyClosedReports && ACTIVE_REPORT_STATUSES.includes(newStatus));

                    if (shouldBeVisible) {
                        if (rowElement) {
                             inserisciCardInOrdine(reportListBody, rowElement);
                             if (createdReportId && !mia) triggerReportHighlight(reportIdToProcess);

                             if (createdReportId && updatedReport.creator_user_id !== parseInt(getCurrentUserId(), 10)) {
                                 const urgente = updatedReport.priority === 'High';
                                 mostraAvviso({
                                     titolo: urgente ? 'NUOVA SEGNALAZIONE · PRIORITÀ ALTA' : 'Nuova segnalazione',
                                     testo: `#${updatedReport.emergency_report_number ?? updatedReport.id} ${updatedReport.title || ''}`,
                                     urgente,
                                     reportId: reportIdToProcess
                                 });
                                 aggiornaContatoreNonLetti(reportIdToProcess, +1);
                             }
                        }
                    } else {
                        const existingRow = reportListBody.querySelector(`.inbox-card[data-report-id="${reportIdToProcess}"]`);
                        if (existingRow) {
                             console.log(`WS: Rimuovo riga ${reportIdToProcess} dalla vista corrente (filtro: ${showOnlyClosedReports?'chiusi':'attivi'}, stato: ${newStatus}).`);
                             existingRow.remove();
                             blinkingReportIds.delete(reportIdToProcess);
                        }
                    }

                    if (currentlyDisplayedReportId === reportIdToProcess) {
                        console.log(`WS: Aggiornamento chirurgico UI per report ${currentlyDisplayedReportId}`);
                        
                        const elStatus = document.getElementById('dyn-status');
                        if (elStatus) {
                            elStatus.className = `status-${updatedReport.status?.toLowerCase().replace(/\s+/g, '-')}`;
                            elStatus.textContent = ETICHETTA_STATO[updatedReport.status] || updatedReport.status || 'N/D';
                        }

                        const elPriority = document.getElementById('dyn-priority');
                        if (elPriority) {
                            elPriority.className = `priority-${updatedReport.priority?.toLowerCase()}`;
                            elPriority.textContent = `Priorità ${ETICHETTA_PRIORITA[updatedReport.priority] || updatedReport.priority || 'N/D'}`;
                        }

                        const elTeams = document.getElementById('dyn-teams');
                        squadreSegnalazioneAperta = updatedReport.assigned_teams || [];
                        if (elTeams) elTeams.innerHTML = htmlSquadreAssegnate(updatedReport.assigned_teams);

                        const elUpdated = document.getElementById('dyn-updated');
                        if (elUpdated) {
                            elUpdated.textContent = updatedReport.updated_at ? new Date(updatedReport.updated_at).toLocaleString('it-IT') : 'N/D';
                        }

                        const elHazard = document.getElementById('dyn-hazard');
                        if (elHazard) {
                            elHazard.hidden = !updatedReport.environmental_hazard;
                            document.getElementById('dyn-hazard-testo').textContent = updatedReport.environmental_hazard || '';
                        }
                        const elAddress = document.getElementById('dyn-address');
                        if (elAddress) elAddress.textContent = luogoDi(updatedReport, 'Indirizzo N/D');
                        const elCoords = document.getElementById('dyn-coords');
                        if (elCoords) elCoords.textContent = updatedReport.latitude ? `${parseFloat(updatedReport.latitude).toFixed(5)}, ${parseFloat(updatedReport.longitude).toFixed(5)}` : 'Non presenti';

                        const statusSelect = document.getElementById('detail-status-select');
                        if (statusSelect && updatedReport.status) {
                            statusSelect.value = updatedReport.status;
                            coloraScelta(statusSelect);
                        }
                        const prioritySelect = document.getElementById('detail-priority-select');
                        if (prioritySelect && updatedReport.priority) {
                            prioritySelect.value = updatedReport.priority;
                            coloraScelta(prioritySelect);
                        }
                    }
                } else {
                    console.warn(`WS: Dati non trovati per report ID ${reportIdToProcess}. Rimuovo riga/marker.`);
                    reportListBody?.querySelector(`.inbox-card[data-report-id="${reportIdToProcess}"]`)?.remove();
                    blinkingReportIds.delete(reportIdToProcess);
                    if (reportMarkerReferences[reportIdToProcess]) {
                         reportMarkersLayer?.removeLayer(reportMarkerReferences[reportIdToProcess]);
                         delete reportMarkerReferences[reportIdToProcess];
                    }
                }
            } catch(error) {
                console.error(`WS: Errore nel gestire reload_reports per ID ${reportIdToProcess}:`, error);
            }
        } else {
            console.log(`[${new Date().toISOString()}] !!! WS:reload_reports fallback: Ricarico TABELLA pagina ${currentReportListPage || 1}`);
            loadReports(currentReportListPage || 1, 25, showOnlyClosedReports, activeEmergency?.id);
        }
    });
    
    document.addEventListener('ws:new_report_update', (event) => {
    const message = event.detail; 
    console.log('[WS Event] Ricevuto: new_report_update', message);

    if (!message || !message.reportId || !message.update || !message.update.update_timestamp || !message.update.update_text) {
        console.warn("Messaggio 'new_report_update' incompleto:", message);
        return; 
    }

    const reportId = message.reportId;
    const newUpdateData = message.update;
    const isMyOwnUpdate = newUpdateData.user_id === parseInt(localStorage.getItem('userId'), 10);

    if (!voceDiSistema(newUpdateData)) {
        impostaUltimaNota(reportId, { testo: newUpdateData.update_text, quando: newUpdateData.update_timestamp, autore: newUpdateData.updater_fullname });
    }

    // Forti (nota di una persona, foto, priorità ALTA): lampeggio e avviso. Deboli (modifiche
    // di sistema dei colleghi): solo il numero. La segnalazione aperta non segnala niente.
    const reportRow = reportListBody?.querySelector(`.inbox-card[data-report-id="${reportId}"]`);
    const forte = !voceDiSistema(newUpdateData) || /immagin/i.test(newUpdateData.update_text || '') || !!message.priorityRaisedToHigh;
    if (!isMyOwnUpdate && currentlyDisplayedReportId === reportId) {
        saveReadStatusToStorage(reportId, newUpdateData.update_timestamp);
        if (message.priorityRaisedToHigh) suonaAvvisoUrgente();
    } else if (!isMyOwnUpdate) {
        try {
            aggiornaContatoreNonLetti(reportId, +1);
            if (forte) {
                triggerReportHighlight(reportId);
                const titoloReport = reportRow?.querySelector('.inbox-id-title')?.textContent?.trim() || `Segnalazione #${reportId}`;
                mostraAvviso(message.priorityRaisedToHigh
                    ? { titolo: 'PRIORITÀ ALZATA AD ALTA', testo: titoloReport, urgente: true, reportId }
                    : { titolo: 'Aggiornamento', testo: `${titoloReport} — ${newUpdateData.update_text || ''}`.slice(0, 110), urgente: false, reportId });
            }
        } catch(err) { console.error(`Errore aggiornamento riga ${reportId}:`, err); }
    }

    aggiungiEvento({
        quando: newUpdateData.update_timestamp,
        tipo: voceDiSistema(newUpdateData) ? 'evento_sistema' : 'nota',
        chi: newUpdateData.updater_fullname,
        testo: newUpdateData.update_text,
        report_id: reportId,
        numero: reportRow?.querySelector('.inbox-id-title')?.textContent?.trim().match(/#(\d+)/)?.[1] || reportId
    });

    if (currentlyDisplayedReportId === reportId && bottomPanelUpdatesList) {
    try {

            bottomPanelUpdatesList.querySelector('.placeholder-log')?.remove();

            bottomPanelUpdatesList.appendChild(creaVoceLog(newUpdateData, isMyOwnUpdate, !isMyOwnUpdate));
            bottomPanelUpdatesList.scrollTop = bottomPanelUpdatesList.scrollHeight;

        } catch(err) { console.error("Errore aggiunta log a pannello:", err); }
    }
});
    
    // Una squadra o una funzione cambiata può cambiare i ruoli e quello che questa pagina deve mostrare.
    document.addEventListener('ws:reload_squadre', () => { rileggiPermessi(); aggiornaMiaSquadra(); });
    document.addEventListener('ws:reload_funzioni', () => rileggiPermessi());
    document.addEventListener('orion:permessi', () => mostraVociDelMenu());
    document.addEventListener('ws:reload_squadre', async (event) => {
        const detail = event.detail || {};
        console.log('Evento WS ricevuto: reload_squadre', detail);
        if (reloadSquadreTimeout) {
            clearTimeout(reloadSquadreTimeout);
        }
        
        reloadSquadreTimeout = setTimeout(async () => {
            try {
                await loadAllTeams(); 
                updateTeamStatusPanel(); 
                const elTeams = document.getElementById('dyn-teams');
                if (elTeams) elTeams.innerHTML = htmlSquadreAssegnate(squadreSegnalazioneAperta);

            } catch (error) {
                console.error("Errore durante gestione ws:reload_squadre:", error);
            }
        }, 300); 
    });

    document.addEventListener('ws:emergency_status_change', async (event) => {
        console.log('Evento WS ricevuto: emergency_status_change', event.detail);
        const statusData = event.detail?.status;
        if (statusData) {
            console.log("Aggiorno UI e stato emergenza da WS...");
            updateEmergencyStatusUI(statusData);
            await loadAllMapMarkers(activeEmergency?.id);
            loadReports(1, 25, false, activeEmergency?.id);
            try {
                await loadAllTeams();
                updateTeamStatusPanel();
            } catch (e) {
                console.error('Squadre non rilette al cambio di emergenza:', e);
            }
            if (!statusData.active && bottomPanel.style.display !== 'none') {
                console.log("Emergenza chiusa via WS, chiudo pannello dettagli.");
                closeBottomPanel();
            }
        } else {
            console.warn("Messaggio ws:emergency_status_change non contiene dati status validi.");
        }
    });

    document.addEventListener('ws:percorso_squadra', (event) => aggiornaPercorsoSeServe(event.detail?.squadraId, { subito: true }));

    document.addEventListener('ws:team_location_update', (event) => {
        const teamData = event.detail?.teamData;
        if (!teamData?.squadra_id || teamData.latitude == null || teamData.longitude == null ) return;
        
        const updatedTeamId = teamData.squadra_id;

        updateSingleTeamMarker(teamData);

        const panelSpan = document.getElementById('team-status-content')?.querySelector(`.team-status-item[data-team-id="${updatedTeamId}"]`);
        if (panelSpan) {
            panelSpan.classList.remove('team-marker-stale');
        }

        if (teamMembersModal.style.display === 'flex' && currentlyDisplayedTeamIdInModal === updatedTeamId) {
            const marker = teamMarkerReferences[updatedTeamId];
            let locationString = "Posizione non disponibile.";
            if (marker) {
                const latLng = marker.getLatLng();
                if (latLng) locationString = `Coordinate: ${latLng.lat.toFixed(5)}, ${latLng.lng.toFixed(5)}`;
            }
            const timestamp = teamLastUpdateTimestamps.get(updatedTeamId); 
            let timestampString = "Nessun orario disponibile.";
            if (timestamp) {
                const dateObject = new Date(timestamp);
                if (!isNaN(dateObject.getTime())) timestampString = `Ultimo aggiornamento: ${dateObject.toLocaleString('it-IT', {dateStyle: 'short', timeStyle: 'medium'})}`;
            }
            if(teamMembersModalLocation) teamMembersModalLocation.textContent = locationString;
            if(teamMembersModalTimestamp) teamMembersModalTimestamp.textContent = timestampString;
        }
    });

    try {
        console.log("[Auth Check] Ruoli utente letti da localStorage:", ruoliUtente().join(', '));

        const isAdmin = haRuolo('admin');

        if (manageTeamsBtn) {
            manageTeamsBtn.style.display = haRuolo('esterno') && !isAdmin ? 'none' : 'block';
            console.log("[Auth Check] Link Gestione Squadre VISIBILE (per tutti).");
        } else {
            console.warn("Link Admin Squadre ('admin-link-squadre') non trovato");
        }

        if (adminDashboardBtn) {
            adminDashboardBtn.style.display = isAdmin ? 'block' : 'none';
            console.log(`[Auth Check] Link Gestione Utenti ${isAdmin ? 'VISIBILE' : 'NASCOSTO'}.`);
        } else {
             console.warn("Link Admin Utenti ('admin-link-users') non trovato. Verifica l'ID nell'HTML.");
        }

    } catch (e) {
        console.error("Errore nel gestire visibilità link admin:", e);
    }

    const logoutButton = document.getElementById('logout-button'); 

    if (logoutButton) {
        logoutButton.addEventListener('click', async (event) => {
            event.preventDefault();

            try {
                await fetchApi('/logout', { method: 'POST' });
                
                localStorage.removeItem('userRole');
                localStorage.removeItem('userRuoli');
                localStorage.removeItem('userPermessi');
                localStorage.removeItem('componeSquadre');
                localStorage.removeItem('username');   
                const userId = getCurrentUserId();
                if (userId) { 
                    localStorage.removeItem(`unreadLogTimestamps_${userId}`); 
                }

                window.location.href = '/'; 

            } catch (error) {
                console.error("Errore durante il logout:", error);
                localStorage.clear();
                window.location.href = '/'; 
            }
        });
    }

document.addEventListener('ws:new_emergency_document', (event) => {
    const { document: newDoc } = event.detail;
    console.log('[WS Event] Ricevuto: new_emergency_document', newDoc);
    if (!newDoc || !emergencyDocsListContainer) return;

    const placeholder = emergencyDocsListContainer.querySelector('.placeholder-text');
    if (placeholder) placeholder.remove();

    if (emergencyDocsManagementDiv?.style.display !== 'flex') {
        novitaDocumenti++;
        aggiornaTitoloScheda();
        mostraAvviso({
            titolo: 'Nuovo documento',
            testo: newDoc.original_filename || 'Documento caricato',
            urgente: false
        });
    }

    aggiungiEvento({
        quando: newDoc.uploaded_at,
        tipo: 'documento',
        chi: newDoc.uploader_fullname,
        testo: newDoc.original_filename
    });

    const docElement = document.createElement('div');
    docElement.className = 'doc-list-item new-item-flash';
    docElement.dataset.docId = newDoc.id;
    const uploadedAt = new Date(newDoc.uploaded_at).toLocaleString('it-IT', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    const isAdmin = currentUserRole === 'admin';

    docElement.innerHTML = `
        <a href="${escapeHTML(newDoc.file_path)}" target="_blank" class="doc-link" title="Apri ${escapeHTML(newDoc.original_filename)}">
            <i class="far fa-file-lines doc-icon"></i>
            <div class="doc-info">
                <span class="doc-filename">${escapeHTML(newDoc.original_filename)}</span>
                <small class="doc-meta">Caricato da ${escapeHTML(newDoc.uploader_fullname)} il ${escapeHTML(uploadedAt)}</small>
            </div>
        </a>
        ${isAdmin ? `<button class="delete-doc-btn" title="Elimina documento">&times;</button>` : ''}
    `;

    if (isAdmin) {
        docElement.querySelector('.delete-doc-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            handleDeleteDocClick(newDoc.id, newDoc.original_filename);
        });
    }
    
    emergencyDocsListContainer.prepend(docElement);
});

document.addEventListener('ws:deleted_emergency_document', (event) => {
    const { documentId } = event.detail;
    console.log('[WS Event] Ricevuto: deleted_emergency_document', documentId);
    if (!documentId || !emergencyDocsListContainer) return;

    const docElement = emergencyDocsListContainer.querySelector(`.doc-list-item[data-doc-id="${documentId}"]`);
    if (docElement) {
        docElement.remove();
    }

    if (emergencyDocsListContainer.children.length === 0) {
        emergencyDocsListContainer.innerHTML = '<p class="placeholder-text">Nessun documento per questa emergenza.</p>';
    }
});

    if (toggleDocsPanelBtn) {
        toggleDocsPanelBtn.addEventListener('click', () => {
            if (!emergencyDocsManagementDiv) return;
            const reportListContainer = document.getElementById('report-list-container');

            const isVisible = emergencyDocsManagementDiv.style.display === 'flex';
            
            if (!isVisible) {
                if (document.body.classList.contains('dettaglio-in-colonna') && currentlyDisplayedReportId) closeBottomPanel();
                emergencyDocsManagementDiv.style.display = 'flex';
                if (reportListContainer) reportListContainer.style.display = 'none';

                toggleDocsPanelBtn.classList.add('is-active');
                novitaDocumenti = 0;
                aggiornaTitoloScheda();
            } else {
                emergencyDocsManagementDiv.style.display = 'none';
                if (reportListContainer) reportListContainer.style.display = 'block';

                toggleDocsPanelBtn.classList.remove('is-active');
                aggiornaTitoloScheda();
            }
        });
    }
}

function triggerReportHighlight(reportId) {
    if (!reportListBody || reportId === null || reportId === undefined) return;
    const reportRow = reportListBody.querySelector(`.inbox-card[data-report-id="${reportId}"]`);

    if (reportRow) {
        if (reportRow.classList.contains('selected-row')) return;
        if (reportRow.classList.contains('selected-row')) return;
        blinkingReportIds.add(reportId); 
        reportRow.classList.add('unread-blink');
    } else {
        blinkingReportIds.add(reportId);
    }
}

function populateTeamAssignmentList(ulElement, teamsDataArray, actionType) {
    if (!ulElement) return;
    ulElement.innerHTML = '';

    const isAdd = actionType === 'add';
    const buttonText = isAdd ? 'Assegna' : 'Rimuovi';
    const buttonIcon = isAdd ? '<i class="fas fa-plus"></i>' : '<i class="fas fa-minus"></i>';
    const buttonStyle = isAdd 
        ? 'background: #10b981; color: white; border: none; border-radius: 50px; padding: 6px 14px; font-size: 0.75rem; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; box-shadow: 0 2px 4px rgba(16,185,129,0.2); transition: transform 0.1s;'
        : 'background: #ef4444; color: white; border: none; border-radius: 50px; padding: 6px 14px; font-size: 0.75rem; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; box-shadow: 0 2px 4px rgba(239,68,68,0.2); transition: transform 0.1s;';

    if (!teamsDataArray || teamsDataArray.length === 0) {
        const li = document.createElement('li');
        li.textContent = `Nessuna squadra ${isAdd ? 'disponibile.' : 'assegnata.'}`;
        li.style.cssText = 'text-align: center; color: var(--text-muted); font-style: italic; padding: 15px; font-size: 0.9rem; background: transparent; border: none;';
        ulElement.appendChild(li);
        return;
    }

    teamsDataArray.forEach(teamEntry => {
        const teamFullData = allTeamsList.find(t => t.id === teamEntry.id);
        if (!teamFullData) return;

        const teamNameDisplay = teamFullData.nome || "Nessun nome"; 
        const teamPrefixDisplay = teamFullData.nome_radio || 'N/P'; 
        const initial = teamPrefixDisplay.charAt(0).toUpperCase();

        const li = document.createElement('li');
        li.dataset.teamId = teamFullData.id;
        li.style.cssText = 'display: flex; justify-content: space-between; align-items: center; padding: 10px 12px; background: var(--surface-color); border: 1px solid var(--border-color); border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); transition: border-color 0.2s;';

        li.innerHTML = `
            <div style="display: flex; align-items: center; gap: 12px;">
                <div style="background: var(--bg-color); border: 1px solid var(--border-color); border-radius: 50%; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; font-weight: bold; color: var(--text-color); font-size: 0.9rem; flex-shrink: 0;">
                    ${escapeHTML(initial)}
                </div>
                <div style="display: flex; flex-direction: column;">
                    <strong style="font-size: 0.9rem; color: var(--text-color);">${escapeHTML(teamPrefixDisplay)}</strong>
                    <span style="font-size: 0.75rem; color: var(--text-muted);">${escapeHTML(teamNameDisplay)}</span>
                </div>
            </div>
            <button data-team-id="${teamFullData.id}" style="${buttonStyle}">
                ${buttonIcon} ${buttonText}
            </button>
        `;

        const button = li.querySelector('button');
        if (button) {
            button.addEventListener('mouseover', () => button.style.transform = 'scale(1.05)');
            button.addEventListener('mouseout', () => button.style.transform = 'scale(1)');
            button.addEventListener('click', (e) => {
                e.stopPropagation();
                const reportId = currentReportForAssignment?.id;
                const teamId = parseInt(e.currentTarget.dataset.teamId, 10);
                if (reportId && teamId) {
                    handleAddOrRemoveTeamAssignment(reportId, teamId, actionType, e.currentTarget);
                }
            });
        }
        ulElement.appendChild(li);
    });
}

function showTemporaryFeedback(message, type = 'info', duration = 3000) { 
    const feedbackElement = document.getElementById('global-feedback-message'); 
    if (feedbackElement) { 
        feedbackElement.textContent = message; 
        feedbackElement.className = `feedback-message feedback-${type} show`; 
        setTimeout(() => { 
            feedbackElement.classList.remove('show');
        }, duration); 
    } else { 
        notifica(message, type === 'error' ? 'errore' : type === 'success' ? 'successo' : 'info');
    } 
}

let menuSquadraAperto = null;

function puoGestireSquadre() {
    return !(ruoliUtente().includes('esterno') && !haRuolo('admin'));
}

function chiudiMenuSquadra() {
    menuSquadraAperto?.remove();
    menuSquadraAperto = null;
}

document.addEventListener('click', (e) => {
    if (menuSquadraAperto && !menuSquadraAperto.contains(e.target) && !e.target.closest('.team-status-item')) chiudiMenuSquadra();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') chiudiMenuSquadra(); });

function voceMenuSquadra(testo, azione, classe = '') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `voce-menu-squadra ${classe}`.trim();
    b.textContent = testo;
    b.addEventListener('click', azione);
    return b;
}

async function apriMenuSquadra(squadra, ancora) {
    const giaAperto = menuSquadraAperto?.dataset.teamId === String(squadra.id);
    chiudiMenuSquadra();
    if (giaAperto) return;

    const menu = document.createElement('div');
    menu.className = 'menu-squadra';
    menu.dataset.teamId = squadra.id;
    menu.setAttribute('role', 'menu');

    const destinazione = squadra.active_target_info;
    const titolo = document.createElement('div');
    titolo.className = 'titolo-menu-squadra';
    const nome = document.createElement('strong');
    nome.textContent = squadra.nome_radio || 'Squadra';
    const stato = document.createElement('span');
    stato.textContent = destinazione
        ? `su #${destinazione.target_report_progressive_number ?? destinazione.report_id}${destinazione.target_report_title ? ' · ' + destinazione.target_report_title : ''}`
        : 'libera';
    titolo.append(nome, stato);
    menu.appendChild(titolo);
    if (squadra.caposquadra) {
        const capo = document.createElement('div');
        capo.className = 'caposquadra-menu-squadra';
        capo.appendChild(contattoCaposquadra(squadra.caposquadra));
        menu.appendChild(capo);
    }

    if (squadra.coc) stato.textContent = "sala operativa: chi c'è risulta presente";
    if (!squadra.coc) menu.appendChild(voceMenuSquadra(destinazione ? 'Trova sulla mappa e mostra il percorso' : 'Trova sulla mappa', () => {
        chiudiMenuSquadra();
        trovaSquadra(squadra.id);
    }));

    if (destinazione) {
        menu.appendChild(voceMenuSquadra(`Apri la segnalazione #${destinazione.target_report_progressive_number ?? destinazione.report_id}`, () => {
            chiudiMenuSquadra();
            showReportDetails(destinazione.report_id);
        }));
    }

    const gestisce = puoGestireSquadre() && !!activeEmergency && !squadra.coc;
    if (gestisce && destinazione) {
        menu.appendChild(voceMenuSquadra('Libera la squadra', () => liberaSquadra(squadra), 'pericolo'));
    }

    if (gestisce) {
        const sezione = document.createElement('div');
        sezione.className = 'sezione-menu-squadra';
        sezione.textContent = destinazione ? 'Sposta su' : 'Assegna a';
        menu.appendChild(sezione);
        const elenco = document.createElement('div');
        elenco.className = 'elenco-menu-squadra';
        elenco.innerHTML = '<span class="nota-menu-squadra">Carico le segnalazioni aperte...</span>';
        menu.appendChild(elenco);
        caricaDestinazioni(squadra, elenco);
    }

    menu.appendChild(voceMenuSquadra(puoComporreSquadre() && !squadra.caposquadra && squadra.membri?.length
        ? `Membri (${squadra.membri.length}) e caposquadra` : `Membri (${squadra.membri?.length || 0})`, () => {
        chiudiMenuSquadra();
        openTeamMembersModal(squadra);
    }));
    if (puoComporreSquadre()) {
        menu.appendChild(voceMenuSquadra('Modifica la squadra', () => {
            window.location.href = `/admin/squadre.html?squadra=${squadra.id}&da=centro`;
        }));
    }

    window.voceSala?.decoraMenuSquadra(menu, squadra);
    document.body.appendChild(menu);
    menuSquadraAperto = menu;
    const r = ancora.getBoundingClientRect();
    const larghezza = menu.offsetWidth;
    menu.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - larghezza - 8))}px`;
    menu.style.bottom = `${window.innerHeight - r.top + 8}px`;
}

async function caricaDestinazioni(squadra, elenco) {
    try {
        const dati = await fetchApi(`/api/reports?status_type=active&limit=200&emergency_id=${activeEmergency.id}`);
        const attuale = squadra.active_target_info?.report_id;
        const segnalazioni = (dati.reports || []).filter(r => r.id !== attuale);
        elenco.innerHTML = '';
        if (!segnalazioni.length) {
            elenco.innerHTML = '<span class="nota-menu-squadra">Nessun\'altra segnalazione aperta.</span>';
            return;
        }
        const peso = { High: 0, Medium: 1, Low: 2 };
        segnalazioni.sort((a, b) => (peso[a.priority] ?? 1) - (peso[b.priority] ?? 1) || a.id - b.id);
        segnalazioni.forEach(r => {
            const voce = voceMenuSquadra(`#${r.emergency_report_number ?? r.id} ${r.title || ''}`, () => assegnaSquadra(squadra, r),
                r.priority === 'High' ? 'urgente' : '');
            const assegnate = (r.assigned_teams || []).map(t => t.nome_radio).filter(Boolean);
            if (assegnate.length) voce.title = `Già sul posto: ${assegnate.join(', ')}`;
            elenco.appendChild(voce);
        });
    } catch (e) {
        elenco.innerHTML = '';
        const errore = document.createElement('span');
        errore.className = 'nota-menu-squadra';
        errore.textContent = `Non riesco a leggere le segnalazioni: ${e.message}`;
        elenco.appendChild(errore);
    }
}

async function liberaSquadra(squadra) {
    const destinazione = squadra.active_target_info;
    if (!destinazione) return;
    chiudiMenuSquadra();
    try {
        await fetchApi(`/api/reports/${destinazione.report_id}/teams/${squadra.id}`, { method: 'DELETE' });
        showTemporaryFeedback(`${squadra.nome_radio} è libera.`, 'success');
    } catch (e) {
        showTemporaryFeedback(`Non riesco a liberare ${squadra.nome_radio}: ${e.message}`, 'error', 6000);
    }
}

// Spostare è togliere e rimettere: se la seconda chiamata fallisce, la squadra torna dov'era.
async function assegnaSquadra(squadra, segnalazione) {
    const da = squadra.active_target_info?.report_id;
    chiudiMenuSquadra();
    try {
        if (da) await fetchApi(`/api/reports/${da}/teams/${squadra.id}`, { method: 'DELETE' });
        try {
            await fetchApi(`/api/reports/${segnalazione.id}/teams`, { method: 'POST', body: JSON.stringify({ teamId: squadra.id }) });
        } catch (e) {
            if (da) await fetchApi(`/api/reports/${da}/teams`, { method: 'POST', body: JSON.stringify({ teamId: squadra.id }) }).catch(() => {});
            throw e;
        }
        showTemporaryFeedback(`${squadra.nome_radio} → #${segnalazione.emergency_report_number ?? segnalazione.id}`, 'success');
    } catch (e) {
        showTemporaryFeedback(`${squadra.nome_radio} non assegnata: ${e.message}`, 'error', 6000);
    }
}

function preparaScorciatoieSquadre() {
    const pannello = document.getElementById('team-status-panel');
    if (!pannello || !puoGestireSquadre() || document.getElementById('scorciatoie-squadre')) return;
    const gruppo = document.createElement('div');
    gruppo.id = 'scorciatoie-squadre';
    const nuova = document.createElement('a');
    nuova.href = '/admin/squadre.html?nuova=1&da=centro';
    nuova.className = 'scorciatoia-squadre';
    nuova.title = 'Crea una squadra';
    nuova.innerHTML = '<i class="fas fa-plus"></i> Nuova<span class="solo-computer">squadra</span>';
    const tutte = document.createElement('a');
    tutte.href = '/admin/squadre.html';
    tutte.className = 'scorciatoia-squadre';
    tutte.title = 'Tutte le squadre';
    tutte.innerHTML = '<i class="fas fa-list"></i>';
    if (puoComporreSquadre()) gruppo.append(nuova);
    gruppo.append(tutte);
    pannello.appendChild(gruppo);
}

async function openTeamMembersModal (teamData) { 
    if (!teamMembersModal || !teamMembersModalTitle || !teamMembersModalList || !teamMembersModalLocation || !teamMembersModalTimestamp || !teamData) {
        console.error("Elementi modale membri o dati squadra mancanti."); return;
    }
    const teamId = teamData.id;
    console.log(`Apro modale membri per squadra ${teamData.nome_radio} (ID: ${teamId})`);
    currentlyDisplayedTeamIdInModal = teamId;

    teamMembersModalTitle.textContent = `${teamData.nome_radio || 'N/D'} ${teamData.nome ? '(' + teamData.nome + ')' : ''}`;

    disegnaMembriSquadra(teamData);

    const marker = teamMarkerReferences[teamId];
    let locationString = "Posizione non disponibile.";
    if (marker) {
        const latLng = marker.getLatLng();
        if (latLng) {
            locationString = `Coordinate: ${latLng.lat.toFixed(5)}, ${latLng.lng.toFixed(5)}`;
        }
    }
    teamMembersModalLocation.textContent = locationString;

    let timestampString = "Caricamento orario...";
    teamMembersModalTimestamp.textContent = timestampString; 

    const timestamp = teamLastUpdateTimestamps.get(teamId); 
    console.log(`[openTeamMembersModal] Timestamp letto da teamLastUpdateTimestamps per team ${teamId}:`, timestamp, `(Tipo: ${typeof timestamp})`);

    if (timestamp && typeof timestamp === 'string') {
        try {
            const dateObject = new Date(timestamp);
            if (!isNaN(dateObject.getTime())) {
                 timestampString = `Ultimo aggiornamento: ${dateObject.toLocaleString('it-IT', {dateStyle: 'short', timeStyle: 'medium'})}`;
            } else {
                 console.warn("Timestamp non valido (parsing fallito):", timestamp);
                 timestampString = "Orario aggiornamento non valido.";
            }
        } catch (e) {
            console.error("Errore formattazione timestamp:", timestamp, e);
            timestampString = "Errore formattazione orario.";
        }
    } else {
        timestampString = "Nessun orario di aggiornamento disponibile.";
        console.log("[openTeamMembersModal] Timestamp non disponibile o non valido nella Map.");
    }
    teamMembersModalTimestamp.textContent = timestampString; 

    teamMembersModal.style.display = 'flex';
}

function disegnaMembriSquadra(teamData) {
    teamMembersModalList.innerHTML = '';
    const membri = teamData.membri || [];
    if (!membri.length) {
        teamMembersModalList.innerHTML = '<li>Nessun membro assegnato.</li>';
        return;
    }
    const gestisce = puoComporreSquadre();
    if (gestisce) {
        const nota = document.createElement('li');
        nota.className = 'nota-caposquadra';
        nota.textContent = teamData.caposquadra
            ? 'La stella piena è il caposquadra: la posizione della squadra la manda il suo telefono.'
            : 'Tocca la stella per nominare il caposquadra (facoltativo): la posizione della squadra la manderà il suo telefono.';
        teamMembersModalList.appendChild(nota);
    }
    membri.forEach(member => {
        const li = document.createElement('li');
        li.className = 'membro-squadra' + (member.caposquadra ? ' caposquadra' : '');
        const stella = document.createElement(gestisce ? 'button' : 'span');
        stella.className = 'stella-caposquadra';
        stella.innerHTML = `<i class="${member.caposquadra ? 'fas' : 'far'} fa-star" aria-hidden="true"></i>`;
        const chi = nomePersona(member);
        if (gestisce) {
            stella.type = 'button';
            stella.title = member.caposquadra ? `Togli ${chi} da caposquadra` : `Nomina ${chi} caposquadra`;
            stella.setAttribute('aria-label', stella.title);
            stella.setAttribute('aria-pressed', String(member.caposquadra === true));
            stella.addEventListener('click', () => nominaCaposquadra(teamData, member.caposquadra ? null : member.username, stella));
        } else if (!member.caposquadra) {
            stella.style.visibility = 'hidden';
        }
        const nome = document.createElement('span');
        nome.className = 'nome-membro';
        nome.textContent = `${chi} (${member.username || 'N/D'})`;
        li.append(stella, nome);
        const telefono = member.telefono || (member.caposquadra ? teamData.caposquadra?.telefono : null);
        if (telefono) {
            const tel = document.createElement('a');
            tel.href = `tel:${telefono.replace(/[^0-9+]/g, '')}`;
            tel.textContent = telefono;
            tel.title = `Chiama ${chi}`;
            li.append(' ', tel);
        }
        window.voceSala?.decoraMembro(li, { ...member, nome: chi });
        teamMembersModalList.appendChild(li);
    });
}

async function nominaCaposquadra(teamData, username, pulsante) {
    pulsante.disabled = true;
    try {
        const r = await fetchApi(`/api/squadre/${teamData.id}/caposquadra`, { method: 'PUT', body: JSON.stringify({ username }) });
        showTemporaryFeedback(r.message, 'success');
        await loadAllTeams();
        updateTeamStatusPanel();
        const aggiornata = allTeamsList.find(t => t.id === teamData.id);
        if (aggiornata && currentlyDisplayedTeamIdInModal === teamData.id) disegnaMembriSquadra(aggiornata);
    } catch (e) {
        showTemporaryFeedback(`Caposquadra non cambiato: ${e.message}`, 'error', 6000);
        pulsante.disabled = false;
    }
}

function closeTeamMembersModal () { 
    if (teamMembersModal) {
        teamMembersModal.style.display = 'none';
    }
    currentlyDisplayedTeamIdInModal = null;
    console.log("Modale membri chiuso.");
}

async function handleAddUpdateSubmit(event) {
    if (event) event.preventDefault();
    if (!currentlyDisplayedReportId || !bottomPanelNewUpdateText) return;

    const updateText = bottomPanelNewUpdateText.value.trim();
    if (!updateText) return;

    const reportId = currentlyDisplayedReportId;
    bottomPanelNewUpdateText.disabled = true;

    try {
        const funzioneId = window.Funzioni?.notaPer(reportId) || null;
        const newUpdate = await fetchApi(`/api/reports/${reportId}/updates`, {
            method: 'POST',
            body: JSON.stringify(funzioneId ? { update_text: updateText, funzione_id: funzioneId } : { update_text: updateText }),
            coda: `Nota sulla segnalazione n. ${reportId}: "${updateText.length > 60 ? updateText.slice(0, 60) + '…' : updateText}"`
        });
        restaInCoda(newUpdate, 'La nota');
        bottomPanelNewUpdateText.value = '';
        if (funzioneId) window.Funzioni.smettiNotaPer();
    } catch (error) {
        console.error(`Errore nell'aggiungere l'aggiornamento:`, error);
        showTemporaryFeedback(`Errore: ${error.message}`);
    } finally {
        bottomPanelNewUpdateText.disabled = false;
        bottomPanelNewUpdateText.focus();
    }
}

const TONI_SCELTA = ['tono-rosso', 'tono-ambra', 'tono-verde', 'tono-grigio'];
function coloraScelta(select) {
    select.classList.add('scelta-colorata');
    select.classList.remove(...TONI_SCELTA);
    const tono = select.selectedOptions[0]?.className.split(' ').find(c => TONI_SCELTA.includes(c));
    if (tono) select.classList.add(tono);
}

function createOrUpdateReportRow(report, appendToEnd = false) {
    if (!report || report.id === undefined) return null;
    const container = reportListBody; 
    if (!container) return null;

    let card = container.querySelector(`.inbox-card[data-report-id="${report.id}"]`);
    const isNewCard = !card;

    if (isNewCard) {
        card = document.createElement('div');
        card.className = 'inbox-card';
        card.dataset.reportId = report.id;
        
        card.addEventListener('click', (event) => {
            const clickedCard = event.currentTarget;
            const clickedReportId = parseInt(clickedCard.dataset.reportId, 10);
            
            clickedCard.classList.remove('unread-blink');
            if (blinkingReportIds.has(clickedReportId)) {
                blinkingReportIds.delete(clickedReportId);
            }
            // Solo aprirla azzera i segnalatori.
            clickedCard.dataset.maiAperta = 'no';
            azzeraNonLetti(clickedReportId);

            if (sidePanel) { sidePanel.style.left = '0px'; sidePanel.inert = false; }
            showReportDetails(clickedReportId);
        });
    } else {
        card.innerHTML = '';
    }

    const emergencyReportNumber = report.emergency_report_number;
    const displayValue = (emergencyReportNumber !== null && emergencyReportNumber !== undefined) ? emergencyReportNumber : report.id;

    let tonoStato = 'spento';
    if (['New', 'Open'].includes(report.status)) tonoStato = 'grave';
    else if (['InProgress'].includes(report.status)) tonoStato = 'ok';

    const squadreAssegnate = Array.isArray(report.assigned_teams) && report.assigned_teams.length > 0
                  ? report.assigned_teams.map(t => t.nome_radio || '?').join(', ')
                  : null;

    const prio = PRIORITA_CARD[report.priority] || PRIORITA_CARD.Medium;
    card.classList.remove('prio-alta', 'prio-media', 'prio-bassa');
    card.classList.add(prio.classe);

    const attesa = calcolaAttesa(report);
    const terminale = TERMINAL_REPORT_STATUSES.includes(report.status);
    // Una segnalazione che non richiede squadra non è mai in ritardo.
    const motivoSenzaSquadra = MOTIVI_SENZA_SQUADRA[report.no_team_reason] || null;
    const attesaCritica = !terminale && !squadreAssegnate && !motivoSenzaSquadra && attesa.minuti >= MINUTI_ATTESA_CRITICA;

    const daAssegnare = !squadreAssegnate && !motivoSenzaSquadra && !terminale;

    card.dataset.chiaveOrdine = chiaveOrdinamentoReport(report);
    card.dataset.aperta = report.created_at || '';
    card.dataset.situazione = situazioneSegnalazione(report);
    card.dataset.modificata = report.updated_at || '';
    card.dataset.terminale = terminale ? 'si' : 'no';
    card.dataset.tipo = report.tipo || 'altro';
    card.classList.toggle('della-mia-squadra', dellaMiaSquadra(report));

    const vistaIl = window.reportLastViewedLogTimestamp?.get(String(report.id));
    const modificataIl = report.updated_at ? new Date(report.updated_at) : null;
    card.dataset.maiAperta = (!terminale && modificataIl && (!vistaIl || modificataIl > new Date(vistaIl))) ? 'si' : 'no';

    if (blinkingReportIds.has(report.id)) card.classList.add('unread-blink');
    card.innerHTML = `
        <div class="inbox-header">
            <span class="inbox-id-title" title="${escapeHTML(report.title || '')}">
                <span style="color: var(--info-text);">#${displayValue}</span> ${iconaTipo(report.tipo)} ${escapeHTML(report.title || 'N/A')}
            </span>
            <span class="inbox-time${attesaCritica ? ' attesa-critica' : ''}" title="Aperta ${attesa.testo} fa">${attesa.testo}</span>
        </div>
        <div class="inbox-preview">
            <i class="fas fa-map-marker-alt" style="font-size:0.7rem; opacity:0.7;"></i> ${escapeHTML(luogoDi(report, 'Posizione non indicata'))}
        </div>
        ${htmlUltimaNota(ultimaNotaDi(report))}
        ${window.Funzioni?.etichette(report.incarichi) ? `<div class="inbox-funzioni">${window.Funzioni.etichette(report.incarichi)}</div>` : ''}
        <div class="inbox-footer">
            <span class="prio-tag ${prio.classeTag}">${prio.etichetta}</span>
            ${squadreAssegnate
                ? `<span class="squadra-tag"><i class="fas fa-truck-pickup" style="font-size:0.65rem;"></i> ${escapeHTML(squadreAssegnate)}</span>`
                : (motivoSenzaSquadra
                    ? `<span class="squadra-tag squadra-non-richiesta" title="${escapeHTML(motivoSenzaSquadra.descrizione)}"><i class="fas fa-hand-paper" style="font-size:0.6rem;"></i> ${motivoSenzaSquadra.etichetta}</span>`
                    : (terminale ? '' : `<span class="squadra-tag squadra-mancante${attesaCritica ? ' attesa-critica' : ''}">DA ASSEGNARE</span>`))}
            ${daAssegnare && report.status === 'New' ? '' : `<span class="bollino piccolo ${tonoStato}">
                ${escapeHTML(ETICHETTA_STATO[report.status] || report.status || 'N/D')}
            </span>`}
            ${report.latitude === null ? '<i class="fas fa-exclamation-circle" style="color: var(--danger-text); font-size: 0.8rem;" title="Coordinate Mancanti"></i>' : ''}
        </div>
    `;

    if (!container.contains(card)) {
        const placeholder = container.querySelector('div[style*="Caricamento"]');
        if (placeholder) placeholder.remove();

        const messaggioVuoto = container.querySelector('.no-reports-msg');
        if (messaggioVuoto) messaggioVuoto.remove();

        if (appendToEnd) container.appendChild(card);
        else inserisciCardInOrdine(container, card);
    } else if (!appendToEnd) {
        inserisciCardInOrdine(container, card);
    }

    disegnaSegnalatoreCard(report.id);
    return card;
}

function aggiornaTempiAttesa() {
    if (!reportListBody) return;
    reportListBody.querySelectorAll('.inbox-card').forEach(card => {
        const aperta = card.dataset.aperta;
        const campoTempo = card.querySelector('.inbox-time');
        if (!aperta || !campoTempo) return;
        const attesa = calcolaAttesa({ created_at: aperta });
        campoTempo.textContent = attesa.testo;
        campoTempo.title = `Aperta ${attesa.testo} fa`;
        const badgeSquadra = card.querySelector('.squadra-mancante');
        const critica = !!badgeSquadra && attesa.minuti >= MINUTI_ATTESA_CRITICA;
        campoTempo.classList.toggle('attesa-critica', critica);

        badgeSquadra?.classList.toggle('attesa-critica', critica);
        const meta = card.querySelector('.inbox-ultima-meta');
        if (meta) meta.textContent = testoMetaNota({ autore: meta.dataset.autore, quando: meta.dataset.quando });
    });
}
setInterval(aggiornaTempiAttesa, 60000);

const nonLettiPerSegnalazione = new Map();
const TITOLO_BASE = document.title;

function aggiornaContatoreNonLetti(reportId, delta) {
    const attuale = nonLettiPerSegnalazione.get(reportId) || 0;
    const nuovo = Math.max(0, attuale + delta);
    if (nuovo === 0) nonLettiPerSegnalazione.delete(reportId);
    else nonLettiPerSegnalazione.set(reportId, nuovo);
    disegnaSegnalatoreCard(reportId);
    aggiornaTitoloScheda();
    aggiornaNovitaSegnaposto(reportId);
}

function azzeraNonLetti(reportId) {
    nonLettiPerSegnalazione.delete(reportId);
    disegnaSegnalatoreCard(reportId);
    aggiornaTitoloScheda();
    aggiornaNovitaSegnaposto(reportId);
}

const ultimeNote = new Map();

function ultimaNotaDi(report) {
    const candidate = [report.ultima_nota, ultimeNote.get(report.id)].filter(n => n?.quando && n?.testo);
    const piuRecente = candidate.sort((a, b) => new Date(b.quando) - new Date(a.quando))[0] || null;
    if (piuRecente) ultimeNote.set(report.id, piuRecente);
    return piuRecente;
}

function testoMetaNota(nota) {
    const parti = String(nota.autore || '').trim().split(/\s+/).filter(Boolean);
    const autore = parti.length > 1 ? `${parti[0][0]}. ${parti.slice(1).join(' ')}` : parti.join('');
    return [autore, quandoRelativo(nota.quando)].filter(Boolean).join(' · ');
}

function htmlUltimaNota(nota) {
    if (!nota) return '';
    const testo = String(nota.testo).replace(/\s+/g, ' ').trim();
    return `<div class="inbox-ultima" title="${escapeHTML(testo)}">`
        + '<i class="fas fa-comment-dots" aria-hidden="true"></i>'
        + `<span class="inbox-ultima-testo">${escapeHTML(testo)}</span>`
        + `<span class="inbox-ultima-meta" data-autore="${escapeHTML(nota.autore || '')}" data-quando="${escapeHTML(nota.quando)}">${escapeHTML(testoMetaNota(nota))}</span>`
        + '</div>';
}

function impostaUltimaNota(reportId, nota) {
    const precedente = ultimeNote.get(reportId);
    if (precedente && new Date(precedente.quando) > new Date(nota.quando)) return;
    ultimeNote.set(reportId, nota);
    const card = reportListBody?.querySelector(`.inbox-card[data-report-id="${reportId}"]`);
    if (!card) return;
    const contenitore = document.createElement('div');
    contenitore.innerHTML = htmlUltimaNota(nota);
    const nuova = contenitore.firstElementChild;
    const vecchia = card.querySelector('.inbox-ultima');
    if (vecchia) vecchia.replaceWith(nuova);
    else card.querySelector('.inbox-preview')?.after(nuova);
}

function disegnaSegnalatoreCard(reportId) {
    const card = reportListBody?.querySelector(`.inbox-card[data-report-id="${reportId}"]`);
    if (!card) return;
    const intestazione = card.querySelector('.inbox-header');
    if (!intestazione) return;

    let segnalatore = intestazione.querySelector('.segnalatore-novita');
    const quanti = nonLettiPerSegnalazione.get(reportId) || 0;
    const maiAperta = card.dataset.maiAperta === 'si';

    if (quanti === 0 && !maiAperta) {
        segnalatore?.remove();
        return;
    }
    if (!segnalatore) {
        segnalatore = document.createElement('span');
        segnalatore.className = 'segnalatore-novita';

        intestazione.insertBefore(segnalatore, intestazione.querySelector('.inbox-time'));
    }
    if (quanti > 0) {
        segnalatore.textContent = quanti > 9 ? '9+' : String(quanti);
        segnalatore.classList.remove('solo-pallino');
        segnalatore.title = quanti === 1 ? '1 aggiornamento non letto' : `${quanti} aggiornamenti non letti`;
    } else {
        segnalatore.textContent = '';
        segnalatore.classList.add('solo-pallino');
        segnalatore.title = 'Non ancora aperta da quando è cambiata';
    }
}

let novitaDocumenti = 0;

function aggiornaTitoloScheda() {
    let totale = 0;
    nonLettiPerSegnalazione.forEach(n => { totale += n; });
    totale += novitaDocumenti;
    document.title = totale > 0 ? `(${totale}) ${TITOLO_BASE}` : TITOLO_BASE;
    aggiornaBadgeSezioni();
}

const pannelloEventi = document.getElementById('pannello-eventi');
const listaEventi = document.getElementById('lista-eventi');
const toggleEventiBtn = document.getElementById('toggle-eventi-btn');
const badgeEventi = document.getElementById('badge-eventi');
let eventiNonVisti = 0;

const ETICHETTE_EVENTO = {
    segnalazione_aperta: 'ha aperto',
    nota: 'ha annotato su',
    evento_sistema: '',
    documento: 'ha caricato'
};

function descriviEvento(evento) {
    const riferimento = evento.numero ?? evento.report_id;
    switch (evento.tipo) {
        case 'segnalazione_aperta': return `ha aperto #${riferimento} — ${evento.testo || ''}`;
        case 'nota': return `#${riferimento}: ${evento.testo || ''}`;
        case 'evento_sistema': return `#${riferimento}: ${evento.testo || ''}`;
        case 'documento': return `ha caricato ${evento.testo || 'un documento'}`;
        case 'sala': return evento.testo || '';
        default: return evento.testo || '';
    }
}

function creaRigaEvento(evento, nuovo) {
    const li = document.createElement('li');
    if (nuovo) li.classList.add('evento-nuovo');
    if (evento.priorita === 'High' && evento.tipo === 'segnalazione_aperta') li.classList.add('evento-urgente');
    if (evento.tipo === 'sala') li.classList.add('evento-sala');

    const quando = evento.quando ? new Date(evento.quando) : new Date();
    const meta = document.createElement('span');
    meta.className = 'evento-meta';
    const ora = document.createElement('span');
    ora.className = 'evento-ora';
    ora.textContent = quando.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    const chi = document.createElement('span');
    chi.className = 'evento-chi';
    chi.textContent = evento.chi || 'Sistema';
    meta.append(ora, chi);

    const testo = document.createElement('span');
    testo.className = 'evento-testo';
    testo.textContent = descriviEvento(evento);

    li.append(meta, testo);

    if (evento.report_id) {
        li.classList.add('evento-cliccabile');
        li.addEventListener('click', () => {
            reportListBody?.querySelector(`.inbox-card[data-report-id="${evento.report_id}"]`)?.click();
        });
    }
    return li;
}

function aggiungiEvento(evento) {
    if (!listaEventi) return;
    listaEventi.querySelector('.evento-vuoto')?.remove();
    listaEventi.insertBefore(creaRigaEvento(evento, true), listaEventi.firstChild);
    while (listaEventi.children.length > 80) listaEventi.lastElementChild.remove();

    if (pannelloEventi?.classList.contains('chiuso')) {
        eventiNonVisti++;
        if (badgeEventi) {
            badgeEventi.textContent = eventiNonVisti > 9 ? '9+' : String(eventiNonVisti);
            badgeEventi.style.display = 'inline-flex';
        }
    }
}

const formDiarioSala = document.getElementById('form-diario-sala');
const testoDiarioSala = document.getElementById('testo-diario-sala');

function aggiornaFormDiarioSala() {
    if (formDiarioSala) formDiarioSala.hidden = !activeEmergency || ruoliUtente().includes('esterno');
}

formDiarioSala?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const testo = testoDiarioSala.value.trim();
    if (!testo) return;
    const bottone = formDiarioSala.querySelector('button');
    bottone.disabled = true;
    try {
        restaInCoda(await fetchApi('/api/emergencies/diario-sala', {
            method: 'POST', body: JSON.stringify({ testo }),
            coda: `Diario di sala: "${testo.length > 60 ? testo.slice(0, 60) + '…' : testo}"`
        }), 'La nota del diario');
        testoDiarioSala.value = '';
    } catch (err) {
        showTemporaryFeedback(err.message || 'Nota non salvata.');
    } finally {
        bottone.disabled = false;
    }
});

testoDiarioSala?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) formDiarioSala.requestSubmit();
});

document.addEventListener('ws:nota_sala', (event) => {
    const messaggio = event.detail || {};
    if (!activeEmergency || messaggio.emergency_id !== activeEmergency.id || !messaggio.voce) return;
    aggiungiEvento({ quando: messaggio.voce.creata_il, tipo: 'sala', chi: messaggio.voce.autore_nome, testo: messaggio.voce.testo });
});

document.addEventListener('ws:squadra_in_zona', (event) => {
    const m = event.detail || {};
    if (!activeEmergency || m.emergency_id !== activeEmergency.id) return;
    const zona = m.zona?.nome ? `«${m.zona.nome}»` : 'senza nome';
    // Entrare nella zona dove c'è il proprio intervento è il lavoro previsto: avviso sì, allarme no.
    mostraAvviso({
        titolo: `Squadra ${m.squadra} in zona interdetta`,
        testo: m.intervento ? `Zona ${zona}, dove si trova l'intervento n. ${m.intervento.numero}.` : `È entrata nella zona ${zona}.`,
        urgente: !m.intervento,
        reportId: m.intervento?.id
    });
});

async function caricaEventi() {
    aggiornaFormDiarioSala();
    if (!listaEventi || !activeEmergency) return;
    try {
        const eventi = await fetchApi(`/api/emergencies/${activeEmergency.id}/eventi?limit=60`);
        listaEventi.innerHTML = '';
        if (!eventi || eventi.length === 0) {
            listaEventi.innerHTML = '<li class="evento-vuoto">Nessun evento registrato.</li>';
            return;
        }
        eventi.forEach(e => listaEventi.appendChild(creaRigaEvento(e, false)));
    } catch (error) {
        console.error('Errore caricamento eventi:', error);
        listaEventi.innerHTML = '<li class="evento-vuoto">Impossibile caricare gli eventi.</li>';
    }
}

function impostaPannelloEventi(apri) {
    if (!pannelloEventi) return;
    pannelloEventi.classList.toggle('chiuso', !apri);
    document.body.classList.toggle('eventi-aperti', apri);
    if (apri) {
        eventiNonVisti = 0;
        if (badgeEventi) badgeEventi.style.display = 'none';
    }
}

if (toggleEventiBtn && pannelloEventi) {
    toggleEventiBtn.addEventListener('click', () => impostaPannelloEventi(pannelloEventi.classList.contains('chiuso')));
    document.getElementById('chiudi-eventi-btn')?.addEventListener('click', () => impostaPannelloEventi(false));
    impostaPannelloEventi(!pannelloEventi.classList.contains('chiuso'));
}

// Il suono lo genera il browser (funziona senza internet): solo per l'alta priorità, al più
// ogni mezzo minuto.
let contestoAudio = null;
let ultimoSuono = 0;
const PAUSA_MINIMA_SUONO_MS = 30000;

function preparaAudio() {
    // Il browser suona solo dopo un gesto dell'utente.
    if (contestoAudio) return;
    try {
        const Costruttore = window.AudioContext || window.webkitAudioContext;
        if (!Costruttore) return;
        contestoAudio = new Costruttore();
        if (contestoAudio.state === 'suspended') contestoAudio.resume();
    } catch (e) {
        console.warn('Audio non disponibile su questo browser:', e);
    }
}
document.addEventListener('click', preparaAudio, { once: true });
document.addEventListener('keydown', preparaAudio, { once: true });

function suonaAvvisoUrgente() {
    if (!contestoAudio || Date.now() - ultimoSuono < PAUSA_MINIMA_SUONO_MS) return;
    ultimoSuono = Date.now();
    try {
        // Due note discendenti: si distingue dai suoni di sistema di Windows.
        [[880, 0], [660, 0.18]].forEach(([frequenza, ritardo]) => {
            const oscillatore = contestoAudio.createOscillator();
            const volume = contestoAudio.createGain();
            oscillatore.type = 'sine';
            oscillatore.frequency.value = frequenza;
            const inizio = contestoAudio.currentTime + ritardo;
            volume.gain.setValueAtTime(0.0001, inizio);
            volume.gain.exponentialRampToValueAtTime(0.25, inizio + 0.02);
            volume.gain.exponentialRampToValueAtTime(0.0001, inizio + 0.16);
            oscillatore.connect(volume).connect(contestoAudio.destination);
            oscillatore.start(inizio);
            oscillatore.stop(inizio + 0.18);
        });
    } catch (e) {
        console.warn('Riproduzione avviso sonora non riuscita:', e);
    }
}

// In sala un avviso che sparisce da solo può passare inosservato: resta finché lo si chiude.
function chiudiAvvisiDi(reportId) {
    document.querySelectorAll(`#contenitore-avvisi .avviso-novita[data-report-id="${Number(reportId)}"]`).forEach(a => a.remove());
    aggiornaChiudiTutti();
}

function aggiornaChiudiTutti() {
    const contenitore = document.getElementById('contenitore-avvisi');
    if (!contenitore) return;
    const quanti = contenitore.querySelectorAll('.avviso-novita').length;
    let tutti = contenitore.querySelector('.avvisi-chiudi-tutti');
    if (quanti < 3) { tutti?.remove(); return; }
    if (!tutti) {
        tutti = document.createElement('button');
        tutti.type = 'button';
        tutti.className = 'avvisi-chiudi-tutti';
        tutti.addEventListener('click', () => {
            contenitore.querySelectorAll('.avviso-novita').forEach(a => { a.suChiusura?.(); a.remove(); });
            aggiornaChiudiTutti();
        });
        contenitore.prepend(tutti);
    }
    tutti.textContent = `Chiudi tutti gli avvisi (${quanti})`;
}

function mostraAvviso({ titolo, testo, urgente, reportId, azione, durata, chiudiCon, suChiusura }) {
    const contenitore = document.getElementById('contenitore-avvisi');

    const avviso = document.createElement('div');
    avviso.className = 'avviso-novita' + (urgente ? ' avviso-urgente' : '') + (chiudiCon ? ' avviso-due-righe' : '');
    avviso.suChiusura = suChiusura;
    if (reportId) avviso.dataset.reportId = String(Number(reportId));
    avviso.innerHTML = `
        <div class="avviso-testo">
            <span class="avviso-titolo">${escapeHTML(titolo)}</span>
            <span class="avviso-dettaglio">${escapeHTML(testo)}</span>
        </div>
    `;

    const suPulsante = azione || (reportId && { testo: 'Vai', fai: () => reportListBody?.querySelector(`.inbox-card[data-report-id="${reportId}"]`)?.click() });
    if (suPulsante) {
        const vai = document.createElement('button');
        vai.type = 'button';
        vai.className = 'avviso-vai';
        vai.textContent = suPulsante.testo;
        vai.addEventListener('click', () => {
            suPulsante.fai();
            suChiusura?.();
            avviso.remove();
            aggiornaChiudiTutti();
        });
        avviso.appendChild(vai);
    }

    const chiudi = document.createElement('button');
    chiudi.type = 'button';
    if (chiudiCon) {
        chiudi.className = 'avviso-vai avviso-visto';
        chiudi.textContent = chiudiCon;
    } else {
        chiudi.className = 'avviso-chiudi';
        chiudi.setAttribute('aria-label', 'Chiudi avviso');
        chiudi.innerHTML = '&times;';
    }
    chiudi.addEventListener('click', () => { suChiusura?.(); avviso.remove(); aggiornaChiudiTutti(); });
    avviso.appendChild(chiudi);

    contenitore.appendChild(avviso);
    aggiornaChiudiTutti();
    if (durata) setTimeout(() => { avviso.remove(); aggiornaChiudiTutti(); }, durata);

    if (urgente) suonaAvvisoUrgente();
    notificaComputer({ titolo, testo, urgente, reportId });
    return () => { avviso.remove(); aggiornaChiudiTutti(); };
}

const DURATA_ANNULLA_CHIUSURA_MS = 10000;
function offriAnnullaChiusura(report, statoPrima) {
    const numero = report.emergency_report_number ?? report.id;
    mostraAvviso({
        titolo: 'Segnalazione chiusa',
        testo: `#${numero} ${report.title || ''}`,
        durata: DURATA_ANNULLA_CHIUSURA_MS,
        azione: {
            testo: 'Annulla',
            fai: async () => {
                try {
                    await fetchApi(`/api/reports/${report.id}`, {
                        method: 'PUT',
                        body: JSON.stringify({ status: statoPrima, stato_atteso: 'Closed', annulla_chiusura: true })
                    });
                    showTemporaryFeedback(`#${numero} di nuovo aperta`, 'success');
                } catch (e) {
                    showTemporaryFeedback(`Chiusura non annullata: ${e.message}`, 'error', 8000);
                }
            }
        }
    });
}

// Le notifiche del computer servono il permesso e una connessione sicura (https).
function notificaComputer({ titolo, testo, urgente, reportId }) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    if (!document.hidden && document.hasFocus()) return;
    try {
        const n = new Notification(titolo, {
            body: testo,
            tag: reportId ? `orion-segnalazione-${reportId}` : undefined,
            renotify: !!reportId,
            requireInteraction: !!urgente,
            icon: '/marchio.png'
        });
        n.onclick = () => {
            window.focus();
            if (reportId) reportListBody?.querySelector(`.inbox-card[data-report-id="${reportId}"]`)?.click();
            n.close();
        };
    } catch (e) {
        console.warn('Notifica del computer non riuscita:', e);
    }
}

function preparaAvvisiComputer() {
    const pulsante = document.getElementById('avvisi-computer-btn');
    if (!pulsante || !('Notification' in window) || !window.isSecureContext) return;
    const aggiorna = () => { pulsante.style.display = Notification.permission === 'default' ? '' : 'none'; };
    aggiorna();
    pulsante.addEventListener('click', async (e) => {
        e.preventDefault();
        try { await Notification.requestPermission(); } catch { /* il browser non lo chiede */ }
        aggiorna();
        if (Notification.permission === 'granted') {
            notifica('Avvisi sul computer attivi: arriveranno anche con la finestra in secondo piano.', 'successo');
        } else if (Notification.permission === 'denied') {
            notifica('Avvisi sul computer non permessi: si riattivano dalle impostazioni del sito nel browser (il lucchetto accanto all\'indirizzo).', 'attenzione');
        } else {
            notifica('Il browser chiede il permesso in alto, accanto all\'indirizzo: scegli "Consenti". Se non compare, riprova.', 'info');
        }
    });
}
preparaAvvisiComputer();

// In testata c'è posto solo sul computer: sul telefono il pulsante resta accanto al titolo dell'elenco.
const telefono = window.matchMedia('(max-width: 760px)');
function collocaDocumenti() {
    if (!toggleDocsPanelBtn) return;
    if (telefono.matches) document.getElementById('titolo-colonna')?.after(toggleDocsPanelBtn);
    else document.getElementById('rubrica-btn')?.after(toggleDocsPanelBtn);
}
telefono.addEventListener('change', collocaDocumenti);
document.addEventListener('DOMContentLoaded', collocaDocumenti);

function aggiornaBadgeSezioni() {
    if (!toggleDocsPanelBtn) return;
    const documentiInVista = emergencyDocsManagementDiv?.style.display === 'flex';

    let quanti;
    if (documentiInVista) {
        quanti = 0;
        nonLettiPerSegnalazione.forEach(n => { quanti += n; });
    } else {
        quanti = novitaDocumenti;
    }

    const etichetta = documentiInVista
        ? '<i class="fas fa-arrow-left"></i><span class="etichetta-testata"> Segnalazioni</span>'
        : '<i class="fas fa-folder"></i><span class="etichetta-testata"> Documenti</span>';
    toggleDocsPanelBtn.title = documentiInVista ? 'Torna alle segnalazioni' : 'Documenti dell\'emergenza';
    const titolo = document.getElementById('titolo-colonna');
    if (titolo) titolo.textContent = documentiInVista ? 'Documenti' : 'Segnalazioni';
    aggiornaRiepilogo();
    const badge = quanti > 0
        ? `<span class="badge-sezione">${quanti > 9 ? '9+' : quanti}</span>`
        : '';
    toggleDocsPanelBtn.innerHTML = etichetta + badge;
}

function voceDiSistema(update) {
    // Senza is_system (voci vecchie) si riconosce dal testo.
    if (typeof update.is_system === 'boolean') return update.is_system;
    const testo = update.update_text || '';
    return /modificat|assegnat|disassociate|immagin.*caricat|^Coordinate aggiornate/i.test(testo);
}

function creaVoceLog(update, isMyOwnUpdate, nuova) {
    const li = document.createElement('li');
    li.dataset.logTimestamp = update.update_timestamp;
    const quando = new Date(update.update_timestamp);
    const orario = quando.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    const autore = update.updater_fullname || 'Sconosciuto';
    const testo = update.update_text || '';
    const sigla = update.funzione_sigla ? `<span class="fz-tag">${escapeHTML(update.funzione_sigla)}</span> ` : '';

    if (voceDiSistema(update)) {
        li.className = 'chat-system';
        li.innerHTML = (sigla || '<i class="fas fa-info-circle"></i> ') + escapeHTML(testo) +
            ' <span style="opacity:0.7;">(' + escapeHTML(autore) + ', ' + escapeHTML(orario) + ')</span>';
        li.style.cssText = 'font-size: 0.75rem; text-align: center; margin: 4px 0;';
    } else {
        li.className = 'chat-bubble ' + (isMyOwnUpdate ? 'chat-me' : 'chat-others');
        li.innerHTML = `
            <div style="font-size: 0.85rem; line-height: 1.3;">
                <strong style="font-size: 0.75rem; opacity: 0.8; margin-right: 4px;">[${orario} - ${isMyOwnUpdate ? 'Tu' : escapeHTML(autore)}]</strong>
                ${sigla}${escapeHTML(testo)}
            </div>
        `;
        li.style.cssText = 'padding: 6px 10px; border-radius: 6px; max-width: 95%; margin-bottom: 4px;';
    }

    if (update.voce_id) window.voceSala?.decoraNotaVocale(li, update);
    if (nuova) {
        li.classList.add('new-log-blink');
        li.addEventListener('click', (e) => e.currentTarget.classList.remove('new-log-blink'), { once: true });
    }
    return li;
}

window.orionCentro = {
    feedback: (testo, tipo, durata) => showTemporaryFeedback(testo, tipo, durata),
    apriSegnalazione: (id) => showReportDetails(id),
    markerSquadra: (id) => teamMarkerReferences[id] || null,
    vaiA: (lat, lon) => map?.setView([lat, lon], Math.max(map.getZoom(), 16)),
    scriviNota(testo) {
        if (!bottomPanelNewUpdateText) return;
        bottomPanelNewUpdateText.value = testo;
        bottomPanelNewUpdateText.focus();
        bottomPanelNewUpdateText.setSelectionRange(testo.length, testo.length);
    }
};

function creaSeparatoreNuovi(quante) {
    const li = document.createElement('li');
    li.className = 'separatore-nuovi';
    li.textContent = quante === 1 ? '1 nuovo aggiornamento' : `${quante} nuovi aggiornamenti`;
    return li;
}

const PRIORITA_CARD = {
    High:   { classe: 'prio-alta',  classeTag: 'prio-tag-alta',  etichetta: 'ALTA',  rango: 0 },
    Medium: { classe: 'prio-media', classeTag: 'prio-tag-media', etichetta: 'MEDIA', rango: 1 },
    Low:    { classe: 'prio-bassa', classeTag: 'prio-tag-bassa', etichetta: 'BASSA', rango: 2 }
};

function calcolaAttesa(report) {
    const apertura = report.created_at ? new Date(report.created_at) : null;
    if (!apertura || isNaN(apertura.getTime())) return { minuti: 0, testo: '—' };
    const minuti = Math.max(0, Math.floor((Date.now() - apertura.getTime()) / 60000));
    if (minuti < 60) return { minuti, testo: `${minuti} min` };
    const ore = Math.floor(minuti / 60);
    if (ore < 24) return { minuti, testo: `${ore}h ${String(minuti % 60).padStart(2, '0')}m` };
    return { minuti, testo: `${Math.floor(ore / 24)}g ${ore % 24}h` };
}

function chiaveOrdinamentoReport(report) {
    const rango = (PRIORITA_CARD[report.priority] || PRIORITA_CARD.Medium).rango;
    const apertura = report.created_at ? new Date(report.created_at).getTime() : Date.now();
    return `${rango}-${String(apertura).padStart(16, '0')}`;
}

function inserisciCardInOrdine(container, card) {
    const chiave = card.dataset.chiaveOrdine || '';
    const esistenti = [...container.querySelectorAll('.inbox-card')].filter(c => c !== card);
    const successiva = esistenti.find(c => (c.dataset.chiaveOrdine || '') > chiave);
    if (successiva) container.insertBefore(card, successiva);
    else container.appendChild(card);
}

function appendReportRows(reports) {
    if (!reportListBody || !Array.isArray(reports)) return;

    if (reports.length > 0) {
        const placeholder = reportListBody.querySelector('div[style*="Caricamento"]');
        if (placeholder) placeholder.remove();
        
        const noReportsMsg = reportListBody.querySelector('.no-reports-msg');
        if (noReportsMsg) noReportsMsg.remove();
    } else if (reportListBody.children.length === 0) {
        const interno = !ruoliUtente().includes('esterno');
        const vuota = showOnlyClosedReports && activeEmergency
            ? paginaVuota('Nessuna segnalazione chiusa in questa emergenza.')
            : !activeEmergency
            ? paginaVuota('Nessuna emergenza aperta: le segnalazioni compaiono qui quando se ne apre una.')
            : paginaVuota('Qui arrivano le segnalazioni dell\'emergenza, dalle telefonate e dal campo.',
                interno && createNewReportBtn ? { etichetta: 'Nuova Segnalazione', suClick: () => createNewReportBtn.click() } : null);
        vuota.classList.add('no-reports-msg');
        reportListBody.replaceChildren(vuota);
    }
    reports.forEach(report => createOrUpdateReportRow(report, true));
}

const VOCI_RIEPILOGO = [
    { id: 'tutte', etichetta: 'Aperte', prova: () => true },
    { id: 'da_assegnare', etichetta: 'Da assegnare', prova: (c) => c.dataset.situazione === 'da_assegnare' },
    { id: 'con_squadra', etichetta: 'Con squadra', prova: (c) => c.dataset.situazione === 'con_squadra' },
    { id: 'senza_squadra', etichetta: 'Senza squadra', titolo: 'Squadra non necessaria: monitoraggio, altro ente, nessun intervento', prova: (c) => c.dataset.situazione === 'senza_squadra', soloSePresenti: true },
    { id: 'risolta', etichetta: 'Risolte', prova: (c) => c.dataset.situazione === 'risolta', soloSePresenti: true },
    { id: 'novita', etichetta: 'Con novità', prova: (c) => c.classList.contains('unread-blink') || !!c.querySelector('.segnalatore-novita') }
];
let filtroRiepilogo = 'tutte';

function aggiornaRiepilogo() {
    const box = document.getElementById('riepilogo-segnalazioni');
    if (!box || !reportListBody) return;
    if (showOnlyClosedReports) filtroRiepilogo = 'tutte';
    const schede = [...reportListBody.querySelectorAll('.inbox-card')];
    box.hidden = !activeEmergency || emergencyDocsManagementDiv?.style.display === 'flex';
    toggleClosedBtn?.classList.toggle('attiva', showOnlyClosedReports);
    toggleClosedBtn?.setAttribute('aria-pressed', String(showOnlyClosedReports));
    const voce = VOCI_RIEPILOGO.find(v => v.id === filtroRiepilogo) || VOCI_RIEPILOGO[0];
    schede.forEach(c => { c.hidden = !voce.prova(c) || (filtroTipo !== '' && c.dataset.tipo !== filtroTipo); });

    if (showOnlyClosedReports) {
        const aperte = document.createElement('button');
        aperte.type = 'button';
        aperte.className = 'voce-riepilogo';
        aperte.textContent = 'Aperte';
        aperte.setAttribute('aria-pressed', 'false');
        aperte.addEventListener('click', handleToggleClosedReports);
        box.replaceChildren(aperte, toggleClosedBtn, sceltaFiltroTipo(schede));
        return;
    }
    box.replaceChildren(...VOCI_RIEPILOGO.flatMap(v => {
        const quante = schede.filter(v.prova).length;
        if (v.soloSePresenti && quante === 0 && filtroRiepilogo !== v.id) return [];
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `voce-riepilogo voce-${v.id}${filtroRiepilogo === v.id ? ' attiva' : ''}${v.id === 'novita' && quante > 0 ? ' con-novita' : ''}`;
        b.setAttribute('aria-pressed', String(filtroRiepilogo === v.id));
        if (v.titolo) b.title = v.titolo;
        const pallino = document.createElement('span');
        pallino.className = 'pallino-riepilogo';
        const numero = document.createElement('strong');
        numero.textContent = String(quante);
        b.append(pallino, numero, document.createTextNode(` ${v.etichetta}`));
        b.addEventListener('click', () => {
            filtroRiepilogo = (filtroRiepilogo === v.id || v.id === 'tutte') ? 'tutte' : v.id;
            aggiornaRiepilogo();
        });
        return [b];
    }), toggleClosedBtn, sceltaFiltroTipo(schede));
}

if (reportListBody) {
    let inAttesaRiepilogo = false;
    new MutationObserver(() => {
        if (inAttesaRiepilogo) return;
        inAttesaRiepilogo = true;
        requestAnimationFrame(() => { inAttesaRiepilogo = false; aggiornaRiepilogo(); });
    }).observe(reportListBody, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-situazione'] });
}

// Dopo l'installazione si arriva sulla mappa dell'Italia: il riquadro dice cosa sistemare, fuori dall'emergenza.
async function mostraPrimiPassi() {
    const riquadro = document.getElementById('primi-passi');
    if (!riquadro) return;
    if (!haRuolo('admin') || activeEmergency) { riquadro.hidden = true; return; }
    let dati;
    try { dati = await fetchApi('/api/admin/primi-passi'); } catch { riquadro.hidden = true; return; }
    const daFare = (dati?.passi || []).filter(p => !p.fatto);
    if (dati?.nascosto || !daFare.length) { riquadro.hidden = true; return; }
    const titolo = document.createElement('h3');
    titolo.id = 'primi-passi-titolo';
    titolo.textContent = 'Primi passi';
    const elenco = document.createElement('ol');
    for (const passo of dati.passi) {
        const li = document.createElement('li');
        li.className = passo.fatto ? 'fatto' : '';
        if (passo.fatto) {
            li.textContent = passo.testo;
        } else {
            const a = document.createElement('a');
            a.href = passo.dove;
            a.textContent = passo.testo;
            li.append(a);
        }
        elenco.append(li);
    }
    const nascondi = document.createElement('button');
    nascondi.type = 'button';
    nascondi.className = 'button-style button-secondary button-small';
    nascondi.textContent = 'Nascondi';
    nascondi.addEventListener('click', async () => {
        try {
            await fetchApi('/api/branding/settings', { method: 'PUT', body: JSON.stringify({ primi_passi_nascosti: 'true' }) });
            riquadro.hidden = true;
        } catch (e) {
            notifica(e.message, 'errore');
        }
    });
    const testa = document.createElement('div');
    testa.className = 'primi-passi-testa';
    testa.append(titolo, nascondi);
    const spiega = document.createElement('p');
    spiega.textContent = `Ancora ${daFare.length} ${daFare.length === 1 ? 'cosa' : 'cose'} da sistemare prima di usare ORION per davvero.`;
    riquadro.replaceChildren(testa, spiega, elenco);
    riquadro.hidden = false;
}

// Per chi prende una telefonata l'indirizzo è il punto: si cerca mentre si scrive, come con la lente della mappa.
// Nominatim chiede al massimo una richiesta al secondo: si aspetta una pausa e ogni battuta annulla la ricerca prima.
function preparaIndirizzoCreazione() {
    const campo = document.getElementById('create-location');
    if (!campo || campo.dataset.suggerimenti) return;
    campo.dataset.suggerimenti = '1';
    campo.setAttribute('autocomplete', 'off');
    campo.setAttribute('role', 'combobox');
    campo.setAttribute('aria-autocomplete', 'list');
    campo.setAttribute('aria-expanded', 'false');
    const elenco = document.createElement('ul');
    elenco.id = 'create-location-suggerimenti';
    elenco.className = 'suggerimenti-indirizzo';
    elenco.setAttribute('role', 'listbox');
    elenco.hidden = true;
    campo.setAttribute('aria-controls', elenco.id);
    campo.after(elenco);
    let attesa = null, controllo = null, trovati = [], attivo = -1;
    const chiudi = () => { elenco.hidden = true; campo.setAttribute('aria-expanded', 'false'); attivo = -1; };
    const evidenzia = () => [...elenco.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === attivo)));
    const scegli = (t) => {
        createLatitudeInput.value = t.lat.toFixed(6);
        createLongitudeInput.value = t.lng.toFixed(6);
        mapSelectionFeedback.textContent = `Punto: ${t.nome}`;
        if (map) {
            const punto = L.latLng(t.lat, t.lng);
            if (tempSelectionMarker) tempSelectionMarker.setLatLng(punto);
            else tempSelectionMarker = L.marker(punto, { icon: defaultReportIcon }).addTo(map);
        }
        chiudi();
    };
    campo.addEventListener('input', () => {
        clearTimeout(attesa);
        controllo?.abort();
        const testo = campo.value.trim();
        if (testo.length < 4) return chiudi();
        attesa = setTimeout(async () => {
            controllo = new AbortController();
            try {
                trovati = (await cercaIndirizzi(testo, { centro: map?.getCenter(), limiti: map?.getBounds(), segnale: controllo.signal })).slice(0, 5);
            } catch {
                return chiudi();
            }
            elenco.replaceChildren(...trovati.map((t, i) => {
                const li = document.createElement('li');
                li.id = `create-location-scelta-${i}`;
                li.setAttribute('role', 'option');
                li.textContent = t.nome;
                li.addEventListener('mousedown', (e) => { e.preventDefault(); scegli(t); });
                return li;
            }));
            attivo = -1;
            elenco.hidden = trovati.length === 0;
            campo.setAttribute('aria-expanded', String(!elenco.hidden));
        }, 400);
    });
    campo.addEventListener('keydown', (e) => {
        if (elenco.hidden) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            attivo = (attivo + (e.key === 'ArrowDown' ? 1 : -1) + trovati.length) % trovati.length;
            evidenzia();
        } else if (e.key === 'Enter' && attivo >= 0) {
            e.preventDefault();
            scegli(trovati[attivo]);
        } else if (e.key === 'Escape') {
            e.stopPropagation();
            chiudi();
        }
    });
    campo.addEventListener('blur', () => setTimeout(chiudi, 150));
}
document.addEventListener('DOMContentLoaded', preparaIndirizzoCreazione);

// Il volontario di una squadra operativa trova subito il suo intervento; la Sala operativa lavora sulla sala intera.
let miaSquadra = null;
const dellaMiaSquadra = (report) => !!miaSquadra && (report?.assigned_teams || []).some(t => Number(t.id) === Number(miaSquadra.id));

async function aggiornaMiaSquadra() {
    const riquadro = document.getElementById('mia-squadra');
    if (!riquadro) return;
    let squadra = null;
    try { squadra = (await fetchApi('/api/users/me/team'))?.team || null; } catch { /* 404: nessuna squadra */ }
    const primaId = miaSquadra?.id;
    miaSquadra = squadra && !squadra.coc ? squadra : null;
    const soloVolontario = !haRuolo('admin') && permessiUtente().length === 0 && !ruoliUtente().includes('esterno');
    if (!miaSquadra) {
        riquadro.hidden = !(soloVolontario && activeEmergency && !squadra?.coc);
        riquadro.className = 'mia-squadra senza';
        riquadro.textContent = 'Non sei in una squadra: la sala ti assegna quando serve.';
    } else {
        const titolo = document.createElement('h3');
        titolo.textContent = `La tua squadra: ${miaSquadra.nome_radio}${miaSquadra.nome ? ` · ${miaSquadra.nome}` : ''}`;
        const capo = document.createElement('p');
        const c = miaSquadra.caposquadra;
        capo.textContent = c ? `Caposquadra: ${[c.nome, c.cognome].filter(Boolean).join(' ') || c.username}` : 'Senza caposquadra';
        const parti = [titolo, capo];
        const lavoro = miaSquadra.intervento;
        if (lavoro) {
            const riga = document.createElement('div');
            riga.className = 'mia-squadra-intervento';
            const testo = document.createElement('span');
            testo.textContent = `#${lavoro.numero ?? lavoro.report_id} ${lavoro.titolo || ''}${lavoro.indirizzo ? ` · ${lavoro.indirizzo}` : ''}`;
            const apri = document.createElement('button');
            apri.type = 'button';
            apri.className = 'button-style button-small';
            apri.textContent = 'Apri';
            apri.addEventListener('click', () => showReportDetails(lavoro.report_id));
            riga.append(testo, apri);
            parti.push(riga);
        } else {
            const libero = document.createElement('p');
            libero.textContent = 'Nessun intervento in corso.';
            parti.push(libero);
        }
        riquadro.className = 'mia-squadra';
        riquadro.replaceChildren(...parti);
        riquadro.hidden = false;
    }
    if (primaId !== miaSquadra?.id) {
        reportListBody?.querySelectorAll('.inbox-card').forEach(card => {
            const marker = reportMarkerReferences[card.dataset.reportId];
            card.classList.toggle('della-mia-squadra', dellaMiaSquadra(marker?.datiReport));
        });
        for (const marker of Object.values(reportMarkerReferences)) {
            if (marker?.datiReport) marker.setIcon(createReportDivIcon(marker.datiReport));
        }
    }
}

// Sotto i 1400 pixel, con la voce aperta, il dettaglio sopra la mappa ne lasciava una striscia: lì si apre
// nella colonna dell'elenco, al suo posto. Sul telefono resta com'era.
const colonnaStretta = window.matchMedia('(min-width: 761px) and (max-width: 1400px)');
function collocaDettaglio() {
    const colonna = document.getElementById('reports-inbox-sidebar');
    if (!sidePanel || !colonna) return;
    if (!sidePanel._casa) sidePanel._casa = { genitore: sidePanel.parentNode, dopo: sidePanel.nextSibling };
    const inColonna = colonnaStretta.matches;
    if (inColonna && sidePanel.parentNode !== colonna) colonna.appendChild(sidePanel);
    else if (!inColonna && sidePanel.parentNode === colonna) sidePanel._casa.genitore.insertBefore(sidePanel, sidePanel._casa.dopo);
    document.body.classList.toggle('dettaglio-in-colonna', inColonna);
}

// Quando le squadre non ci stanno la barra scorre; le frecce compaiono solo se c'è altro da vedere.
function aggiornaFrecceSquadre() {
    const barra = teamStatusContentDiv;
    if (!barra) return;
    const sinistra = document.getElementById('squadre-sinistra');
    const destra = document.getElementById('squadre-destra');
    if (sinistra) sinistra.hidden = barra.scrollLeft <= 2;
    if (destra) destra.hidden = barra.scrollLeft + barra.clientWidth >= barra.scrollWidth - 2;
}
function preparaFrecceSquadre() {
    const barra = teamStatusContentDiv;
    if (!barra || document.getElementById('squadre-sinistra')) return;
    const freccia = (id, icona, verso, etichetta) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.id = id;
        b.className = 'freccia-squadre';
        b.setAttribute('aria-label', etichetta);
        b.innerHTML = `<i class="fas ${icona}" aria-hidden="true"></i>`;
        b.hidden = true;
        b.addEventListener('click', () => barra.scrollBy({ left: verso * barra.clientWidth * 0.7, behavior: 'smooth' }));
        return b;
    };
    barra.before(freccia('squadre-sinistra', 'fa-chevron-left', -1, 'Squadre precedenti'));
    barra.after(freccia('squadre-destra', 'fa-chevron-right', 1, 'Altre squadre'));
    barra.addEventListener('scroll', aggiornaFrecceSquadre, { passive: true });
    new ResizeObserver(aggiornaFrecceSquadre).observe(barra);
}
document.addEventListener('DOMContentLoaded', preparaFrecceSquadre);

// Lo stesso menu delle altre pagine (menu-laterale.js), qui come pannello che scorre da sinistra.
function preparaMenuScorrevole() {
    const pulsante = document.getElementById('top-menu-btn');
    const pannello = document.getElementById('menu-scorrevole');
    const velo = document.getElementById('velo-menu');
    if (!pulsante || !pannello || !velo) return;
    const apri = (si) => {
        pannello.hidden = !si;
        velo.hidden = !si;
        pulsante.setAttribute('aria-expanded', String(si));
        if (si) pannello.querySelector('a, button')?.focus();
        else pulsante.focus();
    };
    pulsante.addEventListener('click', () => apri(pannello.hidden));
    velo.addEventListener('click', () => apri(false));
    document.getElementById('chiudi-menu-btn')?.addEventListener('click', () => apri(false));
    pannello.addEventListener('click', (e) => { if (e.target.closest('a')) setTimeout(() => apri(false), 0); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pannello.hidden) apri(false); });
}

// Le etichette dei tipi arrivano dal server (/api/segnalazioni/tipi); qui solo le icone.
const ICONE_TIPO = { allagamento: 'fa-house-flood-water', albero: 'fa-tree', frana: 'fa-hill-rockslide', persona: 'fa-user-injured',
    viabilita: 'fa-road-barrier', struttura: 'fa-building-circle-exclamation', altro: 'fa-circle-question' };
let tipiSegnalazione = { altro: 'Altro' };
let filtroTipo = '';
fetch('/api/segnalazioni/tipi', { credentials: 'same-origin' }).then(r => (r.ok ? r.json() : null)).then(t => {
    if (t) tipiSegnalazione = t;
    disegnaSceltaTipo(document.querySelector('#create-tipo [aria-checked="true"]')?.dataset.tipo || 'altro');
}).catch(() => {});

function iconaTipo(tipo) {
    const codice = Object.hasOwn(ICONE_TIPO, tipo) ? tipo : 'altro';
    if (codice === 'altro') return '';
    return `<i class="fas ${ICONE_TIPO[codice]} icona-tipo" title="${escapeHTML(tipiSegnalazione[codice] || codice)}" aria-label="${escapeHTML(tipiSegnalazione[codice] || codice)}"></i>`;
}

// Pulsanti e non una tendina: mentre si parla al telefono un tocco basta.
function disegnaSceltaTipo(scelto) {
    const box = document.getElementById('create-tipo');
    if (!box) return;
    box.replaceChildren(...Object.entries(tipiSegnalazione).map(([codice, nome]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'tipo-scelta';
        b.dataset.tipo = codice;
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(codice === scelto));
        b.innerHTML = `<i class="fas ${ICONE_TIPO[codice] || ICONE_TIPO.altro}" aria-hidden="true"></i><span></span>`;
        b.querySelector('span').textContent = nome;
        b.addEventListener('click', () => box.querySelectorAll('.tipo-scelta').forEach(x => x.setAttribute('aria-checked', String(x === b))));
        return b;
    }));
}

function riempiTipi(select, scelto) {
    if (!select) return;
    select.replaceChildren(...Object.entries(tipiSegnalazione).map(([codice, nome]) => new Option(nome, codice, false, codice === scelto)));
}

function sceltaFiltroTipo(schede) {
    const presenti = new Set(schede.map(c => c.dataset.tipo || 'altro'));
    const select = document.createElement('select');
    select.className = 'filtro-tipo';
    select.setAttribute('aria-label', 'Filtra per tipo');
    select.append(new Option('Tutti i tipi', ''));
    for (const [codice, nome] of Object.entries(tipiSegnalazione)) {
        if (presenti.has(codice) || codice === filtroTipo) select.append(new Option(`${nome} (${schede.filter(c => (c.dataset.tipo || 'altro') === codice).length})`, codice));
    }
    select.value = filtroTipo;
    select.addEventListener('change', () => { filtroTipo = select.value; aggiornaRiepilogo(); });
    return select;
}

function mostraVicine(vicine, punto) {
    const box = document.getElementById('vicine-avviso');
    const titolo = document.createElement('p');
    titolo.className = 'vicine-titolo';
    titolo.textContent = vicine.length === 1 ? "C'è già una segnalazione aperta qui vicino:" : `Ci sono già ${vicine.length} segnalazioni aperte qui vicino:`;
    const elenco = document.createElement('ul');
    for (const v of vicine) {
        const li = document.createElement('li');
        const minuti = Math.max(0, Math.round((Date.now() - new Date(v.created_at)) / 60000));
        const testo = document.createElement('span');
        testo.textContent = `#${v.numero ?? v.id} ${v.title} · a ${v.metri} m · ${minuti < 60 ? `da ${minuti} min` : `da ${Math.round(minuti / 60)} h`}`;
        const apri = document.createElement('button');
        apri.type = 'button';
        apri.className = 'button-style button-small';
        apri.textContent = 'Apri quella';
        apri.addEventListener('click', async () => {
            const scritto = [document.getElementById('create-title').value.trim(), document.getElementById('create-description').value.trim()].filter(Boolean).join(': ');
            closeCreateModal();
            await showReportDetails(v.id);
            const nota = document.getElementById('bottom-new-update-text');
            if (nota && scritto) { nota.value = scritto; nota.focus(); }
        });
        li.append(testo, apri);
        elenco.append(li);
    }
    const comunque = document.createElement('button');
    comunque.type = 'button';
    comunque.className = 'button-style button-secondary';
    comunque.textContent = 'Crea comunque';
    comunque.addEventListener('click', () => {
        box.dataset.confermata = punto;
        createReportForm.requestSubmit();
    });
    box.replaceChildren(titolo, elenco, comunque);
    box.hidden = false;
    box.scrollIntoView({ block: 'nearest' });
}
