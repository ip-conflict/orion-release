// Il ripristino è l'unica cosa che cancella i dati di tutti di proposito: password e una parola
// scritta per esteso. Una conferma che si clicca per abitudine non è una conferma.

document.addEventListener('DOMContentLoaded', () => {
    const $ = (id) => document.getElementById(id);

    let backupDisponibili = [];
    let sceltoPerRipristino = null;
    let dataCopiaFile = null;
    let sondaOperazione = null;

    function dimensioneLeggibile(byte) {
        if (byte >= 1024 * 1024 * 1024) return `${(byte / 1024 / 1024 / 1024).toFixed(1)} GB`;
        if (byte >= 1024 * 1024) return `${(byte / 1024 / 1024).toFixed(1)} MB`;
        return `${Math.max(1, Math.round(byte / 1024))} KB`;
    }

    function quandoLeggibile(iso) {
        const data = new Date(iso);
        return data.toLocaleString('it-IT', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });
    }

    function daQuanto(iso) {
        const ore = (Date.now() - new Date(iso).getTime()) / 3600000;
        if (ore < 1) return 'meno di un\'ora fa';
        if (ore < 24) return `${Math.round(ore)} ore fa`;
        const giorni = Math.round(ore / 24);
        return giorni === 1 ? 'ieri' : `${giorni} giorni fa`;
    }

    async function caricaTutto() {
        try {
            const dati = await fetchApi('/api/sistema/backup');
            backupDisponibili = dati.backup || [];
            dataCopiaFile = dati.copia_file;
            disegnaStato(dati);
            disegnaElenco();
        } catch (e) {
            $('elenco-backup').innerHTML = '';
            const riga = document.createElement('tr');
            const cella = document.createElement('td');
            cella.colSpan = 4;
            cella.style.textAlign = 'center';
            cella.style.padding = '20px';
            cella.textContent = e.message;
            riga.appendChild(cella);
            $('elenco-backup').appendChild(riga);
        }
    }

    function voceStato(etichetta, valore, gravita) {
        const riquadro = document.createElement('div');
        riquadro.className = 'voce-stato';
        const e = document.createElement('span');
        e.className = 'etichetta';
        e.textContent = etichetta;
        const v = document.createElement('span');
        v.className = `valore${gravita ? ' ' + gravita : ''}`;
        v.textContent = valore;
        riquadro.append(e, v);
        return riquadro;
    }

    function disegnaStato(dati) {
        const contenitore = $('stato-sistema');
        contenitore.innerHTML = '';

        const ultimo = backupDisponibili[0];
        if (!ultimo) {
            contenitore.appendChild(voceStato('Ultimo backup', 'nessuno', 'allarme'));
        } else {
            const ore = (Date.now() - new Date(ultimo.quando).getTime()) / 3600000;
            contenitore.appendChild(voceStato(
                'Ultimo backup',
                `${quandoLeggibile(ultimo.quando)} (${daQuanto(ultimo.quando)})`,
                ore > 48 ? 'allarme' : ore > 26 ? 'attenzione' : null
            ));
        }

        contenitore.appendChild(voceStato('Backup disponibili', String(backupDisponibili.length)));
        contenitore.appendChild(voceStato(
            'Spazio occupato',
            dimensioneLeggibile(backupDisponibili.reduce((somma, b) => somma + b.dimensione, 0))
        ));
        contenitore.appendChild(voceStato(
            'Copia dei file caricati',
            dati.copia_file ? `${quandoLeggibile(dati.copia_file)} (${daQuanto(dati.copia_file)})` : 'nessuna'
        ));
        const disco = dati.copia_esterna;
        if (disco?.configurato) {
            const giorni = disco.ultima ? (Date.now() - new Date(disco.ultima).getTime()) / 86400000 : Infinity;
            contenitore.appendChild(voceStato(
                'Copia su disco esterno',
                disco.ultima ? `${quandoLeggibile(disco.ultima)} (${daQuanto(disco.ultima)})` : 'mai',
                giorni > 14 ? 'allarme' : giorni > 7 ? 'attenzione' : null
            ));
        }
    }

    function disegnaElenco() {
        const corpo = $('elenco-backup');
        corpo.innerHTML = '';

        if (!backupDisponibili.length) {
            const riga = document.createElement('tr');
            const cella = document.createElement('td');
            cella.colSpan = 4;
            cella.style.textAlign = 'center';
            cella.style.padding = '20px';
            cella.style.color = 'var(--text-muted)';
            cella.textContent = 'Nessun backup disponibile.';
            riga.appendChild(cella);
            corpo.appendChild(riga);
            return;
        }

        backupDisponibili.forEach(backup => {
            const riga = document.createElement('tr');

            const quando = document.createElement('td');
            quando.textContent = quandoLeggibile(backup.quando);
            if (backup.motivo) {
                const motivo = document.createElement('small');
                motivo.style.display = 'block';
                motivo.style.color = 'var(--text-muted)';
                motivo.textContent = backup.motivo;
                quando.appendChild(motivo);
            }

            const origine = document.createElement('td');
            origine.textContent = backup.origine;

            const dimensione = document.createElement('td');
            dimensione.textContent = dimensioneLeggibile(backup.dimensione);

            const azioni = document.createElement('td');
            azioni.style.textAlign = 'right';
            const gruppo = document.createElement('div');
            gruppo.className = 'gruppo-azioni a-destra';

            const scarica = document.createElement('a');
            scarica.className = 'button-style button-small button-secondary';
            scarica.href = `/api/sistema/backup/${backup.cartella}/${encodeURIComponent(backup.nome)}`;
            scarica.textContent = 'Scarica';
            gruppo.appendChild(scarica);

            const verifica = document.createElement('button');
            verifica.type = 'button';
            verifica.className = 'button-style button-small button-secondary';
            verifica.textContent = 'Verifica';
            verifica.addEventListener('click', () => verificaBackup(backup, verifica));
            gruppo.appendChild(verifica);

            const ripristina = document.createElement('button');
            ripristina.type = 'button';
            ripristina.className = 'button-style button-small btn-pericolo';
            ripristina.textContent = 'Ripristina';
            ripristina.addEventListener('click', () => apriRipristino(backup));
            gruppo.appendChild(ripristina);

            if (backup.cancellabile) {
                const elimina = document.createElement('button');
                elimina.type = 'button';
                elimina.className = 'button-style button-small btn-discreto';
                elimina.textContent = 'Elimina';
                elimina.addEventListener('click', () => eliminaBackup(backup));
                gruppo.appendChild(elimina);
            }

            azioni.appendChild(gruppo);
            riga.append(quando, origine, dimensione, azioni);
            corpo.appendChild(riga);
        });
    }

    $('btn-backup-adesso').addEventListener('click', async (evento) => {
        const pulsante = evento.currentTarget;
        pulsante.disabled = true;
        pulsante.textContent = 'Backup in corso...';
        try {
            const esito = await fetchApi('/api/sistema/backup', { method: 'POST' });
            $('stato-caricamento').textContent = esito.message;
            await caricaTutto();
        } catch (e) {
            $('stato-caricamento').textContent = e.message;
        } finally {
            pulsante.disabled = false;
            pulsante.textContent = 'Fai un backup adesso';
        }
    });

    $('btn-carica').addEventListener('click', () => $('file-archivio').click());

    $('file-archivio').addEventListener('change', async (evento) => {
        const file = evento.target.files[0];
        if (!file) return;
        $('stato-caricamento').textContent = `Caricamento di ${file.name}...`;
        const modulo = new FormData();
        modulo.append('archivio', file);
        try {
            const esito = await fetchApi('/api/sistema/backup/carica', { method: 'POST', body: modulo });
            $('stato-caricamento').textContent = esito.message;
            await caricaTutto();
        } catch (e) {
            $('stato-caricamento').textContent = e.message;
        } finally {
            evento.target.value = '';
        }
    });

    async function verificaBackup(backup, pulsante) {
        pulsante.disabled = true;
        pulsante.textContent = 'Verifica...';
        try {
            const esito = await fetchApi(`/api/sistema/backup/${backup.cartella}/${encodeURIComponent(backup.nome)}/verifica`, { method: 'POST' });
            $('stato-caricamento').textContent = esito.valido
                ? `Il backup del ${quandoLeggibile(backup.quando)} è leggibile e contiene un database di ORION.`
                : `Il backup del ${quandoLeggibile(backup.quando)} NON è utilizzabile: ${esito.motivo}.`;
            pulsante.textContent = esito.valido ? 'Integro' : 'Danneggiato';
        } catch (e) {
            $('stato-caricamento').textContent = e.message;
            pulsante.textContent = 'Verifica';
        } finally {
            pulsante.disabled = false;
        }
    }

    async function eliminaBackup(backup) {
        if (!confirm(`Eliminare il backup del ${quandoLeggibile(backup.quando)}?`)) return;
        try {
            await fetchApi(`/api/sistema/backup/${backup.cartella}/${encodeURIComponent(backup.nome)}`, { method: 'DELETE' });
            await caricaTutto();
        } catch (e) {
            $('stato-caricamento').textContent = e.message;
        }
    }

    function apriRipristino(backup) {
        sceltoPerRipristino = backup;
        $('backup-scelto').textContent =
            `Backup del ${quandoLeggibile(backup.quando)} — ${backup.origine}, ${dimensioneLeggibile(backup.dimensione)}`;
        $('data-copia-file').textContent = dataCopiaFile
            ? `La copia disponibile è quella del ${quandoLeggibile(dataCopiaFile)}: è l'ultima fatta, non necessariamente quella del giorno di questo backup.`
            : 'Non risulta nessuna copia dei file: i documenti resteranno quelli attuali.';
        $('ripristina-file').checked = false;
        $('ripristina-file').disabled = !dataCopiaFile;
        $('password-conferma').value = '';
        $('parola-conferma').value = '';
        $('errore-ripristino').hidden = true;
        $('modale-ripristino').hidden = false;
    }

    function chiudiRipristino() {
        $('modale-ripristino').hidden = true;
        sceltoPerRipristino = null;
    }

    $('chiudi-modale-ripristino').addEventListener('click', chiudiRipristino);
    $('annulla-ripristino').addEventListener('click', chiudiRipristino);

    $('conferma-ripristino').addEventListener('click', async (evento) => {
        if (!sceltoPerRipristino) return;
        const pulsante = evento.currentTarget;
        pulsante.disabled = true;
        $('errore-ripristino').hidden = true;
        try {
            await fetchApi('/api/sistema/ripristino', {
                method: 'POST',
                body: JSON.stringify({
                    cartella: sceltoPerRipristino.cartella,
                    nome: sceltoPerRipristino.nome,
                    password: $('password-conferma').value,
                    conferma: $('parola-conferma').value.trim().toUpperCase(),
                    ripristina_file: $('ripristina-file').checked
                })
            });
            chiudiRipristino();
            seguiOperazione();
        } catch (e) {
            $('errore-ripristino').textContent = e.message;
            $('errore-ripristino').hidden = false;
        } finally {
            pulsante.disabled = false;
        }
    });

    let versione = null;

    async function caricaVersione() {
        try {
            versione = await fetchApi('/api/sistema/versione');
            disegnaVersione();
        } catch (e) {
            $('stato-versione').textContent = e.message;
        }
    }

    function disegnaVersione() {
        const contenitore = $('stato-versione');
        contenitore.innerHTML = '';
        contenitore.appendChild(voceStato('Versione installata', versione.versione_installata));

        const controllo = versione.ultimo_controllo || {};
        if (controllo.errore) {
            contenitore.appendChild(voceStato('Ultimo controllo', controllo.errore, 'attenzione'));
        } else if (controllo.versione) {
            contenitore.appendChild(voceStato(
                'Ultima versione pubblicata',
                `${controllo.versione}${controllo.controllato_il ? ` (visto ${daQuanto(controllo.controllato_il)})` : ''}`,
                versione.disponibile ? 'attenzione' : null
            ));
        } else {
            contenitore.appendChild(voceStato('Ultimo controllo', 'mai'));
        }

        if (versione.disponibile) {
            contenitore.appendChild(voceStato('Aggiornamento', `disponibile la ${versione.disponibile}`, 'attenzione'));
        } else if (controllo.versione) {
            contenitore.appendChild(voceStato('Aggiornamento', 'sei alla versione più recente'));
        }


        $('aggiornamenti-attivo').checked = !!versione.aggiornamenti.attivo;
        $('aggiornamenti-origine').value = versione.aggiornamenti.origine || 'github';
        $('aggiornamenti-repo').value = versione.aggiornamenti.repo || '';
        $('aggiornamenti-manifesto').value = versione.aggiornamenti.manifesto || '';
        mostraCampiOrigine();

        const requisiti = $('requisiti-aggiornamento');
        requisiti.innerHTML = '';
        (versione.requisiti?.problemi || []).forEach(testo => {
            const riga = document.createElement('p');
            riga.className = 'errore';
            riga.textContent = testo;
            requisiti.appendChild(riga);
        });
        (versione.requisiti?.avvertenze || []).forEach(testo => {
            const riga = document.createElement('p');
            riga.className = 'avvertenza';
            riga.textContent = testo;
            requisiti.appendChild(riga);
        });

        $('btn-aggiorna').hidden = !(versione.disponibile && versione.requisiti?.pronto);

        const note = controllo.note;
        $('note-versione').hidden = !(versione.disponibile && note);
        $('testo-note').textContent = note || '';
    }

    function mostraCampiOrigine() {
        const perGitHub = $('aggiornamenti-origine').value === 'github';
        $('campo-repo').hidden = !perGitHub;
        $('campo-manifesto').hidden = perGitHub;
    }

    $('aggiornamenti-origine').addEventListener('change', mostraCampiOrigine);

    async function salvaConfigAggiornamenti(messaggio) {
        try {
            await fetchApi('/api/sistema/aggiornamenti/config', {
                method: 'PUT',
                body: JSON.stringify({
                    attivo: $('aggiornamenti-attivo').checked,
                    origine: $('aggiornamenti-origine').value,
                    repo: $('aggiornamenti-repo').value.trim(),
                    manifesto: $('aggiornamenti-manifesto').value.trim()
                })
            });
            $('stato-controllo').textContent = messaggio;
            await caricaVersione();
        } catch (e) {
            $('stato-controllo').textContent = e.message;
        }
    }

    $('btn-salva-aggiornamenti').addEventListener('click', () => salvaConfigAggiornamenti('Origine salvata.'));
    $('aggiornamenti-attivo').addEventListener('change', (e) => salvaConfigAggiornamenti(e.target.checked
        ? 'Controllo giornaliero acceso.'
        : 'Controllo giornaliero spento.'));

    $('btn-controlla').addEventListener('click', async (evento) => {
        const pulsante = evento.currentTarget;
        pulsante.disabled = true;
        $('stato-controllo').textContent = 'Controllo in corso...';
        try {
            versione = await fetchApi('/api/sistema/aggiornamenti/controlla', { method: 'POST' });
            disegnaVersione();
            $('stato-controllo').textContent = versione.disponibile
                ? `C'è la versione ${versione.disponibile}.`
                : 'Nessuna versione più recente.';
        } catch (e) {
            $('stato-controllo').textContent = e.message;
        } finally {
            pulsante.disabled = false;
        }
    });

    $('btn-aggiorna').addEventListener('click', () => {
        $('versione-scelta').textContent =
            `Dalla versione ${versione.versione_installata} alla ${versione.disponibile}`;
        $('password-aggiornamento').value = '';
        $('parola-aggiornamento').value = '';
        $('errore-aggiornamento').hidden = true;
        $('modale-aggiornamento').hidden = false;
    });

    function chiudiAggiornamento() { $('modale-aggiornamento').hidden = true; }
    $('chiudi-modale-aggiornamento').addEventListener('click', chiudiAggiornamento);
    $('annulla-aggiornamento').addEventListener('click', chiudiAggiornamento);

    $('conferma-aggiornamento').addEventListener('click', async (evento) => {
        const pulsante = evento.currentTarget;
        pulsante.disabled = true;
        $('errore-aggiornamento').hidden = true;
        try {
            await fetchApi('/api/sistema/aggiornamenti/applica', {
                method: 'POST',
                body: JSON.stringify({
                    password: $('password-aggiornamento').value,
                    conferma: $('parola-aggiornamento').value.trim().toUpperCase()
                })
            });
            chiudiAggiornamento();
            seguiOperazione();
        } catch (e) {
            $('errore-aggiornamento').textContent = e.message;
            $('errore-aggiornamento').hidden = false;
        } finally {
            pulsante.disabled = false;
        }
    });

    let ritornoScelto = null;

    async function caricaVersioniPrecedenti() {
        const elenco = $('elenco-versioni-precedenti');
        try {
            const dati = await fetchApi('/api/sistema/versioni-precedenti');
            elenco.innerHTML = '';
            if (!dati.versioni.length) {
                const li = document.createElement('li');
                li.className = 'vuoto';
                li.textContent = 'Nessuna versione precedente: compaiono qui dopo il primo aggiornamento.';
                elenco.append(li);
                return;
            }
            dati.versioni.forEach(v => {
                const li = document.createElement('li');
                const testo = document.createElement('span');
                const nome = document.createElement('span');
                nome.className = 'versione-nome';
                nome.textContent = `Versione ${v.versione}`;
                const dettagli = document.createElement('span');
                dettagli.className = 'versione-dettagli';
                dettagli.textContent = `Lasciata il ${quandoLeggibile(v.lasciata_il)}${v.dati ? ', con i dati di quel momento' : ', senza backup dei dati'}`;
                testo.append(nome, dettagli);
                const bottone = document.createElement('button');
                bottone.type = 'button';
                bottone.className = 'button-style button-secondary';
                bottone.textContent = 'Torna a questa';
                bottone.addEventListener('click', () => apriRitorno(v, dati.versione_installata));
                li.append(testo, bottone);
                elenco.append(li);
            });
        } catch (e) {
            elenco.innerHTML = '';
            const li = document.createElement('li');
            li.className = 'vuoto';
            li.textContent = e.message;
            elenco.append(li);
        }
    }

    function apriRitorno(v, installata) {
        ritornoScelto = v;
        $('ritorno-scelto').textContent = `Dalla versione ${installata} alla ${v.versione}`;
        $('ritorno-dati').checked = false;
        $('ritorno-dati').disabled = !v.dati;
        $('ritorno-dati-quando').textContent = v.dati
            ? `Il backup del ${quandoLeggibile(v.dati.del)}: quello che è stato fatto dopo sparisce.`
            : 'Per questa versione non c\'è il backup dei dati di allora.';
        const modifiche = v.modifiche?.elenco || [];
        $('ritorno-senza-dati').textContent = !v.modifiche
            ? 'Senza la casella i dati restano quelli di adesso.'
            : !v.modifiche.annullabili
                ? 'Il database ha modifiche che quella versione non conosce e che non si possono annullare: per tornare a questa versione bisogna riportare anche i dati.'
                : modifiche.length
                    ? `Senza la casella i dati restano quelli di adesso. Si tolgono solo le parti del database aggiunte dalle versioni successive (${modifiche.join(', ')}), con quello che contenevano.`
                    : 'Senza la casella i dati restano tutti quelli di adesso: il database va già bene a quella versione.';
        if (v.modifiche && !v.modifiche.annullabili && v.dati) $('ritorno-dati').checked = true;
        $('ritorno-pericolo').hidden = !$('ritorno-dati').checked;
        $('ritorno-senza-dati').hidden = false;
        $('password-ritorno').value = '';
        $('parola-ritorno').value = '';
        $('errore-ritorno').hidden = true;
        $('modale-ritorno').hidden = false;
    }

    $('ritorno-dati').addEventListener('change', () => {
        $('ritorno-pericolo').hidden = !$('ritorno-dati').checked;
    });
    function chiudiRitorno() { $('modale-ritorno').hidden = true; }
    $('chiudi-modale-ritorno').addEventListener('click', chiudiRitorno);
    $('annulla-ritorno').addEventListener('click', chiudiRitorno);
    $('versioni-precedenti').addEventListener('toggle', () => {
        if ($('versioni-precedenti').open) caricaVersioniPrecedenti();
    });

    $('conferma-ritorno').addEventListener('click', async (evento) => {
        if (!ritornoScelto) return;
        const pulsante = evento.currentTarget;
        pulsante.disabled = true;
        $('errore-ritorno').hidden = true;
        try {
            await fetchApi('/api/sistema/versioni-precedenti/torna', {
                method: 'POST',
                body: JSON.stringify({
                    nome: ritornoScelto.nome,
                    dati: $('ritorno-dati').checked,
                    password: $('password-ritorno').value,
                    conferma: $('parola-ritorno').value.trim().toUpperCase()
                })
            });
            chiudiRitorno();
            seguiOperazione();
        } catch (e) {
            $('errore-ritorno').textContent = e.message;
            $('errore-ritorno').hidden = false;
        } finally {
            pulsante.disabled = false;
        }
    });

    function seguiOperazione() {
        $('riquadro-operazione').hidden = false;
        $('btn-chiudi-operazione').hidden = true;
        if (sondaOperazione) clearInterval(sondaOperazione);
        sondaOperazione = setInterval(aggiornaOperazione, 1200);
        aggiornaOperazione();
    }

    async function aggiornaOperazione() {
        let operazione = null;
        try {
            operazione = await fetchApi('/api/sistema/operazione');
        } catch {
            // Durante il riavvio il server non risponde: è previsto.
            return;
        }
        if (!operazione) {
            if (sondaOperazione) clearInterval(sondaOperazione);
            $('riquadro-operazione').hidden = true;
            return;
        }
        disegnaOperazione(operazione);
        if (operazione.finita) {
            if (sondaOperazione) clearInterval(sondaOperazione);
            sondaOperazione = null;
            $('btn-chiudi-operazione').hidden = false;
            caricaTutto();
            caricaVersione();
            caricaMemoria();
        }
    }

    function disegnaOperazione(operazione) {
        $('titolo-operazione').textContent = operazione.finita
            ? (operazione.esito === 'fatto' ? 'Operazione completata' : 'Operazione non riuscita')
            : 'Operazione in corso';

        const elenco = $('passi-operazione');
        elenco.innerHTML = '';
        (operazione.passi || []).forEach(passo => {
            const voce = document.createElement('li');
            voce.className = passo.stato;
            voce.textContent = passo.testo;
            elenco.appendChild(voce);
        });

        const esito = $('esito-operazione');
        esito.textContent = operazione.messaggio || '';
        esito.className = `esito${operazione.esito ? ' ' + operazione.esito : ''}`;
    }

    $('btn-chiudi-operazione').addEventListener('click', async () => {
        $('riquadro-operazione').hidden = true;
        try { await fetchApi('/api/sistema/operazione', { method: 'DELETE' }); } catch { /* resta solo per questa volta */ }
    });

    (async () => {
        try {
            const operazione = await fetchApi('/api/sistema/operazione');
            if (operazione) {
                $('riquadro-operazione').hidden = false;
                disegnaOperazione(operazione);
                if (!operazione.finita) seguiOperazione();
                else $('btn-chiudi-operazione').hidden = false;
            }
        } catch { /* niente di grave: la pagina funziona lo stesso */ }
        caricaTutto();
        caricaVersione();
        caricaIntegrita();
        caricaCifratura();
        caricaFirebase();
        caricaDrive();
        caricaTelegram();
        caricaAvvisi();
        caricaRegistro();
        caricaVoce();
        caricaMemoria();
    })();

    const PASSO_MEMORIA_MB = 256;
    let memoria = null;

    const mbLeggibili = (mb) => mb >= 1024
        ? `${(mb / 1024).toLocaleString('it-IT', { maximumFractionDigits: 2 })} GB`
        : `${mb} MB`;
    // Lo stesso conto della trascrizione: al modello resta la memoria che ORION non sta già usando.
    const modelliChestanno = (mb) => memoria.modelli.filter(m => m.memoria_mb <= mb - memoria.orion_mb).map(m => m.nome);

    async function caricaMemoria() {
        try {
            memoria = await fetchApi('/api/sistema/memoria');
        } catch {
            return;
        }
        $('pannello-memoria').hidden = false;
        const box = $('stato-memoria');
        box.innerHTML = '';
        $('motivo-memoria').hidden = memoria.disponibile;
        $('scelta-memoria').hidden = !memoria.disponibile;
        $('modelli-memoria').hidden = !memoria.disponibile;
        if (!memoria.disponibile) {
            $('motivo-memoria').textContent = memoria.motivo;
            return;
        }
        box.append(
            voceStato('Adesso', mbLeggibili(memoria.attuale_mb)),
            voceStato('Massimo da qui', mbLeggibili(Math.max(memoria.massimo_mb, memoria.attuale_mb)),
                memoria.massimo_mb < memoria.attuale_mb ? 'attenzione' : ''),
            voceStato('Al database', mbLeggibili(memoria.database_mb)));

        const valori = new Set([memoria.attuale_mb]);
        const fino = Math.max(memoria.massimo_mb, memoria.attuale_mb);
        for (let mb = Math.ceil(memoria.minimo_mb / PASSO_MEMORIA_MB) * PASSO_MEMORIA_MB; mb <= fino; mb += PASSO_MEMORIA_MB) valori.add(mb);
        if (memoria.massimo_mb >= memoria.minimo_mb) valori.add(memoria.massimo_mb);
        const scelta = $('memoria-nuova');
        scelta.innerHTML = '';
        [...valori].sort((x, y) => x - y).forEach(mb => {
            const voce = document.createElement('option');
            voce.value = String(mb);
            const modelli = modelliChestanno(mb);
            voce.textContent = `${mbLeggibili(mb)}${mb === memoria.attuale_mb ? ' (adesso)' : ''}, trascrizione: ${modelli.length ? modelli.join(', ') : 'nessun modello'}`;
            voce.selected = mb === memoria.attuale_mb;
            scelta.append(voce);
        });
        $('modelli-memoria').textContent = memoria.massimo_mb < memoria.attuale_mb
            ? 'Adesso ORION ha più memoria di quella che da qui si può dare: si può solo abbassare. Per alzarla serve chi gestisce il server.'
            : `ORION da solo usa adesso ${mbLeggibili(memoria.orion_mb)}; il resto è per la trascrizione. `
              + memoria.modelli.map(m => `${m.nome} chiede ${mbLeggibili(m.memoria_mb)}`).join(', ') + '.';
    }

    $('btn-memoria').addEventListener('click', () => {
        const mb = Number($('memoria-nuova').value);
        if (mb === memoria.attuale_mb) return;
        $('memoria-scelta').textContent = `Da ${mbLeggibili(memoria.attuale_mb)} a ${mbLeggibili(mb)}`;
        $('password-memoria').value = '';
        $('errore-memoria').hidden = true;
        $('modale-memoria').hidden = false;
    });
    function chiudiMemoria() { $('modale-memoria').hidden = true; }
    $('chiudi-modale-memoria').addEventListener('click', chiudiMemoria);
    $('annulla-memoria').addEventListener('click', chiudiMemoria);

    $('conferma-memoria').addEventListener('click', async (evento) => {
        const pulsante = evento.currentTarget;
        pulsante.disabled = true;
        $('errore-memoria').hidden = true;
        try {
            await fetchApi('/api/sistema/memoria', {
                method: 'POST',
                body: JSON.stringify({ memoria_mb: Number($('memoria-nuova').value), password: $('password-memoria').value })
            });
            chiudiMemoria();
            seguiOperazione();
        } catch (e) {
            $('errore-memoria').textContent = e.message;
            $('errore-memoria').hidden = false;
        } finally {
            pulsante.disabled = false;
        }
    });

    function esitoFirebase(testo, tipo = '') {
        const esito = $('esito-firebase');
        esito.textContent = testo;
        esito.className = `nota${tipo ? ` ${tipo}` : ''}`;
    }

    // Sopra un secondo e mezzo in media la voce non sembra più una radio.
    const RITARDO_VOCE_LENTO_MS = 1500;

    async function caricaVoce() {
        let v;
        try {
            v = await fetchApi('/api/voce/statistiche');
        } catch {
            return;
        }
        if (!v.attiva && !v.messaggi) return;
        $('pannello-voce').hidden = false;
        const box = $('stato-voce');
        box.innerHTML = '';
        box.append(voceStato('Modulo', v.attiva ? 'acceso' : 'spento'));
        if (!v.messaggi) {
            box.append(voceStato('Messaggi', 'ancora nessuno'));
        } else {
            const quale = v.in_corso ? 'nell\'emergenza in corso' : 'nell\'ultima emergenza';
            box.append(
                voceStato(`Messaggi ${quale}`, String(v.messaggi)),
                voceStato('Ritardo medio della voce', v.ritardo_medio_ms == null ? 'non misurato' : `${(v.ritardo_medio_ms / 1000).toFixed(1)} s`,
                    v.ritardo_medio_ms > RITARDO_VOCE_LENTO_MS ? 'attenzione' : ''),
                voceStato('Nove messaggi su dieci entro', v.ritardo_p90_ms == null ? 'non misurato' : `${(v.ritardo_p90_ms / 1000).toFixed(1)} s`),
                voceStato('Arrivati in differita', String(v.in_differita), v.in_differita > v.messaggi / 5 ? 'attenzione' : ''),
                voceStato('Interrotti', String(v.interrotti)));
        }
        if (v.in_corso) box.append(voceStato('Collegati adesso', `${v.collegati.telefoni} telefoni, ${v.collegati.postazioni} postazioni`));
    }

    async function caricaFirebase() {
        const box = $('stato-firebase');
        try {
            const f = await fetchApi('/api/admin/firebase');
            box.innerHTML = '';
            if (!f.configurato) {
                box.append(voceStato('Firebase', 'spento: avvisi dal collegamento col server'));
            } else {
                box.append(
                    voceStato('Firebase', 'attivo'),
                    voceStato('Progetto', f.progetto),
                    voceStato('Telefoni registrati', String(f.telefoni)),
                    voceStato('Ultimo segnale', f.ultimo_invio ? quandoLeggibile(f.ultimo_invio) : 'nessuno da quando il server è partito')
                );
                if (f.ultimo_errore) box.append(voceStato('Ultimo errore', `${quandoLeggibile(f.ultimo_errore.il)}: ${f.ultimo_errore.messaggio}`, 'attenzione'));
            }
            $('btn-attiva-firebase').textContent = f.configurato ? 'Sostituisci i file' : 'Attiva';
            $('btn-spegni-firebase').hidden = !f.configurato;
            $('btn-prova-firebase').hidden = !f.configurato;
        } catch (e) {
            box.innerHTML = '';
            box.append(voceStato('Firebase', e.message, 'attenzione'));
        }
    }

    const leggiFile = (input) => new Promise((ok, ko) => {
        const file = input.files?.[0];
        if (!file) return ok(null);
        if (file.size > 100 * 1024) return ko(new Error(`${file.name} è troppo grande per essere un file di Firebase.`));
        const r = new FileReader();
        r.onload = () => ok(String(r.result));
        r.onerror = () => ko(new Error(`${file.name} non si legge.`));
        r.readAsText(file);
    });

    $('btn-attiva-firebase').addEventListener('click', async () => {
        const bottone = $('btn-attiva-firebase');
        try {
            const [googleServices, account] = await Promise.all([leggiFile($('file-google-services')), leggiFile($('file-account-firebase'))]);
            if (!googleServices || !account) return esitoFirebase('Scegli entrambi i file: google-services.json e la chiave dell\'account di servizio.', 'ko');
            bottone.disabled = true;
            esitoFirebase('Controllo la chiave con Google…');
            const r = await fetchApi('/api/admin/firebase', { method: 'PUT', body: JSON.stringify({ google_services: googleServices, account }) });
            $('file-google-services').value = '';
            $('file-account-firebase').value = '';
            esitoFirebase(r.message, 'ok');
            await caricaFirebase();
        } catch (e) {
            esitoFirebase(e.message, 'ko');
        } finally {
            bottone.disabled = false;
        }
    });

    $('btn-spegni-firebase').addEventListener('click', async () => {
        try {
            const r = await fetchApi('/api/admin/firebase', { method: 'DELETE' });
            esitoFirebase(r.message, 'ok');
            await caricaFirebase();
        } catch (e) {
            esitoFirebase(e.message, 'ko');
        }
    });

    $('btn-prova-firebase').addEventListener('click', async () => {
        try {
            const r = await fetchApi('/api/notifiche/prova', { method: 'POST', body: JSON.stringify({ ritardo: 0 }) });
            esitoFirebase(`${r.message} Arriva sui telefoni con l'app ORION collegati al tuo account.`, 'ok');
            setTimeout(caricaFirebase, 3000);
        } catch (e) {
            esitoFirebase(e.message, 'ko');
        }
    });

    async function caricaAvvisi() {
        try {
            const { problemi } = await fetchApi('/api/sistema/avvisi');
            $('elenco-avvisi').replaceChildren(...problemi.map(p => {
                const riga = document.createElement('div');
                riga.className = 'integrita-problema';
                const titolo = document.createElement('strong');
                titolo.textContent = `${p.titolo}. `;
                riga.append(titolo, p.testo);
                return riga;
            }));
            $('pannello-avvisi').hidden = problemi.length === 0;
        } catch { /* la pagina funziona lo stesso */ }
    }

    function esitoDrive(testo, tipo = '') {
        $('esito-drive').textContent = testo;
        $('esito-drive').className = `nota${tipo ? ` ${tipo}` : ''}`;
    }

    const TIPI_COPIA = { emergenza: 'emergenza', giornaliero: 'del giorno', settimanale: 'archivio dei file' };
    let sondaDrive = null;
    async function caricaDrive() {
        const box = $('stato-drive');
        try {
            const d = await fetchApi('/api/sistema/drive');
            $('ritorno-drive').textContent = d.ritorno;
            if (d.client_id && !$('drive-client-id').value) $('drive-client-id').value = d.client_id;
            $('drive-client-segreto').placeholder = d.segreto_impostato ? 'salvato: scrivilo solo per cambiarlo' : '';
            $('drive-giornalieri').value = d.giornalieri;
            $('drive-settimanali').value = d.settimanali;
            box.replaceChildren(voceStato('Google Drive', d.collegato ? `collegato${d.account ? ` a ${d.account}` : ''}` : 'non collegato'));
            if (d.collegato) {
                box.append(voceStato('Ultima copia', d.ultima_copia_il ? `${quandoLeggibile(d.ultima_copia_il)} (${daQuanto(d.ultima_copia_il)})` : 'nessuna ancora'));
                if (d.usato_orion !== null) box.append(voceStato('Spazio usato da ORION', dimensioneLeggibile(d.usato_orion)));
                if (d.spazio?.limite) box.append(voceStato('Spazio del Drive', `${dimensioneLeggibile(d.spazio.usato)} usati su ${dimensioneLeggibile(d.spazio.limite)}`, d.spazio.usato > d.spazio.limite * 0.9 ? 'attenzione' : null));
                if (d.in_corso) box.append(voceStato('In corso', `copia ${TIPI_COPIA[d.in_corso.tipo] || d.in_corso.tipo}`));
                if (d.in_attesa) box.append(voceStato('Da ricopiare', `${d.in_attesa} backup di emergenze: si riprova ogni ora`, 'attenzione'));
                if (d.esito === 'errore') box.append(voceStato('Ultimo errore', `${quandoLeggibile(d.errore_il)}: ${d.errore}`, 'allarme'));
                if (d.copiati.length) {
                    box.append(voceStato('Ultime copie', d.copiati.slice(0, 3).map(c => `${quandoLeggibile(c.il)} ${TIPI_COPIA[c.tipo] || c.tipo}`).join(' · ')));
                }
            }
            $('btn-collega-drive').textContent = d.collegato ? 'Ricollega' : 'Collega';
            $('btn-copia-drive').hidden = !d.collegato;
            $('btn-scollega-drive').hidden = !d.collegato;
            $('guida-drive').open = !d.collegato && !d.client_id;
            clearTimeout(sondaDrive);
            if (d.in_corso) sondaDrive = setTimeout(caricaDrive, 5000);
        } catch (e) {
            box.replaceChildren(voceStato('Google Drive', e.message, 'attenzione'));
        }
    }

    const ritornoDaGoogle = new URLSearchParams(location.search);
    if (ritornoDaGoogle.has('drive')) {
        if (ritornoDaGoogle.get('drive') === 'collegato') esitoDrive('Google Drive collegato: la prima copia parte entro un\'ora, o subito con "Copia adesso".', 'ok');
        else esitoDrive(ritornoDaGoogle.get('motivo') || 'Il collegamento non è riuscito.', 'ko');
        history.replaceState(null, '', `${location.pathname}#pannello-drive`);
    }

    function esitoTelegram(testo, tipo = '') {
        $('esito-telegram').textContent = testo;
        $('esito-telegram').className = `nota${tipo ? ` ${tipo}` : ''}`;
    }

    async function caricaTelegram() {
        const box = $('stato-telegram');
        try {
            const d = await fetchApi('/api/sistema/telegram');
            box.replaceChildren(voceStato('Bot', d.configurato ? `@${d.bot}` : 'non configurato'));
            if (d.configurato) {
                box.append(voceStato('Gruppo', d.gruppo_perso ? 'il bot è stato tolto dal gruppo: aggiungilo di nuovo e ricollega'
                    : d.gruppo ? `${d.gruppo.titolo || 'collegato'}` : 'non collegato', d.gruppo_perso || !d.gruppo ? 'attenzione' : null));
                box.append(voceStato('Persone collegate', String(d.persone)));
                if (d.ultimo_errore) box.append(voceStato('Ultimo errore', `${d.ultimo_errore.testo} (${new Date(d.ultimo_errore.il).toLocaleString('it-IT')})`, 'attenzione'));
            }
            $('telegram-token').placeholder = d.configurato ? 'salvato: scrivilo solo per cambiare bot' : '123456789:AA…';
            $('btn-codice-telegram').hidden = !d.configurato;
            $('btn-scollega-telegram').hidden = !d.configurato;
            $('guida-telegram').open = !d.configurato;
        } catch (e) {
            box.replaceChildren(voceStato('Telegram', e.message, 'attenzione'));
        }
    }

    $('btn-salva-telegram').addEventListener('click', async () => {
        const token = $('telegram-token').value.trim();
        if (!token) return esitoTelegram('Incolla il codice che ti ha dato @BotFather.', 'ko');
        esitoTelegram('Controllo il codice con Telegram…');
        try {
            const r = await fetchApi('/api/sistema/telegram', { method: 'PUT', body: JSON.stringify({ token }) });
            $('telegram-token').value = '';
            esitoTelegram(`Bot @${r.bot} configurato: ora collega il gruppo.`, 'ok');
        } catch (e) {
            esitoTelegram(e.message, 'ko');
        }
        caricaTelegram();
    });

    $('btn-codice-telegram').addEventListener('click', async () => {
        try {
            const r = await fetchApi('/api/sistema/telegram/codice-gruppo', { method: 'POST' });
            const p = $('comando-telegram');
            p.hidden = false;
            p.replaceChildren('Scrivi nel gruppo, entro dieci minuti: ', Object.assign(document.createElement('code'), { textContent: r.comando }));
        } catch (e) {
            esitoTelegram(e.message, 'ko');
        }
    });

    $('btn-scollega-telegram').addEventListener('click', async () => {
        if (!confirm('Scollegare Telegram? Il gruppo e le persone non riceveranno più niente finché non lo configuri di nuovo.')) return;
        try {
            await fetchApi('/api/sistema/telegram', { method: 'DELETE' });
            $('comando-telegram').hidden = true;
            esitoTelegram('Telegram scollegato.', 'ok');
        } catch (e) {
            esitoTelegram(e.message, 'ko');
        }
        caricaTelegram();
    });

    async function salvaDrive() {
        const corpo = { giornalieri: $('drive-giornalieri').value, settimanali: $('drive-settimanali').value };
        if ($('drive-client-id').value.trim()) corpo.client_id = $('drive-client-id').value.trim();
        if ($('drive-client-segreto').value) corpo.client_secret = $('drive-client-segreto').value;
        const r = await fetchApi('/api/sistema/drive/client', { method: 'PUT', body: JSON.stringify(corpo) });
        $('drive-client-segreto').value = '';
        return r;
    }

    $('btn-salva-drive').addEventListener('click', async () => {
        try {
            esitoDrive((await salvaDrive()).message, 'ok');
            await caricaDrive();
        } catch (e) {
            esitoDrive(e.message, 'ko');
        }
    });

    $('btn-collega-drive').addEventListener('click', async () => {
        try {
            await salvaDrive();
            const { url } = await fetchApi('/api/sistema/drive/collega', { method: 'POST' });
            location.href = url;
        } catch (e) {
            esitoDrive(e.message, 'ko');
        }
    });

    $('btn-copia-drive').addEventListener('click', async () => {
        try {
            esitoDrive((await fetchApi('/api/sistema/drive/copia', { method: 'POST' })).message, 'ok');
            setTimeout(caricaDrive, 1500);
        } catch (e) {
            esitoDrive(e.message, 'ko');
        }
    });

    $('btn-scollega-drive').addEventListener('click', async () => {
        if (!confirm('Scollegare Google Drive? Le copie già fatte restano su Drive; ORION smette di farne di nuove.')) return;
        try {
            esitoDrive((await fetchApi('/api/sistema/drive', { method: 'DELETE' })).message, 'ok');
            await caricaDrive();
        } catch (e) {
            esitoDrive(e.message, 'ko');
        }
    });

    let righeRegistro = [];
    let ultimaRegistro = 0;
    let sondaRegistro = null;
    const etichettaDebug = (fino) => (fino ? `acceso fino alle ${new Date(fino).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}` : 'spento');

    function disegnaDebug(debug, nomi) {
        $('debug-moduli').replaceChildren(...Object.entries(nomi).map(([modulo, nome]) => {
            const riquadro = document.createElement('div');
            riquadro.className = `debug-modulo${debug[modulo] ? ' acceso' : ''}`;
            const testo = document.createElement('span');
            testo.textContent = `Debug ${nome}: ${etichettaDebug(debug[modulo])}`;
            const scelta = document.createElement('select');
            scelta.setAttribute('aria-label', `Debug ${nome}`);
            for (const [valore, nomeScelta] of [['', debug[modulo] ? 'Cambia…' : 'Accendi…'], ['1', 'per 1 ora'], ['4', 'per 4 ore'], ['0', 'spegni']]) {
                const o = document.createElement('option');
                o.value = valore;
                o.textContent = nomeScelta;
                scelta.append(o);
            }
            scelta.addEventListener('change', async () => {
                if (scelta.value === '') return;
                try {
                    await fetchApi('/api/sistema/registro/debug', { method: 'PUT', body: JSON.stringify({ modulo, ore: Number(scelta.value) }) });
                    await caricaRegistro(true);
                } catch (e) {
                    $('registro-nota').textContent = e.message;
                }
            });
            riquadro.append(testo, scelta);
            return riquadro;
        }));
    }

    function disegnaRighe() {
        const modulo = $('registro-modulo').value;
        const livello = $('registro-livello').value;
        const cerca = $('registro-cerca').value.trim().toLowerCase();
        const ammessi = { error: ['error'], warn: ['error', 'warn'], debug: ['debug'] }[livello];
        const scelte = righeRegistro.filter(r => (!modulo || r.modulo === modulo) && (!ammessi || ammessi.includes(r.livello))
            && (!cerca || `${r.modulo} ${r.testo}`.toLowerCase().includes(cerca))).slice(-800).reverse();
        $('registro-righe').replaceChildren(...scelte.map(r => {
            const riga = document.createElement('div');
            riga.className = `registro-riga ${r.livello}`;
            const ora = document.createElement('span');
            ora.className = 'ora';
            ora.textContent = r.il ? `${new Date(r.il).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })} ` : '';
            const lv = document.createElement('span');
            lv.className = 'livello';
            lv.textContent = `${r.livello.toUpperCase()} `;
            riga.append(ora, lv, `[${r.modulo}] ${r.testo}`);
            return riga;
        }));
        if (!scelte.length) $('registro-righe').textContent = 'Nessuna riga con questi filtri.';
    }

    async function caricaRegistro(daCapo = false) {
        clearTimeout(sondaRegistro);
        const fonte = $('registro-fonte').value;
        try {
            if (daCapo || fonte === 'mediamtx') { righeRegistro = []; ultimaRegistro = 0; }
            const d = await fetchApi(`/api/sistema/registro?fonte=${fonte}&dopo=${fonte === 'orion' ? ultimaRegistro : 0}`);
            disegnaDebug(d.debug, d.moduli_debug);
            righeRegistro = fonte === 'orion' ? righeRegistro.concat(d.righe).slice(-3000) : d.righe;
            if (fonte === 'orion') ultimaRegistro = d.ultimo;
            const moduli = fonte === 'orion' ? d.moduli : [];
            const scelto = $('registro-modulo').value;
            $('registro-modulo').replaceChildren(...[['', 'Tutti'], ...moduli.map(m => [m, m])].map(([v, t]) => {
                const o = document.createElement('option');
                o.value = v;
                o.textContent = t;
                return o;
            }));
            $('registro-modulo').value = moduli.includes(scelto) ? scelto : '';
            $('registro-modulo').disabled = fonte !== 'orion';
            $('registro-nota').textContent = d.assente || '';
            disegnaRighe();
        } catch (e) {
            $('registro-nota').textContent = e.message;
        }
        if (document.visibilityState === 'visible') sondaRegistro = setTimeout(() => caricaRegistro(), 5000);
    }
    $('registro-fonte').addEventListener('change', () => caricaRegistro(true));
    for (const id of ['registro-modulo', 'registro-livello']) $(id).addEventListener('change', disegnaRighe);
    $('registro-cerca').addEventListener('input', disegnaRighe);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') caricaRegistro(); });

    let modoRecupero = null; // 'mostra' | 'inserisci'
    async function caricaCifratura() {
        try {
            const c = await fetchApi('/api/sistema/cifratura');
            const STATI = { pronta: ['Attiva', null], mancante: ['Chiave mancante', 'allarme'], diversa: ['Chiave sbagliata', 'allarme'] };
            const [testo, gravita] = STATI[c.stato] || [c.stato, 'attenzione'];
            $('stato-cifratura').replaceChildren(
                voceStato('Cifratura', testo, gravita),
                voceStato('Chiave di recupero', c.recupero_salvato ? 'Conservata' : 'Da conservare', c.recupero_salvato ? null : 'attenzione'),
                voceStato('File ancora in chiaro', c.file_in_chiaro === 0 ? 'Nessuno' : `${c.file_in_chiaro} (si cifrano entro un'ora)`, c.file_in_chiaro ? 'attenzione' : null)
            );
            $('avviso-recupero').hidden = c.recupero_salvato || c.stato !== 'pronta';
            $('btn-mostra-recupero').hidden = c.stato !== 'pronta';
            if (c.stato !== 'pronta') {
                const p = document.createElement('div');
                p.className = 'integrita-problema';
                const t = document.createElement('strong');
                t.textContent = 'I file e i backup cifrati non si leggono. ';
                p.append(t, c.stato === 'mancante'
                    ? `Sul server manca la chiave dei dati (${c.file_chiave}). Inserisci la chiave di recupero che hai conservato.`
                    : 'La chiave sul server non è quella con cui sono stati cifrati i dati (succede dopo un ripristino da un\'altra installazione). Inserisci la chiave di recupero di quella installazione.');
                $('stato-cifratura').after(p);
            }
        } catch (e) {
            $('stato-cifratura').replaceChildren(voceStato('Cifratura', e.message, 'allarme'));
        }
    }

    function apriRecupero(modo) {
        modoRecupero = modo;
        $('riquadro-recupero').hidden = false;
        $('chiave-mostrata').hidden = true;
        $('campo-chiave-inserita').hidden = modo !== 'inserisci';
        $('testo-recupero-istruzioni').textContent = modo === 'mostra'
            ? 'Per vedere la chiave di recupero serve la tua password. Mostrala solo dove nessuno guarda lo schermo.'
            : 'Incolla o ricopia la chiave di recupero (52 caratteri a gruppi di quattro) e conferma con la tua password.';
        $('esito-recupero').textContent = '';
        $('password-recupero').value = '';
        $('password-recupero').closest('label').hidden = false;
        $('btn-conferma-recupero').hidden = false;
        (modo === 'inserisci' ? $('chiave-inserita') : $('password-recupero')).focus();
    }
    function chiudiRecupero() {
        $('riquadro-recupero').hidden = true;
        $('testo-chiave-recupero').textContent = '';
        $('password-recupero').value = '';
        $('chiave-inserita').value = '';
    }
    $('btn-mostra-recupero').addEventListener('click', () => apriRecupero('mostra'));
    $('btn-inserisci-chiave').addEventListener('click', () => apriRecupero('inserisci'));
    $('btn-annulla-recupero').addEventListener('click', chiudiRecupero);
    $('btn-conferma-recupero').addEventListener('click', async () => {
        const esito = $('esito-recupero');
        esito.className = 'nota';
        esito.textContent = '';
        try {
            if (modoRecupero === 'mostra') {
                const r = await fetchApi('/api/sistema/cifratura/recupero', { method: 'POST', body: JSON.stringify({ password: $('password-recupero').value }) });
                $('testo-chiave-recupero').textContent = r.chiave;
                $('chiave-mostrata').hidden = false;
                $('password-recupero').value = '';
                $('password-recupero').closest('label').hidden = true;
                $('btn-conferma-recupero').hidden = true;
                $('testo-recupero-istruzioni').textContent = 'Ecco la chiave di recupero. Stampala o ricopiala adesso: chiudendo il riquadro sparisce dallo schermo.';
            } else {
                const r = await fetchApi('/api/sistema/cifratura/chiave', { method: 'POST', body: JSON.stringify({ password: $('password-recupero').value, chiave: $('chiave-inserita').value }) });
                esito.className = 'nota ok';
                esito.textContent = r.message;
                $('chiave-inserita').value = '';
                $('password-recupero').value = '';
                caricaCifratura();
            }
        } catch (e) {
            esito.className = 'nota ko';
            esito.textContent = e.message;
        }
    });
    $('btn-stampa-recupero').addEventListener('click', () => {
        const finestra = window.open('', '_blank', 'width=700,height=500');
        if (!finestra) return notifica('Il browser ha bloccato la finestra di stampa: ricopia la chiave a mano.', 'attenzione');
        const doc = finestra.document;
        doc.title = 'Chiave di recupero ORION';
        const h = doc.createElement('h1'); h.textContent = 'ORION - chiave di recupero dei dati';
        const p = doc.createElement('p'); p.textContent = `Server: ${location.host}. Stampata il ${new Date().toLocaleString('it-IT')}. Senza questa chiave i file e i backup cifrati non si aprono se la chiave sul server va persa. Conservala in cassaforte.`;
        const k = doc.createElement('pre'); k.textContent = $('testo-chiave-recupero').textContent;
        k.style.cssText = 'font-size:20px;letter-spacing:2px;white-space:pre-wrap;border:1px solid #000;padding:16px';
        doc.body.append(h, p, k);
        finestra.print();
    });
    $('btn-recupero-conservato').addEventListener('click', async () => {
        try {
            await fetchApi('/api/sistema/cifratura/recupero-salvato', { method: 'POST' });
            chiudiRecupero();
            caricaCifratura();
            notifica('Chiave di recupero segnata come conservata.', 'successo');
        } catch (e) { notifica(e.message, 'errore'); }
    });

    const NOMI_TABELLE = {
        report_updates: 'note delle segnalazioni', diario_sala: 'diario di sala', audit_log: 'registro delle operazioni',
        movimenti: 'movimenti del magazzino', emergency_team_log: 'registro delle squadre'
    };
    const elencoRighe = (esempi) => esempi.map(e => `${NOMI_TABELLE[e.tabella] || e.tabella} (n. ${e.righe.join(', ')})`).join('; ');

    async function caricaIntegrita() {
        const box = $('stato-integrita');
        box.replaceChildren(voceStato('Verifica', 'in corso…'));
        $('dettagli-integrita').replaceChildren();
        try {
            const d = await fetchApi('/api/sistema/integrita');
            box.replaceChildren(
                voceStato('Storico', d.integro ? 'Integro' : 'Alterato', d.integro ? null : 'allarme'),
                voceStato('Voci sigillate', Number(d.anelli).toLocaleString('it-IT')),
                voceStato('Ultima verifica', new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }))
            );
            const problemi = [];
            if (d.catena_rotta) problemi.push(`la catena è spezzata all'anello n. ${d.catena_rotta.id} (${quandoLeggibile(d.catena_rotta.quando)}): da lì il registro è stato riscritto`);
            if (d.alterate) problemi.push(`${d.alterate} ${d.alterate === 1 ? 'voce è stata modificata' : 'voci sono state modificate'}: ${elencoRighe(d.esempi_alterate)}`);
            if (d.mancanti) problemi.push(`${d.mancanti} ${d.mancanti === 1 ? 'voce è stata cancellata' : 'voci sono state cancellate'} fuori da una cancellazione di emergenza: ${elencoRighe(d.esempi_mancanti)}`);
            if (problemi.length) {
                const p = document.createElement('div');
                p.className = 'integrita-problema';
                const t = document.createElement('strong');
                t.textContent = 'Lo storico non è più quello registrato. ';
                p.append(t, `Qualcuno è intervenuto direttamente sul database: ${problemi.join('; ')}. Non toccare niente, scarica il sigillo di adesso e un backup, e avvisa chi gestisce il server.`);
                $('dettagli-integrita').append(p);
            }
            $('sigillo-attuale').textContent = d.sigillo || 'Ancora nessuna voce sigillata.';
            disegnaCancellazioni(d.cancellazioni || []);
        } catch (e) {
            box.replaceChildren(voceStato('Verifica', e.message, 'allarme'));
        }
    }

    function disegnaCancellazioni(elenco) {
        const box = $('cancellazioni-integrita');
        box.replaceChildren();
        if (!elenco.length) return;
        box.className = 'integrita-cancellazioni';
        const h = document.createElement('h3');
        h.textContent = 'Emergenze archiviate cancellate';
        const spiega = document.createElement('p');
        spiega.className = 'spiegazione';
        spiega.textContent = 'Cancellarle libera spazio; nella catena resta chi lo ha fatto, quando, e quali voci sono uscite.';
        const ul = document.createElement('ul');
        elenco.forEach(c => {
            const li = document.createElement('li');
            const em = c.emergenza || {};
            li.textContent = `${em.codice || '?'}${em.nome ? ` — ${em.nome}` : ''}: cancellata il ${quandoLeggibile(c.quando)}${c.eseguita_da ? ` da ${c.eseguita_da}` : ''}, ${c.righe || 0} voci (anello n. ${c.id})`;
            ul.append(li);
        });
        box.append(h, spiega, ul);
    }

    $('btn-verifica-integrita').addEventListener('click', caricaIntegrita);
    $('btn-copia-sigillo').addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText($('sigillo-attuale').textContent);
            notifica('Sigillo copiato: incollalo dove lo conservi.', 'successo');
        } catch {
            notifica('Copia non riuscita: seleziona il testo del sigillo e copialo a mano.', 'attenzione');
        }
    });
    $('btn-confronta-sigillo').addEventListener('click', async () => {
        const esito = $('esito-confronto');
        esito.className = 'nota';
        esito.textContent = 'Confronto…';
        try {
            const r = await fetchApi('/api/sistema/integrita/confronta', { method: 'POST', body: JSON.stringify({ sigillo: $('sigillo-da-confrontare').value }) });
            esito.textContent = r.message;
            esito.className = `nota ${r.ok ? 'ok' : 'ko'}`;
        } catch (e) {
            esito.textContent = e.message;
            esito.className = 'nota ko';
        }
    });
});
