document.addEventListener('DOMContentLoaded', async () => {
    const urlParams = new URLSearchParams(window.location.search);
    const token = urlParams.get('token');

    const loading = document.getElementById('loading');
    const errorMsg = document.getElementById('error-msg');
    const unavailableMsg = document.getElementById('unavailable-msg');
    const badgeContent = document.getElementById('badge-content');
    const watermark = document.getElementById('watermark');

    if (!token) {
        loading.style.display = 'none';
        errorMsg.style.display = 'block';
        return;
    }

    try {
        const response = await fetch(`/api/public/volunteer/${token}`);
        if (!response.ok) throw new Error('Badge non valido');

        const data = await response.json();

        console.log("Dati ricevuti dal server ORION:", data);

        // Il tesserino non è consultabile: nessun dato personale. Se l'associazione ha indicato una sua pagina
        // si va lì, altrimenti si spiega cos'è ORION. Solo https: il server lo controlla, qui lo si ricontrolla.
        if (data.available === false) {
            loading.style.display = 'none';
            if (typeof data.rimando === 'string' && data.rimando.startsWith('https://')) {
                document.getElementById('rimando-msg').style.display = 'block';
                window.location.replace(data.rimando);
                return;
            }
            if (data.associazione) document.getElementById('u-associazione').textContent = data.associazione;
            if (data.motivo === 'spenti') {
                document.getElementById('u-motivo').textContent = 'La verifica dei tesserini con il QR è spenta da questa associazione.';
                unavailableMsg.querySelector('.nota-accesso').hidden = true;
            }
            unavailableMsg.style.display = 'block';
            return;
        }

        document.getElementById('b-name').textContent = `${data.nome} ${data.cognome}`;
        if (data.photo_url) {
            document.getElementById('b-photo').src = data.photo_url;
        }

        if (data.app_name && data.app_name.trim() !== '') {
            document.getElementById('b-app-name').textContent = data.app_name.toUpperCase();
        }

        const statusBox = document.getElementById('b-status');
        if (data.operativita_globale) {
            statusBox.className = 'status-box status-ok';
            statusBox.innerHTML = '<i class="fas fa-check-circle"></i> IDONEO OPERATIVO';
        } else {
            statusBox.className = 'status-box status-ko';
            let motivo = 'NON OPERATIVO';
            if (!data.idoneita_medica && !data.corso_base) motivo += ' (Requisiti Mancanti)';
            else if (!data.idoneita_medica) motivo += ' (Rinnovo Visita)';
            else if (!data.corso_base) motivo += ' (Corso Base Scaduto)';
            statusBox.innerHTML = `<i class="fas fa-exclamation-triangle"></i> ${motivo}`;
        }

        const coursesUl = document.getElementById('b-courses');
        if (data.corsi_attivi && data.corsi_attivi.length > 0) {
            // Pagina pubblica senza apiHelper: i testi dei corsi entrano con textContent.
            const nodo = (tag, testo, stile) => {
                const n = document.createElement(tag);
                if (testo != null) n.textContent = testo;
                if (stile) n.style.cssText = stile;
                return n;
            };
            coursesUl.replaceChildren(...data.corsi_attivi.map(c => {
                let textScadenza = 'Nessuna Scadenza';
                if (c.expiry_date) {
                    const d = new Date(c.expiry_date);
                    textScadenza = d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
                }

                const li = nodo('li');
                li.className = 'course-item';
                const icona = nodo('i');
                icona.className = 'fas fa-check';
                const testi = nodo('div');
                testi.append(nodo('strong', c.name));
                if (c.course_code) {
                    testi.append(nodo('span', `Cod: ${c.course_code}`, 'font-size:0.75rem; color:#64748b; display:inline-block; margin-right: 10px;'));
                }
                testi.append(nodo('span', `Scadenza: ${textScadenza}`, 'font-size:0.75rem; color:var(--text-muted); display:inline-block;'));
                li.append(icona, ' ', testi);
                return li;
            }));
        } else {
            coursesUl.innerHTML = '<li class="course-item" style="color: var(--danger-text);"><i class="fas fa-times"></i> Nessuna specializzazione in validità.</li>';
        }

        document.getElementById('verify-time').textContent = new Date().toLocaleString('it-IT');

        loading.style.display = 'none';
        badgeContent.style.display = 'block';
        watermark.style.display = 'block';

    } catch (error) {
        console.error("Errore verifica tesserino:", error);
        loading.style.display = 'none';
        errorMsg.style.display = 'block';
    }
});
