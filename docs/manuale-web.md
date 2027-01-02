# ORION dal browser

Questo è il manuale della web app di ORION, quella che si apre dal browser del
computer della sede o della sala operativa. Per il telefono c'è il
[manuale dell'app Android](manuale-app.md).

Le immagini vengono da un gruppo di prova, il "Gruppo Comunale di Protezione
Civile", con persone e dati inventati e la cartografia di OpenStreetMap.

Ognuno vede solo le voci che gli servono. Il menu e i pulsanti cambiano in
base al ruolo (volontario, coordinatore, segreteria, magazziniere,
operatore radio, amministratore) e ai moduli accesi dall'amministratore. Se una voce descritta
qui non c'è, non è un errore: non è per il tuo ruolo, o il modulo è spento.


## 1. Entrare

![La pagina d'accesso](immagini/web/01-accesso.png)

Si entra con il nome utente (o l'email) e la password. La prima password la
sceglie ciascuno con l'invito che riceve quando viene iscritto, per email oppure su
un foglio stampato: un link con il suo QR e, per chi usa l'app Android, un codice di
dieci caratteri. Valgono sette giorni e una volta sola, e usato uno si spegne anche
l'altro.

La password deve avere almeno 12 caratteri, con maiuscole, minuscole, un
numero e un simbolo, e non deve essere una parola comune travestita
("P@ssw0rd2025!", il nome di una squadra di calcio con l'anno) né contenere
il proprio nome, cognome o nome utente. Se ORION la rifiuta, il messaggio
dice perché; la via più semplice è una frase o tre o quattro parole che non
stanno insieme, con un numero e un simbolo.

Dopo cinque password sbagliate di fila sullo stesso account (con il nome
utente o con l'email, contano insieme) l'account si
ferma per un minuto, e la pausa raddoppia a ogni errore successivo fino a un
quarto d'ora: il messaggio dice quanto aspettare, e la password giusta, dopo
la pausa, azzera il conto. Dopo troppi tentativi sbagliati dalla stessa rete
l'accesso si blocca per un quarto d'ora; gli accessi riusciti non contano,
così una sala che entra tutta insieme non si blocca.

Chi ha dimenticato la password usa "Hai dimenticato la password?" (serve la
posta configurata) oppure chiede all'amministratore un link nuovo. Chi non ha
ancora attivato l'account usa il link ricevuto all'iscrizione, finché vale, o ne
chiede uno nuovo a chi l'ha iscritto: "Hai dimenticato la password?" non lo
sostituisce, perché quel link può essere stampato sul foglio con il QR. Il browser
ricorda il nome dell'ultima persona entrata; su un computer usato da tanti,
"Non sei tu?" lo cancella.

**Verifica in due passaggi.** Oltre alla password ORION chiede una conferma
dal telefono. Con l'app ORION collegata, la pagina mostra un numero e sul
telefono arriva la richiesta: si tocca lo stesso numero e si conferma con
impronta o PIN, e la pagina entra da sola. Senza l'app (per esempio con un
iPhone) si usa un codice di sei cifre preso da un'app per i codici a tempo
(Google Authenticator, Microsoft Authenticator, Aegis, FreeOTP). Chi ha più
di un metodo ritrova quello usato l'ultima volta da quel browser; "Usa un
altro metodo" mostra gli altri (conferma sul telefono, codice dell'app, codice
di riserva) e si cambia quante volte si vuole. È obbligatoria per gli amministratori e per
chi gestisce visite mediche e corsi; per gli altri si attiva dall'app o dal
profilo. All'attivazione si ricevono dieci codici di riserva, da conservare
lontano dal telefono: ognuno vale una volta, al posto della conferma. Dopo tre
richieste rifiutate, o sei senza risposta in mezz'ora, il telefono smette di
riceverne per un po' e si entra con un codice.

Il link d'attivazione aperto su un telefono Android propone **Continua
nell'app**: password, condizioni d'uso e telefono collegato si fanno lì, senza
passare dal computer. Chi parte dall'app appena installata tocca invece **È la prima
volta?** e scrive l'indirizzo e il codice dell'invito.

![Le condizioni d'uso](immagini/web/02-condizioni.png)

**Condizioni d'uso.** Al primo accesso, e ogni volta che l'amministratore le
cambia, ORION chiede di leggerle e accettarle. Senza, non si entra.

**Dove si arriva.** Con un'emergenza aperta si arriva tutti al centro
operativo. Senza emergenza l'amministratore va al centro operativo, la
segreteria alla Segreteria, il magazziniere al Magazzino, tutti gli altri al
proprio profilo.


## 2. Il menu

Il menu sta a sinistra in ogni pagina (sul telefono, dietro il pulsante
"Menu"). Le voci sono divise in gruppi, e un gruppo senza voci per chi guarda
non compare. Dopo i gruppi alcune pagine aggiungono voci loro, sotto "In questa
pagina": la Segreteria i cataloghi, il profilo le sue sezioni. Il mio profilo ed
Esci restano sempre visibili in fondo, anche quando l'elenco sopra scorre.

| Gruppo | Voce | A cosa serve | Chi la vede |
|---|---|---|---|
|  | Centro Operativo | La sala operativa: mappa, segnalazioni, squadre | Tutti |
|  | Sala radio | La radio a tutta pagina, per chi la segue in emergenza | Operatori radio e chi apre le emergenze, a Orion Voice acceso |
| Gruppo | Calendario | Attività, convocazioni, presenze, reperibilità | Interni, a modulo acceso |
| Gruppo | Squadre | Le squadre e i loro membri | Interni; le compone chi può aprire le emergenze o è nella Sala operativa |
| Gruppo | Segreteria | Fascicoli dei volontari: visite, corsi, tesserino | Segreteria e amministratore, a modulo acceso |
| Gruppo | Magazzino | DPI, attrezzature e mezzi: consegne, rientri, scadenze | Interni, a modulo acceso |
| Gruppo | Documenti | Piano, procedure, libretti, verbali | Tutti |
| Radio | Canali radio | I canali permanenti e chi ne fa parte | Tutti, a canali permanenti accesi |
| Radio | Dispositivi radio | I telefoni che fanno solo da radio | Operatori radio e chi apre le emergenze, a Orion Voice acceso |
| Esercitazioni e storico | Simulazioni | Scenari per addestramenti ed esercitazioni | Chi organizza le attività |
| Esercitazioni e storico | Archivio emergenze | Emergenze chiuse e resoconti | Chi consulta l'archivio |
| Amministrazione | Utenti | Iscrizioni, ruoli, permessi, password | Amministratore e chi gestisce l'anagrafica |
| Amministrazione | Funzioni | Le funzioni di supporto del COC | Coordinatore e amministratore, a modulo acceso |
| Amministrazione | Impostazioni | Moduli, nome e logo, posta, tesserino, mappa | Amministratore |
| Amministrazione | Sistema | Backup, aggiornamenti, cifratura, integrità | Amministratore |
| In fondo | Il mio profilo | I propri dati, il fascicolo, la sicurezza | Tutti |
| In fondo | Esci | Chiude la sessione | Tutti |


## 3. Il mio profilo

![Il profilo di un volontario](immagini/web/03-profilo.png)

È il fascicolo personale. In alto ci sono la foto, il nome, il tesserino
elettronico con il QR e "Stampa il fascicolo", che prepara il PDF con dati,
visite e corsi. A destra si correggono codice fiscale, telefono e indirizzo.
Sotto ci sono le visite mediche, i corsi con gli attestati, le presenze
dell'anno con gli attestati da scaricare e i DPI in dotazione.

Se il magazzino chiede la conferma dei DPI, in cima compare "Materiale da
confermare": confermare vale come firma del verbale. La foto si cambia toccando
"Cambia": si inquadra il viso nell'ovale e si salva. Dalla voce **Sicurezza** del
menu si cambia la password e si gestisce la verifica in due passaggi: l'elenco
dei telefoni collegati (ognuno si scollega con la password), l'app dei codici,
i codici di riserva. Un telefono nuovo si collega dall'app.

Più in basso, **I miei dispositivi** mostra dove si è ancora collegati. Oltre ai
telefoni che entrano con l'impronta ci sono quelli con la **radio accesa**, che
ricevono e parlano anche dopo che la sessione è scaduta, e quelli **in servizio
durante l'emergenza**, che tengono SOS, posizione e intervento per chi è in
squadra, al massimo per 14 giorni dall'ultimo accesso. **Spegni** chiude la
radio di quel telefono in pochi secondi, **Togli** gli leva il servizio,
**Scollega** chiude tutto insieme: è quello da usare per un telefono perso.

Chi apre le emergenze (coordinatore e amministratore) trova nel profilo
**Avvisami delle novità della sala**, acceso di serie. Con un'emergenza
aperta arriva allora una notifica nell'app anche a chi non è in sala: quando
si crea una segnalazione ad alta priorità, quando una segnalazione resta
senza squadra oltre i minuti critici delle Impostazioni, quando una squadra
entra in una zona interdetta. Ogni fatto arriva una volta sola.

Se l'associazione ha configurato Telegram, in **Sicurezza** c'è anche la
scheda Telegram: **Collega Telegram** apre il bot dell'associazione, si preme
Avvia e il proprio account è collegato. Da lì le chiamate in cui si è fra i
chiamati arrivano anche su Telegram con i tasti per rispondere, e si sceglie
quali avvisi ricevere: d'emergenza (squadre, interventi, incarichi) e
personali (scadenze, promemoria, allerte). Degli avvisi arriva solo il titolo:
i dettagli restano in ORION. Nel gruppo dell'associazione i tasti valgono solo
per chi ha collegato il proprio account. Si scollega dalla stessa scheda o
scrivendo `/stop` al bot.


## 4. Il centro operativo

### Senza emergenza

![Il centro operativo senza emergenza](immagini/web/10-co-senza-emergenza.png)

A sinistra l'elenco delle segnalazioni, al centro la mappa, in basso la barra
delle squadre. I pulsanti in alto:

| Pulsante | Cosa fa |
|---|---|
| Menu | Il primo a sinistra: le altre pagine (archivio, segreteria, magazzino, calendario, documenti, squadre, profilo, uscita) |
| Allerta | Il bollettino di allerta della zona del Comune, se acceso nelle impostazioni |
| Fiumi | Il livello dei corsi d'acqua nelle stazioni scelte, se acceso nelle Funzioni sperimentali |
| Apri emergenza | Apre un'emergenza (chi ha il permesso) |
| Simulazione | Apre la sala per un addestramento al volo (capitolo 9) |
| Funzioni | Il tavolo delle funzioni di supporto |
| Rubrica | I numeri utili dell'emergenza |

![Il menu del centro operativo](immagini/web/11-co-menu.png)

Il menu scorre da sinistra, dallo stesso lato del pulsante, e porta, oltre alle altre pagine, le voci della
sala, compreso **Avvisi sul computer**, che chiede al browser di mostrare gli
avvisi anche con la finestra in secondo piano; Esc lo chiude. Finché non c'è un'emergenza aperta l'amministratore
trova in alto i **Primi passi**: le cose da fare una volta sola (nome e logo
dell'associazione, centro della mappa, posta, un'altra persona iscritta, la
chiave di recupero della cifratura messa da parte), ognuna con il collegamento
alla sua pagina. Spariscono da soli quando sono fatti, oppure con "Nascondi".

**Lo schermo a parete** (dal menu) è la pagina da lasciare sul televisore
della sala: la mappa con le segnalazioni aperte, i conteggi, le squadre con il
loro impegno e l'ora. Non si tocca: si aggiorna da sola a ogni novità, e
senza emergenza dice che non ce n'è. La mappa sta ferma, così chi guarda da
lontano ritrova sempre gli stessi posti: parte dal centro della mappa delle
impostazioni e, se la si sposta o la si ingrandisce una volta con il mouse,
quel televisore tiene la vista scelta anche dopo un riavvio. Le dirette dei
droni in onda compaiono in una fascia sotto la mappa, una accanto all'altra,
e spariscono quando il drone smette. Le scritte crescono con lo schermo, dal
monitor del portatile al televisore 4K.

### Il bollettino di allerta

Accanto allo stato dell'emergenza c'è la pastiglia **Allerta**, con un pallino
per oggi e uno per domani: verde nessuna allerta, poi giallo, arancione, rosso.
Il grigio vuol dire che il bollettino di oggi non è ancora arrivato (esce di
norma entro le 16) o che la Regione non ha trasmesso la valutazione.

![Il bollettino di allerta](immagini/web/13-co-allerta.png)

Un clic apre la finestra: la zona d'allerta, il livello di ciascun rischio
(idrogeologico, idraulico, temporali) per i due giorni, il PDF del bollettino e
il collegamento agli avvisi della Regione. Se nella giornata esce un
aggiornamento, ORION lo legge da solo e la finestra elenca tutte le versioni.

Il bollettino è quello nazionale del Dipartimento della Protezione Civile, che
riporta le valutazioni del Centro Funzionale della Regione. Vale come
informazione: l'allerta ufficiale resta quella che la Regione manda al Comune
per i canali previsti dal piano.

Con un'emergenza aperta ogni versione del bollettino, compresa quella in
vigore al momento dell'apertura, entra da sola nei **documenti
dell'emergenza** (il PDF, caricato da "ORION") e nel **diario di sala** (i
livelli della zona). Così finisce nel resoconto e nello storico sigillato. Le
simulazioni non lo ricevono.

### I corsi d'acqua

È una funzione sperimentale, per ora solo in Veneto: si accende e si prepara in
Impostazioni (capitolo 14). Accanto ad Allerta compare la pastiglia **Fiumi**,
che riassume tutte le stazioni scelte dall'associazione.

| Pastiglia | Vuol dire |
|---|---|
| Blu, "sotto soglia" | Nessuna stazione ha superato le sue soglie |
| Ambra, "2 sopra attenzione" | Quante stazioni sono oltre la soglia di attenzione |
| Rossa, "1 in allarme" | Quante stazioni sono oltre la soglia di allarme |
| Grigia, "senza soglie" | Si vedono i livelli, ma nessuno ha detto quando preoccuparsi |
| Grigia, "dati fermi dalle 15:30" | ARPAV non manda più misure: il livello di adesso non si sa |

Sugli schermi più stretti, come quelli dei portatili, accanto al pallino resta solo
il numero delle stazioni: la frase intera compare fermandosi sopra col mouse.

Un clic apre l'elenco: per ogni stazione il livello, l'andamento delle ultime
dodici ore e una freccia se nelle ultime tre ore è salita o scesa di almeno
cinque centimetri. Sulla mappa ogni stazione è un **pallino** dello stesso
colore nel punto esatto; avvicinandosi compaiono anche livello e nome. Un clic
sul pallino apre la scheda, con il grafico delle ultime 48 ore e le linee delle
soglie. I pallini si tolgono dai livelli della mappa, voce "Corsi d'acqua".

Quando una stazione supera una soglia, o sale più in fretta di quanto si è
scelto, chi può aprire le emergenze riceve una notifica, e per le soglie trova
un avviso anche in sala. ORION aspetta due misure di seguito, e mette insieme le
stazioni dello stesso fiume. Con un'emergenza aperta i superamenti e i rientri
vanno nel diario di sala; le simulazioni non li ricevono. Se il livello fa un
salto improbabile l'avviso dice **dato da verificare**: di solito è lo
strumento, ma può essere una piena vera, quindi si controlla.

Se un fiume sale in fretta, la pastiglia dice quante stazioni vanno "verso la
soglia" e la scheda a che ora ci arriverebbero, se entro due ore.
Accanto c'è la **probabilità** che succeda davvero, da 10 a 90 su cento: viene da
quante volte è successo in casi simili già misurati, quindi è un ordine di
grandezza. È una stima e non conosce la pioggia attesa: si vede soltanto sullo
schermo e non manda avvisi.

Dove si è dimostrato utile, ORION guarda anche una **stazione più a monte**: la
scheda dice quale, e quanto sarà alto il fiume fra una e due ore. Così vede una
piena in arrivo anche quando lì il livello è ancora fermo. Nelle altre stazioni
la stima prolunga la salita dell'ultima ora.

I dati sono di ARPAV, escono circa ogni mezz'ora e possono avere quasi
un'ora. Nessuno li ha convalidati: servono a guardare prima, non sostituiscono i
bollettini ufficiali. ORION da solo non apre emergenze e non chiama i volontari.
Ogni stazione misura dal proprio zero, e il livello può essere anche negativo:
due metri in un punto e due metri in un altro non sono la stessa cosa.

### Aprire un'emergenza

![Apri emergenza](immagini/web/12-apri-emergenza.png)

Si scrive il codice dell'emergenza. Le squadre già formate entrano così come
sono; la casella "Sciogli queste squadre" le chiude e si parte da zero. Chi è in
una squadra riceve l'avviso sull'app. All'apertura ORION crea anche la squadra
**Sala operativa**, cioè chi lavora in sala: si compone come le altre, non va sugli
interventi e vede tutte le segnalazioni.

### La sala durante l'emergenza

![Il centro operativo durante un'emergenza](immagini/web/e01-centro-operativo.png)

In alto c'è la fascia rossa con il codice dell'emergenza, accanto "Chiudi
emergenza". A destra i pulsanti diventano Situazione, Volontari, Funzioni,
Sala radio, Rubrica e Documenti, che apre i documenti caricati per questa
emergenza al posto dell'elenco (sul telefono sta accanto al titolo).

**L'elenco delle segnalazioni.** Ogni scheda mostra numero, titolo, indirizzo,
l'ultima nota scritta da una persona, la priorità, la squadra e lo stato. In
cima c'è il riepilogo: Aperte, Da assegnare, Con squadra, Senza squadra, Con
novità. Un clic su una voce filtra l'elenco, un altro lo riporta completo;
"Chiuse" mostra quelle chiuse e "Aperte" torna indietro.

**I colori.** Il segnaposto è rosso se aspetta una squadra, blu se ne ha una,
viola se non ne ha bisogno (gestita da altro ente, solo monitoraggio, nessun
intervento), verde se risolta, grigio se chiusa. Quelle ad alta priorità hanno
il segnaposto più grande. Una segnalazione senza squadra da più di 15 minuti
(il tempo si cambia nelle Impostazioni) diventa rossa con la scritta DA
ASSEGNARE.

**Le novità.** Una nota dal campo, delle foto o una segnalazione nuova fanno
lampeggiare la scheda e saltare il segnaposto, e compare un avviso in alto a
destra. Le modifiche dei colleghi in sala aggiungono solo un numero alla scheda.
Il server ricorda cosa ha letto ciascuno, anche cambiando computer.

**Eventi.** La linguetta "Eventi" a destra apre il diario di sala: si scrive
quello che non riguarda una segnalazione (la telefonata con il Sindaco, una
decisione presa) e si preme Annota o Ctrl+Invio. Il diario finisce nel resoconto.

### Le segnalazioni

![Nuova segnalazione](immagini/web/e03-nuova-segnalazione.png)

"Nuova Segnalazione" apre il modulo con il cursore già nel titolo; Esc lo chiude
finché non ci si è scritto dentro. Serve solo il titolo, cioè cosa succede: nome e numero
di chi chiama, indirizzo, priorità e descrizione si aggiungono quando ci sono.
Il **tipo** (allagamento, albero o ramo, frana, persona da soccorrere o
assistere, viabilità, edificio o struttura, altro) si sceglie con un tocco sui
pulsanti a icona; se non si sceglie vale "altro". Scrivendo l'indirizzo
compaiono i suggerimenti, e sceglierne uno mette anche il punto. Il punto si
mette altrimenti con "Mappa" e un clic (una fascia in alto spiega cosa fare,
Esc torna al modulo senza perdere quello che si è scritto), oppure scrivendo
le coordinate.

Se c'è già una segnalazione aperta entro cento metri dal punto, prima di
crearla il modulo la mostra con numero, titolo e da quanto è aperta: "Apri
quella" porta alla sua scheda (quello che si stava scrivendo resta come nota
da aggiungere), "Crea comunque" va avanti. Serve per le due telefonate sullo
stesso albero.

Nell'elenco il tipo è un'icona accanto al titolo, e in cima un filtro per tipo
si aggiunge agli altri. Il punto di situazione e il resoconto contano le
segnalazioni per tipo. Sullo schermo largo del portatile la scheda di una
segnalazione si apre al posto dell'elenco, con "Elenco" per tornare; su uno
schermo più grande si apre accanto.

![Una segnalazione aperta](immagini/web/e02-segnalazione.png)

Cliccando una segnalazione si apre la sua scheda. In alto si cambiano stato e
priorità; subito sotto c'è la descrizione, con i pulsanti Mappa (sposta il
punto), Modifica, Foto e Stampa. Poi vengono le squadre assegnate (con il caposquadra e il suo
telefono), le funzioni di supporto e il diario. "Gestisci" assegna o toglie le
squadre, oppure dice perché la segnalazione non ha bisogno di una squadra; ogni
scelta è salvata subito e "Fatto" chiude la finestra. Il
diario tiene in ordine tutto quello che succede: le note delle persone e,
più chiari, gli eventi registrati da ORION. Si scrive in fondo e si preme Invio.

Quando si chiude una segnalazione, per dieci secondi un avviso offre
"Annulla": la segnalazione torna com'era, con le sue squadre allo stato in cui
erano.

Assegnare la prima squadra porta la segnalazione a "In corso"; togliere
l'ultima la riporta ad "Aperta". Se il punto cade in una zona di pericolo
disegnata sulla mappa, ORION lo aggiunge ai rischi da solo.

**Lo stato di ogni squadra.** Fra le squadre assegnate ognuna dice a che punto
è: assegnata, partita, sul posto, intervento concluso, rientrata. Lo cambia la
squadra dall'app (o dal web, chi ne fa parte); la sala lo può correggere con
la tendina accanto al nome, anche all'indietro. Ogni cambio scrive nel diario
una nota come "Alfa sul posto, 14:32" e il resoconto riporta per ogni squadra
quanto ci ha messo ad arrivare e quanto è rimasta sul posto. "Intervento
concluso" non chiude la segnalazione: lo decide la sala.

### Le squadre in sala

![Il menu di una squadra](immagini/web/e05-menu-squadra.png)

Nella barra in basso ogni squadra dice dov'è impegnata. Un clic apre il suo
menu: il caposquadra con il telefono, "Trova sulla mappa e mostra il percorso",
la segnalazione su cui lavora, "Libera la squadra", lo spostamento su un'altra
segnalazione, i membri e la modifica. Nella finestra dei membri la stella
nomina il caposquadra. "Nuova squadra" crea una squadra. Modificare, creare e
nominare il caposquadra tocca a chi può comporre le squadre (capitolo 7). Sulla mappa ogni squadra con
l'app accesa compare con la sua lettera. La barra mette prima la squadra Sala operativa,
poi le squadre impegnate con il loro stato (partita, sul posto...), poi le
libere; con tante squadre le frecce ai lati la fanno scorrere.

Chi è in una squadra e apre il centro operativo trova in alto **La tua
squadra**, con l'intervento assegnato e "Apri"; nell'elenco la sua
segnalazione è segnata.

### Il drone

Se il drone è acceso nelle Impostazioni e MediaMTX è installato sul server
(vedi il manuale tecnico), durante un'emergenza o una simulazione nella fascia
in alto c'è **Drone**, con un pallino rosso quando un drone è in onda. Il
pannello mostra la diretta, i droni collegati e il loro stato (in onda,
spento, tolto).

**Collegare il drone.** Chi apre le emergenze scrive il nome del drone o del
pilota ("Matrice 4E – Marco") e tocca "Dai una chiave al pilota". ORION
mostra l'indirizzo e un QR: il pilota, in DJI Pilot 2, apre la diretta (Live
Stream o Cloud Service, secondo la versione), sceglie il protocollo RTMP, scrive
o incolla l'indirizzo completo, salva e avvia la diretta dalla vista della
camera. Il QR serve a portare l'indirizzo sul radiocomando o sul telefono senza
ricopiarlo. Il drone non ha bisogno di internet, il radiocomando sì: SIM,
hotspot del telefono o Wi-Fi. Con DJI Fly serve un radiocomando che faccia la
diretta RTMP (il DJI RC di base non la fa). Se
l'istanza ha la porta SRT, sotto c'è anche l'indirizzo SRT, per gli encoder,
OBS e le app come Larix: si copia così com'è, e sulla rete mobile regge meglio
di RTMP. La chiave si vede solo in quel momento, vale per l'emergenza in corso e smette di valere
alla chiusura. "Togli" la annulla subito e ferma la diretta. Il video del
drone va meglio in H.264 a 720p; se il drone manda H.265, o più di 6 Mbit/s, lo
converte il server, con un po' di ritardo in più. Un Matrice 4E può mandarne
fino a 14: è la linea che deve avere il radiocomando.

**Se il drone non arriva.** Sotto ogni drone il pannello dice l'ultimo
collegamento arrivato al server con la sua chiave, a che ora, da quale
indirizzo e com'è finito: accettato, oppure respinto perché la chiave era già
in onda, perché c'erano già
troppi droni, perché la chiave era stata tolta o era di un'emergenza chiusa.
Se è arrivato un collegamento con una chiave che non esiste, il pannello lo
dice in cima: la rete funziona, la chiave è sbagliata e va ricopiata. Il
pannello dice in cima anche quando un collegamento è arrivato ma si è chiuso
prima di andare in onda, con il motivo: di solito è il video in un formato che
il server non riconosce. In quel caso il pilota può vedersi in diretta lo
stesso, perché l'app del drone si crede in onda appena si collega: conta
quello che dice il pannello. Se sotto il drone c'è scritto che non è arrivato
niente e in cima non c'è nessun avviso, il problema è la rete del radiocomando
o la porta sul router, non ORION. Con il drone in onda il
pannello mostra il formato del video, se è convertito, e la banda che
arriva. Se avvisa che la conversione non è partita, chi gestisce il server
rilanci `attiva-drone.sh` per l'istanza: senza, la diretta non si
registra.

Se cade la rete del radiocomando, il pilota rientra da solo in pochi secondi:
ORION respinge il primo ritorno, controlla che il collegamento vecchio non
riceva più niente, lo stacca e accetta quello dopo.

**Chi lo vede dall'app.** Insieme al nome si può indicare il pilota, scelto
fra i membri delle squadre, oppure, se non c'è, una squadra; tutti e due sono
facoltativi e si cambiano dopo con **Squadra** accanto al drone. Dall'app il
drone lo vedono sempre la sala, il coordinatore e i caposquadra; con il pilota
anche la sua squadra (e se il pilota cambia squadra, il drone lo segue), con la
squadra scelta i suoi membri. Nel centro operativo, sul web, lo vedono come
prima tutti gli interni.

**Guardare.** Quando un drone va in onda il pannello lo mostra da solo. Con
più droni, "Guarda" aggiunge una diretta accanto alle altre: il pannello si
allarga e le mette in griglia. Il pulsante con la freccia apre una diretta in
una finestra a parte, che si sposta tenendo premuta la testata e si
ridimensiona dall'angolo in basso a destra; le finestre restano aperte anche
chiudendo il pannello, così si lavora sulla mappa con il video sopra. Nella
testata di ogni diretta ci sono i comandi per staccarla o rimetterla nel
pannello, per tenerla sopra tutte le finestre anche fuori dal browser
(picture-in-picture, dove il browser lo permette), per lo schermo intero e
per smettere di guardarla. Quando un drone smette di trasmettere la sua
diretta si chiude da sola. Ogni diretta guardata è un video in più sulla rete
della sala, circa 4 Mbit/s l'una. Lo schermo a parete apre da solo tutte le
dirette in onda, nella fascia sotto la mappa. Gli esterni non vedono le riprese.

**Installarlo.** Se MediaMTX non c'è ancora sul server, nel riquadro del drone
in Impostazioni, Funzioni sperimentali, compare **Installa il drone su questo
server**: si conferma con la propria password e ci pensa il server, che si
riavvia per qualche secondo e mostra i passi. Se chi gestisce il server ha
chiesto di approvare le modifiche, l'installazione parte quando la approva;
durante un'emergenza aperta non si fa. Alla fine la pagina dice quali porte
inoltrare dal router al server.

**Quanti droni insieme.** In Impostazioni, Funzioni sperimentali, Drone si
sceglie quanti droni possono essere in onda nello stesso momento (di serie 3):
la pagina dice la banda in ingresso da prevedere e le porte che vanno
aperte verso il server, le stesse per tutti i droni. Un drone in più oltre il
massimo non va in onda: il pilota vede la connessione fallire e il pannello
della sala dice chi è stato respinto. Basta alzare il numero e il pilota
riprova.

**Rivedere il volo.** Ogni diretta viene registrata a pezzi da un minuto, e
si rivede già mentre l'emergenza è aperta: accanto al drone **Rivedi** apre il
volo registrato nel pannello, come le dirette (anche in una finestra a parte),
con una barra per tutto il volo e l'ora vera del momento che si guarda. Si
torna indietro trascinando la barra, **Ripeti** riparte dall'inizio, e
arrivati in fondo il video prosegue da solo con i minuti che intanto sono
arrivati, se il drone vola ancora. Rispetto alla diretta il registrato resta
indietro di circa un minuto e mezzo. A emergenza chiusa il volo si rivede
dall'archivio (capitolo 12). Un'ora di volo occupa circa 2 GB sul server.
Sotto i 5 GB liberi il pannello avvisa; sotto 1 GB la diretta continua, ma le
riprese non si salvano più, perché senza spazio si fermerebbe tutto ORION.

### Orion Voice

![Orion Voice in sala, con gli eventi aperti accanto](immagini/web/14-co-voce.png)

Se Orion Voice è accesa, durante l'emergenza ogni squadra ha un canale
vocale e la sala parla e ascolta dal browser, come con la radio. Dove le
squadre sono poche l'amministratore può tenere il solo Generale (capitolo 14):
allora tutti parlano lì, e il messaggio di chi è in squadra va comunque nel
diario della segnalazione della sua squadra. La voce non
sostituisce la radio: quando la rete del telefono non c'è, la radio resta il
canale principale. In sala sentono e parlano i membri della squadra Sala operativa, chi
ha il ruolo Operatore radio e chi coordina; gli altri collegati al web non
sentono niente.

**Il pannello.** Per chi è in sala il pannello di Orion Voice è sempre aperto
sul lato destro della mappa: la sala ascolta e risponde per tutto il turno, e
chi parla deve vedersi senza aprire niente. La colonna degli eventi si apre
alla sua sinistra, e la mappa si stringe di conseguenza. Chi coordina da fuori
dalla sala ha invece la linguetta Orion Voice sotto quella degli eventi, e la
apre quando serve, al posto degli eventi. Sullo schermo del portatile il pannello si
può **ripiegare** con la doppia freccia in alto: resta una colonna stretta con
la sigla di ogni canale e la spia di chi parla, la voce continua a funzionare
e la mappa si allarga; la freccia opposta lo riapre. Sul telefono il centro
operativo si apre sempre con il pannello ripiegato.

**Attivare l'audio.** Il browser non fa suonare niente finché non si clicca
nella pagina: all'apertura compare una fascia gialla "Attiva Orion Voice"
e la linguetta, se c'è, resta gialla. Il primo clic
attiva l'ascolto; il pulsante della fascia chiede anche il permesso del
microfono, la prima volta, e fa sentire un tono di prova. Finché la fascia
gialla c'è la postazione non sente le squadre: è il primo errore da evitare.
Basta farlo una volta per browser: tornando al centro operativo da un'altra
pagina l'audio riparte da solo o, se il browser non lo permette, al primo clic
o tasto premuto in un punto qualsiasi della pagina.

**Le righe dei canali**: il pannello ne ha una per canale, il generale in cima, poi le
squadre nell'ordine della barra, poi i canali diretti. Ogni riga dice chi sta
parlando (con l'onda), oppure l'ultimo messaggio con ora e durata (un clic lo
riascolta), quanti telefoni della squadra hanno la voce accesa ("2/4") e
quanti messaggi nessuna postazione ha ancora ascoltato (il numero rosso). La
cuffia accende o spegne l'ascolto di quel canale su questa postazione: due
operatori si dividono così le squadre. Se un canale attivo non lo ascolta
nessuna postazione, la riga diventa arancione e lo scrive. Sotto ci sono
"Avviso a tutti", che arriva a tutti i telefoni in priorità alta, e la
cronologia dell'emergenza con il filtro per canale e per persona e la casella
di ricerca, che trova le parole nei testi trascritti e i nomi.

**Parlare.** Si tiene premuto PARLA sulla riga del canale e si parla dopo il
bip; si rilascia per mandare. Con la tastiera si tiene premuto F9 (o il tasto
scelto dall'amministratore nelle impostazioni), che parla sull'ultimo canale
usato con PARLA; all'inizio sul generale. I pedali e i pulsanti USB che si
presentano come un tasto si assegnano allo stesso tasto.
Il tasto funziona solo con la finestra di ORION davanti; se si cambia finestra
mentre lo si tiene premuto il messaggio si chiude lì. Se il canale è occupato
si sente un tono basso e compare chi sta parlando; la sala però può prendere
la parola anche a canale occupato, e chi parlava viene interrotto (il suo
messaggio resta salvato). Un messaggio dura al massimo un minuto: negli ultimi
dieci secondi il riquadro diventa arancione e si sente un bip al secondo.
"Avviso a tutti" va in priorità alta: passa davanti agli altri. In sala
si consiglia una cuffia con microfono: protegge la riservatezza e non fa
rientrare la voce nel microfono. Mentre la sala parla, quello che arriva
aspetta e si sente dopo.

**Ascoltare.** I messaggi si sentono uno alla volta, nell'ordine di arrivo;
alta priorità ed emergenza passano davanti. Il canale in coda lampeggia con
"in attesa, 8 s": un clic lo fa sentire subito. Un messaggio vale come
"riprodotto in sala" quando una postazione l'ha sentito, in diretta o dopo, e
chi ha parlato lo vede sul telefono. "Ricevuto" (o il tasto F8 per l'ultimo
messaggio ascoltato) è la conferma vera: dice al caposquadra che la sala ha
capito e può smettere di ripetere. I messaggi registrati senza rete arrivano
dopo con l'ora vera ("registrato alle 10:42"); quelli più vecchi di due minuti
non partono da soli, restano nella cronologia.

**La barra delle squadre** si accende quando qualcuno della squadra parla, con
il nome sotto la lettera, e mostra il numero di messaggi non ascoltati. Nel
menu della squadra ci sono il tasto grande "Parla ad Alfa" e gli ultimi
messaggi. Nella finestra dei membri, "Diretto" apre un canale solo fra la sala
e quella persona, per le cose da non dire a tutta la squadra; si chiude con la
crocetta sulla sua riga. Sulla mappa la lettera della squadra pulsa mentre
qualcuno parla.

**Nel diario della segnalazione** ogni messaggio di una squadra entra da solo
come nota ("Messaggio vocale da Alfa, 12 s"), legato alla segnalazione su cui
la squadra lavorava quando ha cominciato a parlare. Accanto alla nota c'è il
tasto per ascoltarla e la matita "Scrivi come nota", che prepara ora e autore
nel campo delle note: si scrive il contenuto in due parole. Dalla cronologia
del pannello un messaggio si sposta su un'altra segnalazione: resta
scritto in tutte e due.

**La trascrizione.** Se l'amministratore l'ha accesa, ogni messaggio viene
trascritto dal server qualche secondo dopo la fine, e il testo compare tra
virgolette sotto il messaggio nella cronologia, sotto la nota nel diario
della segnalazione, nella stampa e nel resoconto. È automatica e può
sbagliare nomi e numeri: per le cose importanti fa fede l'audio, che resta
sempre lì da ascoltare. Un messaggio senza voce, o con un attimo di rumore,
resta senza testo: il modello sul silenzio si inventerebbe frasi mai dette. Il testo si cerca dalla casella della cronologia e,
per le emergenze passate, dall'archivio. La casella **Testo** accanto alla
ricerca, e la voce "Mostra il testo trascritto" nelle impostazioni della sala
radio, lo nascondono su quella postazione. Il tasto ▶ di un messaggio che suona
diventa ⏸: lo mette in pausa e poi lo fa ripartire da dove era; ■ lo ferma.
Sotto il messaggio che suona, o che è in pausa, c'è una barra: trascinandola
si riascolta da quel punto.

**I tempi di arrivo.** Sotto un messaggio detto in diretta la cronologia dice in
quanto è arrivato, come nell'app: per i propri a quanti e in quanto ("arrivato a
4 su 6 · in 0,5 s"), per quelli degli altri "ti è arrivato in 0,4 s", in
arancione se è lento. Un clic sui propri apre chi l'ha ricevuto e chi l'ha
sentito; sugli altri divide il tempo fra il tratto di chi ha parlato e quello
verso questa postazione. La casella **Tempi** accanto alla ricerca, e la voce
"Mostra i tempi di arrivo" nelle impostazioni della sala radio, li nascondono su
quella postazione.

**L'SOS.** Chi è in una squadra manda un SOS dall'app tenendo premuto due
secondi il pulsante rosso, che trova in ogni schermata; funziona anche senza
Orion Voice e senza un'emergenza aperta. L'SOS apre una fascia rossa in cima a
tutte le postazioni, con un allarme che tace mentre suona la voce, se c'è. Su
una postazione "Ascolta" o "Silenzia" fermano l'allarme continuo: da lì resta un
richiamo ogni trenta secondi finché qualcuno non preme **Prendo in carico**. La
fascia mostra chi è, la squadra, da quanto ha chiesto aiuto, il telefono (se la
Segreteria è accesa) e "Sulla mappa". Premere "Prendo in carico" vuol dire
impegnarsi a seguirlo: finisce nel diario di sala con nome e ora, l'allarme si
ferma su tutte le postazioni e chi ha chiesto aiuto legge sul telefono "La sala
ha ricevuto", con il nome.

La fascia resta anche dopo, più scura e con il nome di chi segue l'SOS, finché
non è chiuso. Intanto il telefono continua a mandare la posizione: sulla mappa
del centro operativo il segno si sposta e un tratteggio mostra il percorso. Lo
chiude chi l'ha preso in carico, con "Chiudi l'SOS" e una nota facoltativa che va
nel diario di sala; alla chiusura il percorso si cancella.

Se il volontario dice che è stato un errore la fascia diventa grigia e l'allarme
si ferma, ma l'SOS resta aperto: la sala lo richiama e poi preme **Conferma e
chiudi**, oppure **Riapri l'SOS** se qualcosa non torna. Il telefono potrebbe
essere in mano a qualcun altro, per questo non basta l'annullo.

La squadra di chi chiede aiuto è avvisata subito. Se dopo trenta secondi nessuno
in sala l'ha preso in carico, l'SOS arriva anche ai coordinatori e ai
capisquadra, e il diario di sala lo scrive. Senza un'emergenza aperta arriva
subito anche a loro, e l'annullo di chi l'ha mandato basta a chiuderlo.

**Se Orion Voice non è collegata** il pannello lo dice in rosso e PARLA non
funziona: ORION riprova da solo, intanto si usa la radio. Per parlare serve
Chrome, Edge o Firefox recente; un browser più vecchio può solo ascoltare.

### La sala radio

![La sala radio mentre parla una squadra, con la prossima in coda](immagini/web/sr-ti-parla.png)

Chi fa la sala radio per tutto il turno ha una pagina sua, a schermo intero,
che risponde a due domande: chi mi sta parlando, e chi mi sentirà se premo.
Si apre dalla voce **Sala radio** del menu, subito sotto Centro operativo,
oppure dal centro operativo con il pulsante **Sala radio** in alto, accanto a
Funzioni e Rubrica, che la apre in una scheda sua; a emergenza aperta c'è anche
il quadratino con la freccia nella testata del pannello di Orion Voice. La voce
del menu e il pulsante ci sono sempre, anche senza emergenza, per chi fa la
sala: l'Operatore radio, il Coordinatore e l'Amministratore. Chi ha solo il
ruolo Operatore radio, o Operatore radio e Volontario, entrando nella web app
arriva direttamente in sala radio. Il pulsante in alto a destra
della pagina la mette a tutto schermo. È scura di serie, perché la sala sta spesso in penombra; dalle
impostazioni (il pulsante con i cursori) si passa al tema chiaro.

In alto c'è la striscia **TI PARLA**, che non si sposta mai. Quando qualcuno
parla diventa ambra e dice il canale, la squadra e il nome, e chi viene dopo
("Poi: Nina, Bravo"); per un SOS diventa rossa. In silenzio è grigia e dice
chi ha parlato per ultimo. Le trascrizioni non stanno qui: si leggono nello
storico.

Sotto ci sono due colonne. I **canali**: in cima il **Generale**, che si
tocca per tornarci da qualunque scelta ed è segnato quando non si è scelto
niente, poi una riga per squadra con quello che sta facendo ("Sul posto · via dei Mulini"), quanti telefoni hanno la voce
accesa, quanti messaggi nessuno ha ancora ascoltato e, in rosso con il
triangolo, quanti membri non sono raggiungibili (passandoci sopra si leggono
nomi e motivi: senza ORION Mobile, app non collegata da più di due minuti,
radio assente o in non disturbare, telefono in Non disturbare o silenzioso; la
stessa scritta compare sotto la persona); e le **persone**: in cima
i coordinatori, poi i capisquadra, poi i recenti, cioè le persone con cui la
sala ha aperto un canale diretto. Un clic su una squadra o una persona la
**sceglie**: a destra compare il suo riquadro-tasto, viola per le persone e
bianco per le squadre, con scritto "Tieni premuto qui per parlare solo ad
Alfa" e chi lo sentirà. Il riquadro parte dopo un terzo di secondo tenuto
premuto, così un clic di passaggio non apre il microfono; "Chiudi", fuori dal
riquadro, lascia la scelta. Scegliendo una persona si apre il canale diretto
con lei, che le compare sul telefono; "Chiudi il diretto" lo toglie.

Con il solo Generale acceso dalle impostazioni le squadre restano
nell'elenco, con quello che stanno facendo e quanti telefoni hanno la voce
accesa, ma non si scelgono: si parla a tutti con il tasto in fondo, e a una
persona sola con il suo diretto.

Sotto il riquadro c'è lo **storico** del canale scelto, o del Generale se non
c'è scelta: chi, ora, durata, la trascrizione se c'è, il tasto per
riascoltare e "Ricevuto". I messaggi della sala hanno il bordo viola.

In fondo, sempre, c'è il tasto blu **PARLA SUL GENERALE**: lo sentono tutti
(fuori dall'emergenza diventa il tasto del canale permanente, come si legge
più sotto).
La barra spaziatrice e il tasto PARLA delle postazioni (F9 o quello scelto
dall'amministratore, a cui si assegna anche il pedale) parlano sempre sul
Generale, qualunque sia la scelta: il canale non cambia mai da solo, e per
parlare a una squadra sola si usa il suo riquadro. "Avviso a tutti…" in alto
apre un riquadro a parte, lontano dai tasti di tutti i giorni.

La **rubrica**, dal pulsante in alto, elenca chi ha la voce accesa adesso,
con il ruolo, la squadra e se è collegato dall'app o dal web; in fondo,
raccolti, i non collegati. Si cerca per nome o squadra e un clic sceglie la
persona.

![Un SOS nella sala radio](immagini/web/sr-sos.png)

Un **SOS** apre una fascia rossa in alto con chi lo manda, la squadra, il
telefono, i tasti "Ascolta", "Silenzia" e "Prendo in carico". Sotto ci sono la
mappa, che segue la persona, e il **diario dell'SOS**: quando è partito, chi è
stato avvisato, chi l'ha preso in carico. Finché nessuno lo prende in carico la
coda si ferma: gli altri messaggi aspettano. Preso in carico, la fascia resta con
chi lo segue, e chi l'ha preso lo chiude da lì con "Chiudi l'SOS".

I messaggi si sentono **uno alla volta**. Nelle impostazioni si sceglie cosa
succede quando ne arriva uno mentre ne suona un altro: suona appena possibile
(di serie), suona solo quando nessuno sta parlando, oppure resta da ascoltare
e lo si suona a mano dallo storico. Un SOS suona sempre, davanti a tutto. Il
**suono è separato**: il Generale si sente pieno e al centro, squadre e
diretti più bassi e da un lato della cuffia, così si capisce da dove arriva la
voce prima di guardare lo schermo. Lato e volume si regolano nelle
impostazioni, e valgono per quel browser.

**Senza emergenza** la sala radio serve per i canali permanenti dei gruppi di
cui si fa parte. In testata si legge "Nessuna emergenza aperta · canali
permanenti". A sinistra ci sono i propri canali, in verde acqua, con quanti
membri sono collegati e quanti messaggi nessuno ha ancora ascoltato; al centro
i membri del canale scelto, collegati e no, con il loro stato (in ascolto, non
disturbare, assente) e se sono dall'app o dal web; a destra la durata dei
messaggi, il pulsante "Gestisci" per chi ne è responsabile o gestisce i canali,
e lo storico. Il tasto grande in fondo diventa verde acqua, **PARLA SU** e il
nome del canale, e dice quanti lo sentono subito; barra spaziatrice, tasto
PARLA e pedale parlano su quel canale. All'inizio è scelto il canale di casa.
I canali di cui non si fa parte non compaiono e non si sentono, nemmeno a chi
li gestisce. Chi non è in nessun canale trova la pagina vuota, con l'invito a
entrare in un canale da Canali radio; si accende da sola quando si apre
un'emergenza.

**Con l'emergenza aperta** la sala è quella descritta sopra; i propri canali
permanenti stanno sotto le squadre, nella fascia "I miei canali permanenti".
Si scelgono come una squadra e hanno il loro riquadro-tasto, verde acqua. I
loro messaggi hanno la priorità normale e aspettano dietro al traffico
dell'emergenza, e chi è in squadra non li sente finché l'emergenza è aperta.
Il centro operativo mostra solo i canali dell'emergenza. Una postazione web
non ha gli stati dell'app: con la sala radio aperta si sente tutto.

Due postazioni con la sala radio aperta sentono tutte e due tutto. Se nello
stesso browser sono aperti la sala radio e il centro operativo, il centro
operativo tace, per non sentire ogni messaggio due volte.

### I canali radio dei gruppi

Se l'amministratore ha acceso i **canali permanenti** (in Impostazioni, sotto
Orion Voice; spenti di serie), alcuni gruppi possono usare la radio anche fuori
dalle emergenze: cinofili, logistica, un presidio con la sua scadenza. Prima di
accenderli va scritto il trattamento nelle condizioni d'uso e nella valutazione
d'impatto. Dal menu, **Canali radio** apre la pagina per tutti: in cima il
proprio stato (in ascolto, non disturbare per un'ora, fino a stasera, fino a
domattina o finché non lo si toglie, assente), poi gli inviti da accettare o
rifiutare, poi i canali di cui si fa parte, con chi c'è e in che stato è,
**Fai casa** per scegliere quale canale è il tasto grande dell'app ed **Esci**,
che non chiede permesso: chi esce rientra solo con un nuovo invito.

Chi ha il permesso di gestire i canali (il coordinatore di serie) li crea con
un nome, quanti giorni tenere i messaggi (da 7 a 90, di serie 30) e, per un
evento, una scadenza; invita, ritira gli inviti, toglie persone, nomina i
responsabili e chiude i canali. Vede tutti i canali e chi c'è, ma non sente né
legge i messaggi di quelli di cui non fa parte, e nessun altro permesso, nemmeno
l'archivio, li apre. Il responsabile di un canale invita e toglie le persone nel
suo. Chi gestisce i canali e il responsabile possono anche spegnere la
trascrizione di un canale (**Spegni la trascrizione** nella sua scheda): il
server smette di trascriverlo e cancella i testi già fatti, l'audio resta;
riaccendendola si trascrivono di nuovo i messaggi ancora tenuti. Ogni invito,
ingresso, uscita, nomina e cambio della trascrizione finisce nel registro delle
operazioni. I messaggi si cancellano da soli, audio e trascrizione, alla fine
della durata del canale. Durante un'emergenza chi è in squadra ha i canali
permanenti in pausa: i loro messaggi restano da ascoltare dopo.

### I dispositivi radio

Un telefono Android può fare solo da radio, montato su un mezzo o fisso in sede,
senza che chi lo usa abbia una password. Dal menu, **Dispositivi radio** (con
Orion Voice acceso, per chi fa la sala, chi coordina e gli amministratori)
elenca i dispositivi con lo stato della radio, l'ultimo segnale e a chi sono
assegnati.

Li crea un amministratore: scrive un nome, per esempio "Mezzo 3", sceglie i
canali permanenti e, se vuole, a chi assegnarlo, poi preme **Crea e mostra il
codice**. La finestra mostra un QR e, sotto, un indirizzo e un codice di otto
caratteri. Sul telefono si apre Orion Mobile, si esce se c'è già un accesso e si
tocca **Accedi con un QR**; senza fotocamera si tocca **Dispositivo radio con un
codice** e si scrivono indirizzo e codice. Il codice vale dieci minuti e una
volta sola. Appena il telefono si collega la finestra si chiude da sola. Da quel
momento resta collegato: rinnova da solo l'accesso, anche dopo giorni senza
rete. Conviene mettere al telefono un PIN di blocco, perché chi lo ha in mano
sbloccato può ascoltare e parlare.

**Assegnato a** dice con chi lavora il dispositivo, e lo cambia chi fa la sala o
coordina. Assegnato a una squadra, durante l'emergenza usa il canale di quella
squadra. Assegnato a un volontario o a un esterno, segue la squadra in cui
quella persona si trova in quel momento e cambia canale con lei; se la persona
non è in nessuna squadra, la radio resta accesa senza canali d'emergenza. Un
esterno che può solo ascoltare lascia al dispositivo il solo ascolto.
L'assegnazione a un accesso temporaneo cade quando si chiude l'emergenza. La Sala
operativa non si può scegliere, perché parla dalla Sala radio.

Il dispositivo sente anche il canale generale e gli avvisi, parla col proprio
nome e riascolta le ultime 24 ore. Non vede interventi, mappe, posizioni,
documenti o avvisi, e non manda SOS: l'SOS deve dire chi ha bisogno d'aiuto,
quindi parte dal telefono della persona. Nella Sala radio i dispositivi stanno
in un gruppo a parte, non contano fra le persone e accanto alla squadra si vede
quanti sono accesi.

**Nuovo codice** serve a passare a un altro telefono: quello di prima funziona
finché il nuovo non si collega. **Scollega** spegne la radio in pochi secondi,
ed è la cosa da fare se il telefono si perde. **Elimina** toglie il dispositivo
e lascia i messaggi già detti. Se un dispositivo collegato non dà segnali per
trenta giorni, gli amministratori ricevono una notifica.

### La mappa

![I livelli della mappa](immagini/web/e04-livelli.png)

In basso a sinistra ci sono tre pulsanti. La **matita** disegna strade chiuse,
zone interdette, zone di pericolo e aree del piano. I **livelli** scelgono lo
sfondo (stradale o satellite) e cosa mostrare. La **lente** cerca
segnalazioni, squadre, indirizzi e coordinate.

Le strade chiuse sono linee rosse con il segnale di divieto, le zone interdette
sono rosse a quadretti, le zone di pericolo blu (alluvione), marroni (frana) o
arancioni. Le aree di attesa, accoglienza e ammassamento sono verdi e viola.
Cliccando un elemento si leggono i suoi dati e lo si modifica o toglie.

**Radar pioggia**, fra i livelli, mostra la pioggia vista dai radar della
Protezione Civile nazionale, con la scala dei colori in millimetri all'ora.
Il riquadro del radar, in basso accanto ai pulsanti della mappa, dice l'ora
dell'immagine. Il pulsante ▶ fa scorrere l'ultima
ora, un'immagine ogni cinque minuti, e mostra da dove arriva il temporale e
dove va; la barra accanto si trascina per fermarsi su un'ora. Il livello si
aggiorna da solo e, fermo sull'ultima immagine, la segue. Se compare "Radar
fermo alle…" il servizio non manda dati nuovi da più di mezz'ora: quello che
si vede è vecchio. Se compare "Solo l'ultima immagine" l'archivio delle ore
passate non risponde come dovrebbe: ORION mostra lo stesso la pioggia di
adesso, senza animazione, e riprova da solo ogni dieci minuti.

**Fulmini**, fra i livelli, mostra i fulmini caduti nella mezz'ora fino
all'immagine del radar: gialli i più recenti, arancioni quelli di pochi minuti
prima, grigi i più vecchi. Arrivano con una decina di minuti di ritardo e il
Dipartimento li tiene per poco tempo, quindi scorrendo l'ora più indietro
possono mancare: il riquadro lo dice. La neve non ha un livello suo: il radar
la vede come pioggia, di solito più debole del vero. I due livelli restano
accesi o spenti la volta dopo, su quel computer.

**Le squadre nelle zone interdette.** Quando il telefono di una squadra entra
in una zona interdetta, in sala compare l'avviso "Squadra … in zona
interdetta", con il suono degli avvisi urgenti, e il diario di sala lo annota.
Se nella zona c'è l'intervento della squadra l'avviso è senza allarme, perché
entrarci è il lavoro previsto. Lo stesso avviso, con una frase detta a voce, lo
riceve la squadra sul telefono, e già prima di entrare, avvicinandosi. Prima
di partire, inoltre, l'app avverte la squadra se la strada più diretta passa da
una strada chiusa o da una zona interdetta: il navigatore del telefono non le
conosce. Per questo vale la pena disegnare subito le strade chiuse sulla
mappa, anche quelle che sembrano ovvie.

Con i Percorsi sicuri accesi (Impostazioni, Funzioni sperimentali) il telefono
calcola una strada che le evita e, quando la squadra preme Naviga e sceglie il navigatore, la manda al
centro operativo. "Trova sulla mappa e mostra il percorso" disegna allora
quella: il riquadro dice quanto manca, quali zone evita (a puntini grigi la
strada più diretta), se ne attraversa qualcuna e da quale telefono è arrivata.
Con Google Maps è il percorso consigliato: il navigatore può sceglierne altri.
Se la squadra si allontana più di 200 metri la linea diventa tratteggiata e il
riquadro dice "fuori dal percorso". Finché la squadra non ha premuto Naviga il
percorso lo calcola il centro operativo, con le stesse strade e le stesse regole
dei telefoni, e il riquadro dice "Calcolato in sala". Se si disegna o si toglie
una chiusura si ricalcola da solo; se non resta nessuna strada libera il riquadro
lo scrive, con i nomi delle zone che bloccano. Quando arriva il percorso del
telefono prende il suo posto. Solo se i Percorsi sicuri sono spenti, se le strade
del territorio non ci sono ancora o se la squadra è fuori dal territorio si vede
la strada più diretta, che non tiene conto delle chiusure, e il riquadro lo
ricorda. Se la squadra usa Orion Maps, a ogni
ricalcolo la linea in sala si aggiorna. Il percorso si cancella quando la squadra
arriva, cambia segnalazione o l'emergenza si chiude.

### Chiamare i volontari

![La chiamata dei volontari](immagini/web/e06-chiamata.png)

"Volontari" apre il pannello della chiamata. Con "Chiama volontari" si sceglie
chi chiamare (tutti, i reperibili di oggi, chi ha un certo corso, oppure
persone scelte a mano), si scrive un messaggio breve e si decide come avvisare
(app, email o tutti e due). Le persone rispondono dal telefono: "Arrivo
subito", "Fra 30 minuti", "Non posso". Il pannello le divide in da chiamare a
voce, in attesa, in arrivo, in sede e non vengono. Chi arriva lo segna "È
arrivato"; chi si presenta senza chiamata si aggiunge con "È arrivato qualcuno
senza chiamata". Chiama chi apre le emergenze o organizza le attività.

Sotto il nome di chi non ha ancora risposto si legge se il suo telefono ha
ricevuto la chiamata, e a che ora: se non l'ha ricevuta conviene telefonare
subito. Un telefono che non si fa sentire da più di una settimana non conta come
raggiunto, e la persona finisce fra quelle da chiamare a voce. Chi entra in una
squadra non va più chiamato, anche se non aveva risposto.

Chi non risponde viene richiamato da solo una volta, a metà dell'attesa: con dieci
minuti, dopo cinque. Il richiamo arriva solo nell'app, non per email, e si può
togliere quando si prepara la chiamata. Scaduta l'attesa la persona passa fra
quelle da chiamare a voce, come sempre.

Quando la gente basta si preme **Siamo abbastanza**: chi non ha ancora risposto
riceve l'avviso di non partire, e un "Arrivo" toccato dopo non vale più. Chi aveva
già detto che arriva non riceve niente e resta in arrivo: se non serve, gli si
telefona. Per chiamare altre persone si fa una chiamata nuova.

Se l'associazione ha configurato Telegram, fra i modi di avviso c'è la spunta
**Anche su Telegram**, già messa: la chiamata a tutti va nel gruppo
dell'associazione con i tasti Arrivo, In ritardo e Non posso, quelle mirate
arrivano in privato a chi ha collegato Telegram. Il testo libero della chiamata
su Telegram non va mai: lì c'è solo il nome dell'emergenza e l'ora. Le risposte
date da Telegram compaiono nel pannello insieme alle altre; "In ritardo" da
Telegram vale mezz'ora. Con "Siamo abbastanza" i tasti spariscono dal messaggio del
gruppo. La stessa spunta c'è nell'apertura di un'emergenza
(non nelle simulazioni) e nella creazione di un'attività.

### Le funzioni di supporto

![Il tavolo delle funzioni](immagini/web/e07-funzioni.png)

Se il modulo è acceso, la sala lavora per funzioni (metodo Augustus). Dalla
scheda di una segnalazione, "Assegna a una funzione" dà un incarico con il
motivo. Il pannello "Funzioni" mostra per ogni sigla gli incarichi da fare e
chi ne fa parte: si prendono in carico, si annotano e si concludono con
l'esito. Concludere un incarico non chiude la segnalazione.

### Rubrica, situazione e accessi esterni

![La rubrica](immagini/web/e08-rubrica.png)

La **Rubrica** raccoglie i numeri utili, divisi per gruppi. Si cerca, si
aggiunge con "Nuovo contatto", si stampa per averla anche senza rete.

![Il punto di situazione](immagini/web/e12-situazione.png)

**Situazione** apre il punto di situazione da stampare o salvare in PDF:
numeri, segnalazioni aperte, squadre, funzioni, strade chiuse, ultime note del
diario. "Quadro della situazione" aggiunge in cima quello che chiede chi legge
da fuori: cosa succede, popolazione coinvolta, servizi interrotti, richieste
agli enti, recapiti del COC.

![Accesso esterno temporaneo](immagini/web/e09-accesso-esterno.png)

**Accesso esterno** (dal Menu) fa entrare chi non è del gruppo (Croce Rossa,
tecnico comunale) senza account: si scrive il nome, eventualmente ente,
squadra e funzione, e ORION mostra un QR da inquadrare. L'esterno vede solo
l'emergenza e gli interventi della sua squadra. Con la voce accesa sente il
canale della sua squadra da quando entra e ci parla, a meno di togliere la
casella "Può parlare sul canale voce della squadra". L'accesso finisce da solo
alla chiusura; nell'elenco sotto si rimostra il QR, si cambia persona o si
revoca.

**La qualifica.** A chi viene da fuori si può dare una qualifica, facoltativa:
Vigili del Fuoco, gruppo di protezione civile esterno, Polizia Locale, Polizia
di Stato, Carabinieri, soccorso sanitario 118, Croce Rossa Italiana, Soccorso
Alpino, Forze Armate o altro ente. Se l'esterno forma una squadra nuova, la
squadra prende la sua qualifica. Sulla mappa ogni squadra è un cerchio con la
lettera del suo nome radio, unica come il nome: quelle del gruppo sono
arancioni con il triangolo blu, quelle di fuori hanno il colore dell'ente,
un anello bianco e sotto un'etichetta con la sigla.

| Ente | Sigla | Colore |
|---|---|---|
| Vigili del Fuoco | VVF | rosso |
| Gruppo di protezione civile esterno | PC | giallo |
| Polizia Locale | PL | verde petrolio |
| Polizia di Stato | PS | blu |
| Carabinieri | CC | blu notte con anello rosso |
| Soccorso sanitario | 118 | magenta |
| Croce Rossa Italiana | CRI | bianco con scritta rossa |
| Soccorso Alpino | CNSAS | verde |
| Forze Armate | FA | verde militare |
| Altro ente | EN | marrone |

Nella barra delle squadre, nella scheda della segnalazione e sullo schermo a
parete la stessa etichetta sta davanti al nome della squadra. Le icone usano
solo sigle e colori: gli stemmi degli enti, e l'emblema della croce rossa,
sono protetti e non si riproducono.

### Se cade la rete

Se il server non risponde compare una fascia rossa: non si ricarica la pagina.
Si continua a lavorare, le operazioni restano in coda e partono da sole quando
il server torna. Se mancano solo le mappe da internet e l'associazione ha
caricato la cartografia del territorio, la mappa passa da sola al fondo
"Territorio (dal server)".

### Chiudere l'emergenza

![Chiudere l'emergenza](immagini/web/e10-chiudi-emergenza.png)

"Chiudi emergenza" chiede conferma ed elenca strade chiuse e zone interdette:
quelle spuntate restano sulla mappa anche dopo. Alla chiusura ORION salva un
backup, scrive il resoconto, chiude le squadre rimaste vuote, termina gli
accessi esterni e mostra il sigillo dello storico, da copiare e conservare.


## 5. La segreteria

![L'elenco dei fascicoli](immagini/web/20-segreteria.png)

In cima ci sono le scadenze da sistemare, sotto i fascicoli dei volontari con
il loro stato: Operativo (visita e corso base validi), Rinnovo visita, Corso
base mancante, Non operativo, Dati da inserire. Si cerca per nome.

![Il fascicolo di un volontario](immagini/web/21-fascicolo.png)

Cliccando una persona si apre il suo fascicolo: dati e "Modifica i dati",
tesserino con il QR e le stampe (tesserino da divisa, fascicolo in PDF, scheda
riassuntiva), poi visite, corsi, DPI e presenze. Ogni visita e corso ha
Rinnova, Modifica ed Elimina. "Tesserino perso? Rigenera il QR" rende inutile
quello vecchio.

![Registrare una visita](immagini/web/22-nuova-visita.png)

"Aggiungi" registra una visita o un corso: tipo, data, esito, certificato. La
scadenza si calcola da sola dal catalogo e si può cambiare.

![Più volontari insieme](immagini/web/23-selezione-multipla.png)

Per la visita collettiva o il corso fatto insieme si spuntano le persone
nell'elenco e si usa "Registra una visita" o "Registra un corso"; la spunta in
testa all'elenco seleziona tutti quelli che si vedono. Con le stesse spunte
"Stampa i fascicoli" prepara un PDF unico, e "Stampa i tesserini" un PDF con
i tesserini di tutti, in ordine di cognome. Le voci **Catalogo Corsi** e
**Catalogo Visite** del menu tengono i tipi con la loro validità.

Il PDF dei tesserini è grande quanto la tessera (CR80, 85,6 per 54 mm), con
una pagina per facciata, ed è fatto per le stampanti di tessere a 300 dpi
come le Evolis, le Zebra o le Fargo: si apre con un lettore PDF e si stampa a
dimensione reale, senza adattarlo alla pagina, in orizzontale e con il nastro
a colori. Se il tesserino ha anche il retro, la finestra chiede l'ordine delle
pagine: fronte e retro di seguito per le stampanti fronte-retro, oppure prima
tutti i fronti e poi tutti i retri per quelle a una facciata, con cui si
stampano le pagine dei fronti, si rimettono le tessere girate nel caricatore e
si stampano quelle dei retri. Conviene provare prima con due tessere, per
vedere in che verso vanno rimesse e se la stampante ne inverte l'ordine. Alla
fine la finestra dice chi è rimasto senza foto.


## 6. Il magazzino

Il magazzino tiene DPI, attrezzature e mezzi. Le giacenze non si scrivono a
mano: le calcola ORION dai movimenti. Consegna e Rientro sono di chi ha il
permesso di consegnare (il magazziniere); Inventario, Verbali e registro e
Impostazioni di chi gestisce il magazzino. Gli altri interni vedono Chi ha cosa
e Scade e manca.

### Semplice o avanzato

Il magazzino ha due modalità, che si scelgono in cima alle Impostazioni e
valgono per tutta l'associazione, anche nell'app. La **semplice** tiene
consegne, rientri, verbali, conferma dei DPI, inventario, scadenze e scorte. La
**avanzata** aggiunge tagliandi, manutenzioni e collaudi con i loro costi, i
libretti, i chilometri, le categorie e le etichette QR. Le installazioni nuove
partono dalla semplice; chi usava già ORION resta sulla avanzata.

Si passa dall'una all'altra quando si vuole. La modalità nasconde o mostra, non
cancella: un tagliando scritto nella avanzata resta visibile anche nella
semplice, con la sua scadenza, e tornando indietro si ritrova tutto.

### Consegna

![La consegna](immagini/web/30-consegna.png)

Tre passi. **A chi va**: si sceglie la persona (sotto compaiono le taglie che
ha già ricevuto). **Cosa**: si spuntano gli oggetti; per un DPI si tocca la
taglia e si dice quanti. La taglia della persona è segnata in verde ("Sua
taglia"), oppure in verde tratteggiato quella dedotta da un DPI simile.
**Fatto**: il riepilogo e "Registra la consegna". Il riquadro finale resta in
fondo allo schermo mentre si scorre. Se l'associazione usa il verbale, compare
la casella per prepararlo.

### Rientro

![Il rientro](immagini/web/31-rientro.png)

Si sceglie chi restituisce, si spunta cosa torna e quanto. Se di un materiale
a quantità ne torna meno, ORION chiede cosa ne è del resto: resta in carico, è
stato usato o è perso. Per i mezzi si possono scrivere i chilometri.

### Chi ha cosa, Scade e manca

![Chi ha cosa](immagini/web/32-chi-ha-cosa.png)

**Chi ha cosa** elenca per persona il materiale in carico, con la taglia e la
data. Si cerca per persona o oggetto.

![Scade e manca](immagini/web/33-scade-e-manca.png)

**Scade e manca** mostra revisioni, assicurazioni, manutenzioni e scadenze dei
DPI, in rosso quelle passate. **Sta finendo** elenca quello che in magazzino è
sceso sotto la sua scorta minima. **Fuori da tempo** dice chi ha ancora del
materiale, quanto e da quando: se lo stesso materiale è in mano a più persone,
c'è una riga per ognuna. Il pallino rosso sulla scheda dice che c'è qualcosa da
guardare.

### Inventario e scheda di un bene

![L'inventario](immagini/web/34-inventario.png)

L'**Inventario** ha in alto i DPI a taglie, uno per modello, con le quantità per
taglia e i pulsanti Carica (arriva una fornitura), Modifica ed Etichette. Sotto
ci sono attrezzature e mezzi. "Nuovo bene" e "Nuovo DPI a taglie" li creano. I
DPI proposti da ORION che il gruppo non usa si nascondono con "Non lo usiamo";
nella modalità semplice si vedono già solo quelli in uso, e gli altri si aprono
con "Mostra tutti i DPI proposti". Ogni riga dice dove si trova il bene e la sua
ubicazione, che si può anche cercare o scegliere dal filtro.

La **scorta minima** si scrive nella scheda di quello che si conta a quantità,
oppure nel DPI a taglie, e allora vale per ogni taglia; una taglia può averne
una sua. Sotto quel numero il bene porta il segno "Sta finendo" e compare in
Scade e manca e nel riepilogo via email. Vuota, non avvisa.

![La scheda di un bene](immagini/web/35-scheda-bene.png)

La **scheda** si apre cliccando un bene: dati, categoria, ubicazione,
matricola, codice dell'etichetta e scadenze, con ogni quanti mesi si
rinnovano. Sotto "Cosa vuoi farne" ci sono solo le azioni che hanno senso in
quel momento: Consegna questo se è in magazzino, Registra il rientro se lo ha
qualcuno, Tornato dall'officina o Ritrovato se era in riparazione o smarrito,
Carica per quello che si conta, e poi Manda in manutenzione, Segnala smarrito,
Dismetti e Stampa l'etichetta. Più in basso le manutenzioni, i libretti
collegati e la storia. Un bene non si cancella mai: si dismette.

Se la matricola o la targa è già di un altro bene, ORION lo dice e chiede se
salvare lo stesso.

### Etichette QR

![Le etichette](immagini/web/36-etichette.png)

"Etichette" stampa i QR dei beni, su foglio libero o su fogli adesivi A4, con
le copie, le posizioni da saltare e la correzione in millimetri. Il QR
inquadrato con il telefono apre la scheda del bene; se non si è entrati, prima
chiede l'accesso e poi torna al bene. Su Android la pagina propone "Apri
nell'app". Dalla scheda, "Consegna questo" apre la consegna con l'oggetto già
scelto.

### Verbali, registro e impostazioni

![Verbali e registro](immagini/web/37-verbali-registro.png)

**Verbali e registro** raccoglie i verbali di consegna e rientro (da stampare,
o con la foto del foglio firmato) e tutti i movimenti, con chi li ha fatti.

![Le impostazioni del magazzino](immagini/web/38-impostazioni-magazzino.png)

Nelle **Impostazioni** si sceglie la modalità e si decide se i mezzi scaduti
possono uscire, se chiedere la conferma dei DPI dall'app o dal profilo, quali
verbali proporre (separati per DPI e per attrezzature e mezzi) e dopo quanti
giorni segnalare il materiale fuori. Sotto si gestiscono le categorie (nella
avanzata), le ubicazioni e i propri avvisi via email.


## 7. Le squadre

![Le squadre](immagini/web/40-squadre.png)

L'elenco delle squadre con nome radio (Alfa, Bravo, Charlie...), descrizione,
membri e caposquadra con il telefono. Cliccando una squadra se ne vedono i
membri; il cestino la scioglie se non è impegnata.

![Nuova squadra](immagini/web/41-nuova-squadra.png)

"Nuova squadra": si sceglie il nome radio, si scrive la descrizione e si
aggiungono i volontari dall'elenco di sinistra. La stella accanto a un membro
lo nomina caposquadra. Una persona sta in una squadra sola. Le squadre le
compone chi può aprire le emergenze (coordinatore, amministratore o chi ha quel
permesso) e chi è nella squadra Sala operativa, come nell'app. Gli altri interni
le vedono: toccando una squadra leggono i membri, senza pulsanti per cambiarla.
La stessa regola vale quando si mette in una squadra un esterno temporaneo. Ogni
cambio resta nel registro. "Da dove viene"
dà alla squadra una qualifica (Vigili del Fuoco, Polizia Locale, gruppo di
protezione civile esterno...) quando non è del gruppo: in sala si distingue
dalle altre. La qualifica resta anche nello storico delle segnalazioni, dopo
che la squadra si è sciolta.


## 8. Il calendario

![Il calendario](immagini/web/50-calendario.png)

La griglia del mese con attività, emergenze, scadenze e reperibilità; i filtri
sopra accendono e spengono le categorie; sul telefono stanno dietro il pulsante
"Filtri", che dice quanti sono accesi. In cima una fascia ricorda le
convocazioni a cui rispondere. I pulsanti:

| Pulsante | Cosa fa |
|---|---|
| Segna un'assenza | I giorni in cui non ci sei: le chiamate generali non ti arrivano |
| Reperibilità | Mette le persone di turno (chi organizza) |
| Presenze | Il riepilogo dell'anno, scaricabile (chi organizza o gestisce l'anagrafica) |
| Nuova attività | Crea un'attività (chi organizza) |

![Nuova attività](immagini/web/51-nuova-attivita.png)

**Nuova attività** (o clic su un giorno): tipo, titolo, inizio e fine, luogo,
descrizione, allegati, responsabile. Un addestramento può valere come corso
del catalogo. La **convocazione** può essere per tutti gli interni, per alcuni
scelti, oppure aperta (aderisce chi vuole, fino ai posti). Si sceglie se
avvisare con l'app, con l'email o in nessuno dei due modi. Per addestramenti ed
esercitazioni c'è la **simulazione**: solo allertamento (si prova la chiamata)
o scenario in sala.

![La scheda di un'attività](immagini/web/52-scheda-attivita.png)

Cliccando un'attività si legge la scheda e si risponde **Partecipo** o **Non
partecipo**. Chi partecipa o conduce trova **Aggiungi al mio calendario**, che
apre il calendario del telefono o del computer con l'evento già scritto, e
**Apri in Google Calendar**. Fuori da ORION vanno solo titolo, orari, luogo e il
collegamento alla scheda. È una copia: se l'attività si sposta, viene annullata
o eliminata, l'avviso di ORION ricorda di correggerla a mano, e lo stesso fa la
pagina quando si passa da sì a no. Chi organizza vede le risposte, modifica, annulla, elimina e, a
fine attività, **chiude con i presenti**: le ore finiscono nel libretto di
ognuno, con l'attestato in PDF.

![Turno di reperibilità](immagini/web/53-reperibilita.png)

Il **turno di reperibilità** si fa scegliendo le persone e i giorni. In
emergenza la sala chiama con un clic i reperibili del giorno.

![Le presenze](immagini/web/54-presenze.png)

**Presenze** mostra per l'anno quante emergenze, attività e ore ha ciascuno, e
scarica il foglio di calcolo. Le presenze in emergenza le calcola ORION da sé,
dal tempo passato in squadra.


## 9. Le simulazioni

![La pagina Simulazioni](immagini/web/55-simulazioni.png)

È l'archivio degli scenari per addestramenti ed esercitazioni, preparati con
calma e usati quando servono. Sotto ci sono le simulazioni in programma e
quelle svolte.

![Nuovo scenario](immagini/web/56-nuovo-scenario.png)

**Nuovo scenario**: titolo, tipo, durata, la situazione di partenza per i
partecipanti e gli obiettivi. Poi si scrive il copione. "Pianifica" lo mette
nel calendario come attività.

![Il copione](immagini/web/57-copione.png)

Il **copione** è l'elenco degli eventi, su una mappa come quella della sala.
"Nuovo evento" chiede cosa succede (segnalazione, aggravamento, comunicazione
alla sala, imprevisto per una squadra, strada chiusa, zona) e quando esce: a un
certo minuto o a mano. Il copione si può scrivere anche in Excel ("Excel",
scarica il modello e ricarica il foglio) o copiare da un altro ("Copia da").

**Il giorno della simulazione** la sala si apre dalla scheda dell'attività con
"Apri la sala" (oppure al volo con "Simulazione" dal centro operativo). Tutto
funziona come in un'emergenza, ma con la fascia viola SIMULAZIONE ovunque. La
regia, dal pulsante "Regia", avvia lo scenario, fa uscire gli eventi e prende
nota. A sala chiusa, la scheda **Valutazione** del copione mostra i tempi della
sala e raccoglie il debriefing. Se arriva un'emergenza vera, "Emergenza reale"
ferma la simulazione e la apre subito.


## 10. I documenti

![I documenti del gruppo](immagini/web/60-documenti.png)

Il piano di protezione civile, le procedure, i libretti dei mezzi, i moduli e i
verbali, divisi in cartelle. Si cerca per titolo o contenuto; il titolo apre il
documento. Due segni dicono come si comporta: **In emergenza** (lo vedono anche
gli esterni durante l'emergenza) e **Sempre con me** (l'app lo tiene sul
telefono, leggibile senza rete).

![Caricare un documento](immagini/web/61-carica-documento.png)

Chi tiene l'archivio usa "Carica un documento": titolo, cartella, file (fino a
25 MB), chi lo vede (tutti gli interni o solo alcuni ruoli) e i due segni
detti sopra. "Gestisci" carica una versione nuova, modifica i dati o toglie il
documento. "Nuova cartella" ne aggiunge una.


## 11. Gli utenti

![La gestione degli utenti](immagini/web/70-utenti.png)

Le schede **Interni** ed **Esterni**, la ricerca e per ogni persona i ruoli, lo
stato, la data di creazione e l'ultimo accesso. Lo scudo verde accanto al nome
indica la verifica in due passaggi. I pulsanti sulla riga: modifica, sospendi
o riattiva, nuova password, azzera la verifica in due passaggi, elimina.
Sul telefono ogni persona è una riga corta con nome, nome utente e ruolo: toccandola
si aprono i dati e i pulsanti. Sospendere toglie l'accesso e lascia tutto; eliminare cancella i dati
personali e tiene solo il nome dove serve allo storico.

![Nuovo utente](immagini/web/72-nuovo-utente.png)

**Nuovo utente**: nome, cognome, email e ruoli. ORION crea il nome utente e il
invito, che si manda per email o si stampa sul foglio con il QR. L'email dice i passi
da fare con l'app e dal web; senza email la finestra mostra link, indirizzo e codice,
e "Copia" li prende tutti insieme per mandarli in un messaggio. Una nuova password
data dall'amministratore crea un invito nuovo e spegne quello di prima.
Per un esterno permanente (il referente dei Vigili del Fuoco che lavora spesso
con il gruppo, per esempio) compaiono anche l'ente e la qualifica; nella
colonna Ente dell'elenco c'è il suo bollino.
In fondo alla pagina **Importa da file** iscrive molti volontari da un foglio
Excel o CSV con le colonne Nome e Cognome (ed eventualmente Email, Telefono,
Codice fiscale).

![Ruoli e permessi](immagini/web/71-modifica-utente.png)

**Ruoli e permessi.** I ruoli sono pacchetti di permessi. Chi ha bisogno di un
solo compito riceve il permesso singolo in "Permessi in più", senza il ruolo
intero.

| Ruolo | Cosa può fare in più del volontario |
|---|---|
| Volontario | Centro operativo, rubrica, documenti, calendario, i propri dati |
| Coordinatore | Aprire e chiudere emergenze, archivio, piano sulla mappa, funzioni di supporto, organizzare attività, fare la sala radio, gestire i canali radio permanenti, vedere dall'app i tesserini dei volontari |
| Segreteria | Anagrafica e tesserini, visite mediche e corsi, vedere dall'app i tesserini dei volontari |
| Magazziniere | Gestire il magazzino, consegnare e far rientrare materiale |
| Operatore radio | Fare la sala radio in emergenza (tutti i canali, Generale e avvisi) senza essere nella squadra Sala operativa e senza aprire emergenze, e fuori dall'emergenza sui canali permanenti di cui fa parte; entrando nella web app arriva in sala radio. Per creare e gestire i canali permanenti gli si dà in più "Gestire i canali permanenti" |
| Amministratore | Tutto, più account, impostazioni, backup e aggiornamenti |
| Esterno | Solo l'emergenza in corso |

Il permesso di gestire l'archivio dei documenti non è in nessun ruolo tranne
l'amministratore: si dà a chi tiene l'archivio.


## 12. L'archivio delle emergenze

![L'archivio](immagini/web/79-archivio.png)

L'elenco mostra le emergenze chiuse, dalla più recente, con il periodo; i pulsanti
sopra passano alle simulazioni o a tutte, e quando sono tante compare la ricerca
per codice o nome. Toccandone una si vedono le segnalazioni con l'esito. **Stampa resoconto** prepara il riepilogo, **Stampa tutto**
aggiunge ogni segnalazione con diario e foto, **Scarica .txt** dà il testo.
**Foglio di calcolo** scarica le segnalazioni in un file CSV che Excel apre
così com'è: numero, tipo, titolo, indirizzo, coordinate, priorità, stato
finale, squadre, apertura, chiusura e numero di note. **Mappa (GeoJSON)**
scarica le segnalazioni con il loro punto e le strade chiuse e le zone
dell'emergenza, da aprire in QGIS. Sono i file da mandare alla Regione o alla
Prefettura; ogni scaricamento resta nel registro delle operazioni.
"Elimina per sempre", in fondo alla pagina, toglie l'emergenza per fare spazio: nello storico resta
scritto chi l'ha fatto, e se ne vanno anche i messaggi vocali.

Se il drone ha trasmesso, **Riprese del drone** ha una riga per drone, con
l'ora d'inizio e di fine del volo, i minuti registrati e il peso: "Rivedi" lo
apre nella pagina con la barra per tutto il volo, e sotto i pezzi da un minuto
si scaricano uno per uno. Visioni e scaricamenti finiscono nel registro delle
operazioni.

Se l'emergenza ha messaggi vocali, **Comunicazioni vocali** li elenca con
canale, autore, durata e conferme, e ognuno si ascolta o si scarica; anche le
note vocali del diario delle segnalazioni si ascoltano da lì. Ogni ascolto
finisce nel registro delle operazioni. Il resoconto ha una sezione con il
numero di messaggi per squadra e quelli legati alle segnalazioni, ma l'audio
non c'è: si scarica a parte, da qui.


## 13. Le funzioni di supporto

![Le funzioni di supporto](immagini/web/75-funzioni.png)

Le funzioni del piano comunale, dall'unità di coordinamento alla F9. ORION
parte con un elenco tipico, ma ogni comune ha il suo piano e le sue funzioni
possono avere numeri e nomi diversi: si adattano qui. **Modifica** cambia sigla,
nome e descrizione di una funzione (per esempio la F1 che diventa
"Volontariato"); le frecce la spostano su o giù nell'elenco; **Nuova funzione**
ne aggiunge una. Due funzioni non possono avere la stessa sigla. Quelle che il
piano non prevede si spengono con la casella "Accesa" e spariscono dalla sala.
Una funzione mai usata, per esempio aggiunta per errore, si toglie del tutto
con **Elimina** dentro Modifica; una che ha già avuto incarichi o note in
un'emergenza invece si può solo spegnere, perché gli incarichi del passato la
nominano ancora.

Il nome nuovo vale subito ovunque: nel pannello Funzioni del centro operativo,
negli incarichi, nel diario e nelle stampe, anche per le emergenze passate.
Conviene quindi sistemare le funzioni prima di un'emergenza, non durante. La
pagina si apre anche a modulo spento, dal menu (voce Funzioni, per chi ha il
permesso di organizzarle) o dal collegamento nelle Impostazioni: così le
funzioni si preparano prima di accenderlo.

Sotto ogni funzione si aggiungono i membri; la stella segna il referente.


## 14. Le impostazioni

![Le impostazioni](immagini/web/80-impostazioni.png)

Si fanno una volta, all'inizio. L'indice a sinistra (sul telefono la tendina in
alto) apre una sezione alla volta. Ogni modulo è una riga con il suo interruttore;
sotto, "Opzioni" o "Come funziona" aprono il resto. I moduli si accendono e
spengono subito; per il resto, appena
si cambia qualcosa compare in basso la barra con "Salva" e "Annulla", e
uscendo dalla pagina con modifiche non salvate ORION chiede conferma. In
ordine:

| Sezione | Cosa si decide |
|---|---|
| Moduli | Segreteria (con i blocchi su visita e corso), Magazzino, Funzioni di supporto, Attività e calendario, Orion Voice (con i canali durante le emergenze, il Generale e uno per squadra oppure solo il Generale, il tasto PARLA predefinito delle postazioni e la trascrizione: spenta, veloce, equilibrata o accurata) |
| QR sul tesserino (tra i moduli) | Accendere o spegnere i QR dei volontari, tenerli sempre attivi, e la pagina dell'associazione da aprire quando il QR non mostra i dati |
| App Android | Se l'app è a disposizione del personale |
| Nome e logo | Il nome dell'associazione e il logo |
| Tesserino | Distretto, ente, codice fiscale, logo; "Personalizza l'aspetto" apre il configuratore |
| Mappa | Il centro e lo zoom iniziali |
| Centro operativo | Dopo quanti minuti una segnalazione senza squadra diventa rossa |
| Bollettino di allerta | La Regione, il comune di riferimento e da che livello avvisare chi apre le emergenze |
| Posta | Il server della posta in uscita, con "Manda una prova" |
| Condizioni d'uso | Il testo da accettare e chi non l'ha ancora fatto |
| Livelli del piano | Zone di pericolo e aree importate da QGIS, cartografia per lavorare senza internet, territorio dei percorsi |
| Registro operazioni | Chi ha fatto cosa, con filtri |
| Funzioni sperimentali | Quello che è ancora in sviluppo, spento finché non lo si accende: Percorsi sicuri, Orion Maps, Corsi d'acqua, Drone (con il massimo di droni in onda insieme e le porte da aprire) e bot di Telegram |

![I moduli](immagini/web/81-impostazioni-moduli.png)

![Il tesserino e la mappa](immagini/web/82-impostazioni-tesserino.png)

![La posta](immagini/web/83-impostazioni-posta.png)

**Il QR fuori emergenza.** Chi inquadra il QR di un tesserino vede i dati del
volontario solo durante un'emergenza aperta, o con "Forza sempre attivo". Negli
altri momenti, e quando i QR sono spenti, il QR porta alla pagina indicata in
"Pagina da aprire quando il QR non mostra i dati": la pagina Facebook
dell'associazione, il suo sito, una pagina con i contatti. Deve essere un
indirizzo completo che comincia con https://. Se il campo è vuoto, il QR apre
una pagina con il nome dell'associazione e due righe su che cos'è ORION, senza
nessun dato del volontario.

**Il tesserino.** "Personalizza l'aspetto" apre il configuratore. In alto ci
sono i modelli pronti: Classico, Chiaro, Fascia laterale e Alta visibilità,
ognuno solo fronte oppure fronte e retro. Un clic porta il modello
nell'anteprima, con i testi già scelti, e da lì si può cambiare; i tesserini
escono così solo dopo "Salva". Il Classico si ridispone da solo se mancano il
QR, il codice fiscale o l'ente; gli altri hanno posizioni fisse e lasciano
vuoto quel posto. Nell'anteprima si
trascinano gli elementi, si cambiano misure, colori e testi, e l'anteprima è
disegnata come la stampa. Il retro è facoltativo: finché è vuoto il tesserino
ha una facciata sola. Scelto il QR, il codice fiscale, la scritta centrale, i
loghi o una bandiera, la spunta "Sul retro" lo sposta dietro, e da quel
momento ogni tesserino ha due pagine, prima il fronte e poi il retro; i
pulsanti Fronte e Retro sopra l'anteprima mostrano l'una o l'altra facciata.
Il codice fiscale sul retro, per esempio, lascia sul fronte il posto per un QR
più grande.

**La trascrizione di Orion Voice.** Si sceglie nel riquadro di Orion Voice e
si conferma con "Applica". Gira sul server dell'associazione, senza servizi
esterni; la prima volta il server scarica il modello, e la pagina mostra
l'avanzamento. "Veloce" (142 MB) va bene su quasi tutti i server, "Equilibrata"
(466 MB) sbaglia meno, "Accurata" (547 MB) è la migliore ma chiede circa un
giga e mezzo di memoria e un processore recente. Dopo i primi messaggi la
pagina dice quanti secondi di calcolo servono per ogni secondo di voce: sopra
uno, durante un'emergenza intensa i testi arrivano sempre più in ritardo, e
conviene un modello più veloce. Il parlato si sente comunque subito: la
trascrizione viene dopo e non rallenta la voce. Un modello per cui la memoria
del server non basta è segnato "non bastano" e non si può applicare; chi
gestisce il server può dargliene di più. Se un messaggio non viene trascritto
la pagina dice perché, e cambiando modello i messaggi rimasti indietro
nell'ultimo giorno si rifanno con quello nuovo.

**La posta.** Con Gmail serve una "password per le app", creata da
myaccount.google.com/apppasswords con la verifica in due passaggi attiva.
Host smtp.gmail.com, porta 465, SSL/TLS sì. "Manda una prova" prova prima di
salvare e, se non va, dice perché. Se si cambia host va riscritta anche la password:
quella salvata non si manda a un server diverso.

![Il bollettino di allerta](immagini/web/87-impostazioni-allerta.png)

**Il bollettino di allerta.** Finché la Regione è "Spento" ORION non lo legge.
Scelta la Regione, la zona d'allerta si ricava dal **comune di riferimento**
oppure, lasciando "Dal centro della mappa", dal punto in cui è centrata la
mappa; sotto la scelta ORION dice in che zona cade. "Avvisa chi apre le
emergenze" manda una notifica nell'app quando un bollettino nuovo porta la
zona a quel livello, oggi o domani. "Leggi il bollettino ora" salva la scelta,
scarica subito il bollettino e mostra cosa ha trovato. Ci sono tutte le
Regioni; per il Trentino-Alto Adige le due zone sono le due Province
autonome. Se il comune scelto è diviso fra due zone d'allerta (succede per
esempio a Perugia e a Cagliari), vale quella in cui cade il centro della
mappa, e la pagina lo scrive sotto la scelta.

![Condizioni d'uso](immagini/web/84-impostazioni-condizioni.png)

![Livelli del piano e cartografia](immagini/web/85-impostazioni-livelli.png)

**Livelli del piano.** Le zone si esportano da QGIS in GeoJSON (o KML) con
sistema EPSG:4326; ORION chiede cosa rappresentano e quale campo contiene nome
e livello. La **cartografia del territorio** è un file MBTiles a tasselli
raster (preparato con QGIS): con quella la mappa funziona anche senza internet.

**Funzioni sperimentali.** Sono l'ultima sezione. Qui stanno le funzioni
ancora in sviluppo: possono sbagliare e cambiare da una versione all'altra,
quindi si provano in esercitazione prima di contarci in emergenza. Spegnerle
non tocca il resto. Oggi ce ne sono cinque. Con i **Percorsi sicuri** il
telefono calcola la strada che evita chiusure e zone di pericolo e la passa a
Google Maps. **Orion Maps** aggiunge il navigatore dentro l'app, con le
indicazioni a voce: il volontario sceglie ogni volta fra Orion Maps e Google
Maps. Orion Maps funziona solo con i Percorsi sicuri accesi. I **Corsi
d'acqua** mostrano in sala il livello dei fiumi e sono descritti qui sotto. Il **Drone** porta
le riprese in diretta nel centro operativo e si spiega nel capitolo 4, "Il
drone"; il **bot di Telegram** è descritto qui sotto. Prima di accenderle si
aggiornano la valutazione d'impatto e l'informativa.

**I corsi d'acqua.** Acceso l'interruttore, ORION propone le stazioni di misura
di ARPAV vicine al comune del bollettino di allerta o, se manca, al centro della
mappa: prima quelle entro 15 km, un raggio che si può cambiare, poi quelle più
lontane sugli stessi fiumi, perché una piena arriva da monte. La quota aiuta a
capire quali stanno a monte. Si possono cercare altre stazioni per fiume o per
comune, e spostare il luogo con un clic sulla mappa. Nessuna stazione si accende
da sola: ORION mostra solo quelle spuntate, al massimo trenta.

ORION legge anche le stazioni a monte di quelle scelte, senza mostrarle, e
conserva tutte le misure per due anni, anche di una stazione poi tolta. Ogni
giorno controlla sullo storico se una stazione a monte avrebbe previsto meglio le
piene passate, e solo allora comincia a usarla. Servono almeno due piene diverse:
sotto ogni stazione c'è scritto a che punto è. Poche stazioni di pianura, su
Bacchiglione, Guà, Frassine, Chiampo, Alpone, Livenza e Monticano, partono già con quello che si è
visto a dicembre 2026. Da "Scarica lo storico" si ottiene un file CSV con codice
della stazione, istante, livello e portata.

Per ogni stazione si decidono il nome da mostrare in sala, le soglie di
attenzione e di allarme in metri, di quanti centimetri deve salire in un'ora per
avvisare, e se avvisare sempre, solo con un'emergenza aperta o mai. Le soglie
sono dell'associazione e vanno prese da una fonte seria, per esempio il piano
comunale di protezione civile, da scrivere in "Da dove vengono le soglie": chi
legge la scheda in sala la vede. Dove ARPAV o la Regione hanno soglie ufficiali,
ORION le mostra e le usa insieme alle vostre; in provincia di Belluno sono in
portata, e valgono solo quando ARPAV dà la portata. Delle tre soglie ufficiali
la prima conta come attenzione e la seconda come allarme. Se una stazione fa un
salto improbabile, qui resta scritto finché non si salvano di nuovo le stazioni:
lo zero dello strumento può essere cambiato, e le soglie vanno riviste.

**Il bot di Telegram.** Sta fra le Funzioni sperimentali, ed è facoltativo. Con
il telefono dell'associazione si crea il bot scrivendo `/newbot` a @BotFather,
si copia qui il codice che BotFather dà e si salva: ORION controlla il codice
con Telegram e gli dice dove mandare le risposte. Poi si aggiunge il bot al
gruppo dell'associazione, si preme **Codice per il gruppo** e si scrive nel
gruppo il comando che compare (`/collega` e il codice, valido dieci minuti e
una volta sola). La modalità privacy del bot resta accesa: legge solo i comandi
rivolti a lui, non le conversazioni. Nel gruppo arrivano l'apertura delle
emergenze, le chiamate a tutti e le attività aperte; in privato le chiamate
mirate e gli avvisi che ogni persona sceglie nel profilo. Non passano mai SOS,
voce, posizioni, foto o dati sanitari. Il riquadro dice il bot, il gruppo
collegato, quante persone hanno collegato il proprio account e l'ultimo errore;
se il bot viene tolto dal gruppo lo dice. **Scollega** toglie il collegamento
con Telegram e il codice del bot.

**Strade del territorio.** Con i Percorsi sicuri accesi, ORION scarica
una volta al mese da OpenStreetMap le strade della vostra zona e le dà ai
telefoni, che le usano per calcolare la strada che evita chiusure e zone di
pericolo. Il territorio è un cerchio di 30 km attorno al centro della mappa:
si può cambiare il raggio, fino a 40 km, oppure disegnare un poligono di al
massimo 5.000 km². La pagina dice quanto pesa sui telefoni prima di salvare.
Il primo scarico può durare mezz'ora e non parte con un'emergenza aperta; fino
alla fine restano le strade di prima. Se qualcosa non va gli amministratori
ricevono un avviso.

![Il registro delle operazioni](immagini/web/86-registro.png)


## 15. Il sistema

![Il sistema](immagini/web/90-sistema.png)

Se qualcosa nei backup non va, in cima c'è il riquadro **Da sistemare**: backup
del database fermi da più di due giorni, disco esterno non collegato o con
l'ultima copia più vecchia di una settimana, spazio sul server sotto il 10% o
sotto i 2 GB, chiave di recupero non ancora conservata a una settimana
dall'installazione, copia su Google Drive non riuscita. Gli stessi problemi
arrivano agli amministratori anche senza aprire la pagina: una notifica
nell'app e una email, una volta al giorno finché il problema resta. Risolto il
problema, l'avviso smette; se torna, riparte.

Sotto lo stato: ultimo backup, backup disponibili, spazio, copia dei file
e, se il server ha il disco esterno, l'ultima copia lì (gialla dopo una
settimana, rossa dopo due). Poi la versione e gli aggiornamenti: "Controlla
adesso" dice se c'è una versione nuova e la installa. L'aggiornamento lo fa il
server: la pagina mostra i suoi passi, e se chi gestisce il server ha chiesto
di approvarli resta in attesa finché non lo fa. Con un'emergenza aperta non
si aggiorna.

![La cifratura](immagini/web/91-sistema-cifratura.png)

**Cifratura.** Certificati, documenti, foto e backup sono cifrati con una
chiave che sta sul server. "Mostra la chiave di recupero" la fa vedere: va
stampata e conservata fuori dal server. Senza, se il server si rompe i dati
cifrati non si recuperano.

![L'integrità dello storico](immagini/web/92-sistema-integrita.png)

**Integrità dello storico.** Note, diario, registro e movimenti non si
cancellano e sono legati in una catena: "Verifica adesso" controlla che
nessuno li abbia toccati. Il **sigillo** è l'impronta della catena: si
scarica, si conserva fuori dal server e si confronta in seguito.

**Orion Voice.** Se il modulo è acceso, il riquadro dice quanti messaggi vocali ci
sono nell'emergenza in corso (o nell'ultima), il ritardo medio della voce,
quanti sono arrivati in differita perché registrati senza rete o finiti dopo
una caduta, e quanti telefoni e postazioni sono collegati. Sono i due numeri
che dicono se la voce funziona sul campo: un ritardo che resta sopra un
secondo e mezzo, o molti messaggi in differita, vogliono dire che la rete
della zona non regge e la radio va tenuta come canale principale.

**Notifiche Firebase.** Facoltative. Di base l'app riceve gli avvisi restando
in ascolto del server, con la notifica fissa "Avvisi attivi" sul telefono. Chi
vuole avvisi più puntuali, anche sui telefoni che chiudono le app da soli,
crea un progetto Firebase dell'associazione seguendo la guida del riquadro
(circa un quarto d'ora, una volta sola), carica `google-services.json` e la
chiave dell'account di servizio e preme **Attiva**. ORION controlla con
Google che la chiave funzioni prima di salvarla. Da lì i telefoni passano a
Firebase la prossima volta che si collegano; quelli senza Google Play restano
come prima. A Google non va il contenuto delle notifiche, solo un segnale
vuoto. Il riquadro dice quanti telefoni sono registrati e quando è partito
l'ultimo segnale; **Manda una prova al mio telefono** e **Spegni Firebase**
fanno quello che dicono. Spento Firebase, i telefoni tornano da soli al
collegamento di sempre.

**Copia su Google Drive.** Facoltativa, per chi non ha il disco esterno o
vuole una copia in più fuori dal server. Una volta sola, seguendo la guida del
riquadro (circa un quarto d'ora), si crea nel progetto Google Cloud
dell'associazione, anche quello di Firebase, un client OAuth di tipo
"Applicazione web" con l'indirizzo di ritorno che il riquadro mostra; si
copiano qui l'ID e il segreto del client, si salva e si preme **Collega**:
Google chiede di entrare con l'account dell'associazione e di dare il permesso.
La schermata di consenso del progetto va pubblicata ("In produzione"): lasciata
in prova, Google toglie l'accesso dopo sette giorni. ORION chiede solo il
permesso di vedere i file che crea lui, non il resto del Drive.

Da lì ORION copia nella cartella "ORION" seguita dal nome dell'associazione il
backup di ogni emergenza appena chiusa, uno al giorno fra quelli notturni e,
una volta alla settimana, un archivio dei documenti e delle foto caricati. Su
Drive va solo materiale già cifrato: per riaprirlo serve la chiave di recupero,
che su Drive non va mai. Tiene le ultime 14 copie del giorno e gli ultimi 8
archivi settimanali (i due numeri si cambiano nel riquadro) e cancella solo le
sue copie più vecchie; quelle delle emergenze restano tutte. Il riquadro dice
l'account collegato, l'ultima copia, lo spazio usato e l'ultimo errore.
**Copia adesso** copia subito l'ultimo backup; **Scollega** toglie l'accesso a
ORION presso Google, e le copie già fatte restano su Drive. Se Drive non
risponde il backup sul server si fa lo stesso, e la copia si ritenta al giro
dopo.

Per ripristinare da Drive, anche su un server nuovo: si scarica il backup dalla
cartella su Drive con il browser, lo si carica qui con "Carica un backup da un
file" e lo si ripristina; su un server nuovo prima si inserisce la chiave di
recupero nel riquadro della cifratura.

![I backup](immagini/web/93-sistema-backup.png)

**Backup.** Il server ne fa uno ogni notte e ORION uno a ogni chiusura
d'emergenza. "Fai un backup adesso", Scarica, Verifica, Ripristina. Il
ripristino chiede la password e la parola RIPRISTINA, e prima salva i dati
attuali. Dopo un ripristino tutti rifanno l'accesso, anche dall'app; password e
sospensioni tornano quelle del backup, quindi quelle cambiate dopo vanno rifatte. Se il server non ha il disco esterno, ogni tanto va scaricata una
copia e tenuta altrove.

**Registro.** In fondo alla pagina ci sono le ultime righe del registro di
ORION, per capire cosa non va senza entrare nel server: si filtrano per
modulo e per livello, si cercano, si scaricano in un file di testo. Chiavi,
codici e password escono mascherati. Per il drone, la posta e Google Drive
c'è il **debug**: acceso per un'ora o per quattro, quel modulo scrive anche i
dettagli (per il drone ogni domanda di MediaMTX con la risposta di ORION, per
la posta il dialogo con il server di posta senza password né testo dei
messaggi), poi si spegne da solo. Con la fonte **MediaMTX** si legge il
registro del server delle dirette del drone: è lì che si vede un collegamento
che arriva ma cade prima di chiedere a ORION, per esempio per un indirizzo
scritto male. Lo vede solo l'amministratore.

**Tornare a una versione precedente.** Se un aggiornamento dà problemi, nel
riquadro della versione c'è l'elenco delle versioni già usate, una per riga.
**Torna a questa** chiede la password e la parola TORNA. Di base i dati
restano quelli di adesso: si tolgono solo le parti del database aggiunte dalle
versioni successive, e la finestra dice quali. Con **Riporta anche i dati a
com'erano** si torna anche ai dati del momento dell'aggiornamento: quello che
è stato fatto dopo sparisce (resta nel backup fatto prima di tornare
indietro). Per tornare
avanti basta aggiornare di nuovo. Con un'emergenza aperta non si può.


## 16. Quando qualcosa non va

| Cosa succede | Cosa fare |
|---|---|
| La password non va | "Hai dimenticato la password?" o un link nuovo dall'amministratore |
| "Troppi tentativi sbagliati per questo account" | Aspettare il tempo indicato e riprovare con calma, o chiedere un link nuovo |
| La password nuova viene rifiutata | Il messaggio dice perché: meglio una frase o più parole che non stanno insieme |
| Il codice a sei cifre viene rifiutato | L'ora del telefono deve essere automatica; altrimenti un codice di riserva |
| La richiesta non arriva sul telefono | Aprire l'app ORION: compare da sola; "Manda di nuovo" ne fa partire un'altra |
| Telefono e codici di riserva persi | L'amministratore azzera la verifica dalla pagina Utenti |
| Una voce del menu non c'è | Non è del tuo ruolo, o il modulo è spento |
| Fascia rossa "Il server non risponde" | Non ricaricare: si lavora e la coda parte da sola |
| La mappa è grigia | Manca internet: si passa al fondo "Territorio (dal server)" se c'è |
| Una squadra non compare sulla mappa | Il telefono non ha la posizione "sempre" o la persona non è in squadra |
| Le email non partono | "Manda una prova" nelle impostazioni della posta dice il motivo |
| Creando un utente l'email "non è confermata" o "sta ancora partendo" | Il server di posta è lento a confermare (antispam, controllo dei link): di solito arriva lo stesso; il link per l'attivazione è comunque sullo schermo |
| Firebase non si attiva | Il messaggio dice quale file non va: i due file devono essere dello stesso progetto, e nel progetto deve esserci l'app `it.orion.app` |
| Google Drive dice "accesso scaduto o revocato" | Ricollegare dalla pagina Sistema; se succede ogni settimana, la schermata di consenso del progetto Google è rimasta "in prova" |
| Google Drive non torna dal consenso | L'indirizzo di ritorno nel client OAuth deve essere identico a quello che mostra il riquadro |
