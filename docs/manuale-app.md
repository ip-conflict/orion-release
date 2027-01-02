# Orion Mobile, l'app Android

Orion Mobile è il telefono in tasca di chi agisce: il volontario in squadra, il
magazziniere che consegna, la segreteria fuori sede. Parla con lo stesso
server del web e vede gli stessi dati. Per il lavoro in sala operativa c'è il
[manuale del web](manuale-web.md).

Le immagini vengono da un gruppo di prova, il "Gruppo Comunale di Protezione
Civile", con persone e dati inventati. Come sul web, ognuno vede solo le voci
del suo ruolo.


## 1. Installare ed entrare

L'app si installa dal Play Store, che poi la tiene aggiornata. Dal browser del
telefono, dopo l'accesso al web, ORION la propone con **Apri il Play Store**:
si tocca "Installa" e poi si apre.

**Chi l'aveva scaricata dal server dell'associazione** non riceve più gli
aggiornamenti da lì. Apre la pagina di ORION sul Play Store e tocca "Aggiorna":
dati e accesso restano. Chi ha una versione fino alla 1.7.0 non vede nessun avviso e
continua a usarla com'è finché non lo fa: conviene che l'associazione lo ricordi.

**Il primo accesso, tutto dal telefono.** Chi viene iscritto riceve un invito,
per email, in un messaggio o su un foglio. Dentro ci sono l'indirizzo
dell'associazione, un codice di dieci caratteri e un link con il suo QR: valgono
sette giorni e una volta sola, e basta usarne uno. Si installa l'app dal Play
Store, la si apre e si tocca **È la prima volta?**: si scrivono indirizzo e codice
come sono nell'invito, oppure si incolla il link o si inquadra il QR. Se l'app è
stata installata dal link dell'invito, l'indirizzo compare da solo e va solo
confermato. Chi invece apre il link sul telefono trova **Continua nell'app**.
Si continua solo se l'indirizzo mostrato è quello della propria associazione.
Poi si sceglie la password, si accettano le condizioni d'uso e si lascia acceso **Conferma gli
accessi da questo telefono** (per amministratori e segreteria sanitaria è
obbligatorio). Seguono i dieci **codici di riserva**, da salvare fuori dal
telefono con "Condividi o stampa", e la proposta dell'impronta.

![L'accesso](immagini/app/01-accesso.png)

Chi ha già un account scrive l'indirizzo della web app (lo stesso del
browser), il nome utente e la password. L'indirizzo non serve scriverlo: nel
profilo web, in **I miei dispositivi**, c'è il QR **Orion Mobile su un telefono
nuovo**. Dall'app si tocca **Accedi con un QR** e lo si inquadra; l'app mostra
l'indirizzo e chiede conferma, poi si entra come sempre. Inquadrato con la
fotocamera del telefono, lo stesso QR apre una pagina con **Apri in Orion
Mobile** e, se l'app non c'è, i passi per installarla. Se il telefono è collegato, la
verifica in due passaggi è solo l'impronta o il PIN; altrimenti si conferma da
un altro telefono collegato, con il codice a sei cifre o con un codice di
riserva. L'app ripropone il metodo usato l'ultima volta da quel telefono, e
**Usa un altro metodo** mostra gli altri. Chi la deve avere e non l'ha ancora tocca **Collega questo
telefono**. Subito dopo l'app propone di entrare la volta dopo con
l'**impronta**: conviene accettare, e la password non resta sul telefono.
Chi non la ricorda tocca **Password dimenticata?** e riceve per email il link per
sceglierne una nuova; senza email in ORION chiede un invito nuovo alla segreteria.
Dopo cinque password sbagliate di fila l'account si ferma per qualche minuto,
e il messaggio dice quanto aspettare.

Chi non è dell'associazione e ha ricevuto un QR dal centro operativo usa
**Accedi con un QR** e lo inquadra. Chi ha già ORION con la propria
associazione non deve uscire: in fondo alla home tocca **Entra in un altro
ORION** e inquadra il QR (oppure lo inquadra con la fotocamera del telefono e
tocca «Apri nell'app»). L'app chiede conferma ed entra come esterno; il
proprio ORION resta in pausa (i suoi avvisi non arrivano finché non si torna)
e la home lo ricorda con **Torna al tuo ORION**. Quando l'emergenza dell'altro
centro operativo si chiude, o l'accesso viene revocato, l'app torna da sola
nel proprio ORION, con l'impronta e le azioni rimaste in coda come prima.

Poi l'app chiede i permessi, uno alla volta: le **notifiche** (per sapere quando
si viene chiamati o mandati su un intervento), la **fotocamera** (foto e
documenti) e la **posizione**, da concedere come "Consenti sempre": così la
sala vede la squadra anche con il telefono in tasca.


## 2. La schermata principale

![La schermata principale](immagini/app/02-home.png)

In alto il nome dell'associazione e il saluto; il pulsante tondo aggiorna e la
campanella apre le notifiche, con il numero di quelle da leggere. Le voci sono
divise in tre gruppi, e ognuno vede solo quelle che gli spettano.

**Adesso** c'è solo quando serve e raccoglie quello che conta in quel momento:
gli incarichi della propria funzione, la radio, il drone, la
regia di una simulazione. **Per te** sono le cose personali, sempre al loro
posto. **Gestione** raccoglie gli strumenti di chi organizza, divisi per area:
Squadre e radio, Magazzino, Volontari. Chi ha una sola area trova i suoi
strumenti direttamente in home; chi ne ha più di una, come un coordinatore che
segue anche il magazzino, vede una riga per area che apre la pagina con i suoi
strumenti, e un'area con un solo strumento porta dritta lì.

| Gruppo | Voce | Cosa contiene | Chi la vede |
|---|---|---|---|
| Adesso | Le mie attività | Gli incarichi della propria funzione di supporto | Chi è in una funzione, durante l'emergenza |
| Adesso | Radio | La radio (Orion Voice): canale di casa, stato, messaggi da ascoltare | Chi ha la radio, in emergenza o con i canali permanenti |
| Adesso | Drone | Le riprese in diretta | Chi è in squadra o coordina, a emergenza aperta |
| Adesso | Regia: osservazioni | Gli appunti della regia in una simulazione | La regia, a sala aperta |
| Per te | I miei dati | Tesserino, DPI in carico, visite, corsi, profilo | Tutti gli interni |
| Per te | Calendario | Attività, convocazioni, presenze, assenze | Tutti gli interni |
| Per te | Documenti | Piano, procedure, libretti | Tutti |
| Per te | Mappa | Zone del piano, strade chiuse, radar della pioggia | Tutti |
| Squadre e radio | Squadre | Comporre, nominare il caposquadra, sciogliere | Coordinatori, amministratori e squadra Sala operativa |
| Squadre e radio | Canali radio | I canali permanenti: inviti, responsabili, chiusura | Chi gestisce i canali radio |
| Magazzino | Consegna materiale | Consegna a una persona | Chi consegna |
| Magazzino | Rientro materiale | Il materiale che torna in magazzino | Chi consegna |
| Magazzino | Magazzino | Inventario, scadenze, chi ha cosa, registro | Chi gestisce il magazzino |
| Volontari | Segreteria | Scadenze, fascicoli, visite e corsi | Chi gestisce visite e corsi |
| Volontari | Iscrivi un volontario | Il QR per attivare una persona nuova | Chi gestisce l'anagrafica |
| Volontari | Tesserini dei volontari | Il tesserino di un altro volontario | Coordinatori, segreteria e amministratori |

In fondo, **Entra in un altro ORION** e **Esci**, che esce dall'app e ferma
gli avvisi; sul telefono collegato come chiave restano solo le richieste di
conferma dell'accesso.

Sotto le voci, un riquadro segnala quello che va sistemato: per esempio la
posizione non concessa "sempre", o gli avvisi da attivare. Toccandolo si arriva
dove si sistema.


## 3. L'emergenza

![La schermata principale durante un'emergenza](immagini/app/03-home-emergenza.png)

L'emergenza compare a chi è in una squadra e a chi coordina. In cima c'è la fascia rossa con
il codice; sotto, il riquadro dell'intervento della propria squadra, con
"Apri l'intervento".

![L'intervento](immagini/app/04-intervento.png)

La schermata dell'intervento dice tutto quello che serve sul posto: priorità,
stato e tipo (allagamento, albero, frana...), titolo e descrizione, l'indirizzo, chi
ha chiamato con **Chiama**, i rischi, il pulsante grande **Naviga** (apre il
navigatore) e il diario. **Scatta** e **Galleria** aggiungono foto; **Sposta qui** corregge il
punto sulla mappa con la posizione del telefono. In fondo si scrive nel
diario. Note e foto partono anche senza rete: restano in coda e arrivano
appena torna il campo. Se sul telefono entra un'altra persona, quelle in coda
aspettano una settimana che rientri chi le ha fatte, poi si cancellano.

Sotto l'indirizzo ci sono quattro pulsanti grandi: **Partiti**, **Sul posto**,
**Concluso**, **Rientrati**. È acceso solo il passo successivo, così un tocco
per sbaglio non salta avanti; quelli già fatti hanno la spunta. La sala vede
subito a che punto è la squadra, e nel diario compare "Alfa sul posto, 14:32".
Senza rete il tocco va in coda come le note, il pulsante mostra la clessidra e
quando torna il campo arriva con l'ora in cui lo si è toccato, non con quella
dell'arrivo. "Concluso" vuol dire che la squadra ha finito: la segnalazione la
chiude la sala.

![In attesa di un intervento](immagini/app/05-in-attesa.png)

Quando la squadra è libera la schermata lo dice e aspetta. L'assegnazione
arriva con una notifica.

**La posizione.** Mentre si è in squadra l'app manda la posizione alla sala.
Se c'è un caposquadra la manda il suo telefono; se tace per qualche minuto
subentra quello di un altro membro. Smette da sola uscendo dalla squadra o alla
chiusura dell'emergenza.

![L'avviso prima di aprire il navigatore](immagini/app/35-avviso-percorso.png)

**Strade chiuse e zone interdette.** Il navigatore del telefono non sa quali
strade ha chiuso la sala. Per questo **Naviga**, prima di aprirlo, controlla
se la strada più diretta passa da una strada chiusa o da una zona interdetta:
se sì lo dice, e si parte sapendo dove cambiare strada. Il controllo si fa
solo se sulla mappa dell'emergenza c'è almeno una strada chiusa o una zona
interdetta, e chiede il percorso allo stesso servizio che usa la mappa della
sala (OSRM), con le sole coordinate di partenza e di arrivo. Senza rete o
senza la posizione del telefono lo dice e apre il navigatore.

**Percorsi sicuri.** Se l'associazione ha acceso questa funzione, ancora
sperimentale, il telefono fa di più: scarica con il Wi-Fi le strade del
territorio (pochi MB, una volta al mese) e quando si preme **Naviga** calcola
da solo, anche senza rete, una strada che non passa dalle strade chiuse e dalle
zone interdette, ed evita le zone di pericolo finché c'è un'alternativa. Se non
ci sono chiusure lungo la strada, e Orion Maps è spento, si apre subito Google
Maps. Altrimenti compare la mappa con il percorso in blu e, a puntini grigi, la
strada più diretta, con quello che si evita e i minuti in più. **Google Maps**
parte con le tappe che servono a tenerlo su quella strada; resta un'app a parte
e può proporne altre, quindi i cartelli e le indicazioni della sala vengono
prima. Serve Google Maps sul telefono: gli altri navigatori ricevono solo la
destinazione.

Se si passa solo da una zona di pericolo l'avviso è giallo; se l'intervento è
dentro una zona interdetta è rosso, e il percorso ci entra solo alla fine. Se
ogni strada è chiusa l'app lo dice, con i nomi delle chiusure: prima di partire
si sente la sala. "Percorso non controllato" vuol dire che mancano le strade
sul telefono, la posizione o le chiusure: le strade si possono scaricare
subito, anche con i dati del telefono. L'app conosce solo le chiusure disegnate
dalla sala: una strada che risulta libera può essere bloccata da qualcosa che
nessuno ha ancora segnalato.

Scegliendo il navigatore per l'intervento della propria squadra, il percorso
arriva alla sala, che lo vede sulla mappa finché la squadra è in viaggio.

**Orion Maps.** È il navigatore dentro l'app, anche questo sperimentale. Se
l'associazione l'ha acceso, dopo **Naviga** ci sono sempre due pulsanti:
**Orion Maps** sopra e **Google Maps** sotto. Se il primo è grigio, la riga
accanto dice perché: mancano le strade sul telefono, la posizione o il percorso
non è controllato.

Durante la guida in cima c'è la prossima svolta con la distanza e la via, e
sotto il tempo, i chilometri che mancano e l'ora di arrivo. La linea blu sulla mappa
è solo la strada ancora da fare: quella già percorsa sparisce. Le indicazioni si
sentono anche con lo schermo spento o con un'altra schermata aperta: la
notifica resta finché la guida è accesa e una fascia in alto riporta alla mappa.
Il pulsante dell'altoparlante toglie e rimette la voce, sul telefono e in auto. La
scelta resta anche per i percorsi successivi, finché non lo si tocca di nuovo; con
la voce spenta anche gli avvisi della guida si leggono solo a schermo. **Google
Maps** passa al navigatore di Google da dove si è, **Ferma** chiude la guida.

Se si sbaglia strada ORION ricalcola da solo, senza rete. Se la sala chiude una
strada che si ha davanti lo dice a voce, cerca un altro percorso e la testata
diventa marrone fino alla prima svolta nuova; il percorso nuovo arriva anche
alla sala. Se non resta nessuna strada libera la testata è rossa: ci si ferma
appena possibile e si sente la sala. Le chiusure nuove arrivano solo con la
rete: senza, la guida conosce quelle che aveva alla partenza.

**In auto.** Per ora Android Auto c'è solo nella versione di prova dell'app: collegando
il telefono, Orion compare fra le app dello schermo dell'auto. Si vedono la mappa con
chiusure e zone e il pulsante del proprio intervento, con indirizzo, priorità e **Naviga**; la
guida di Orion Maps mostra svolte e ora di arrivo sullo schermo e continua sul
telefono quando si stacca. Prima si entra in ORION dal telefono, da fermi. L'SOS
si manda dal telefono.

Con l'app presa da Google Play, se si chiede all'assistente vocale o a un'altra app di
navigare con Orion, si apre il percorso verso quel posto, purché sia nel territorio
della propria associazione.

La radio viene prima della guida: mentre si parla o si ascolta un messaggio, o
durante un SOS, la guida tace e riprende dopo. Gli avvisi delle zone interdette
restano quelli descritti qui sotto.

La guida non sa del traffico, dei limiti di peso e di altezza che mancano su
OpenStreetMap, né delle chiusure che nessuno ha disegnato. Valgono sempre i
cartelli e le indicazioni della sala, e il telefono lo guarda chi non guida. Se
la guida si ferma per un errore lo dice, e si continua con Google Maps.

Durante il viaggio, mentre la posizione è condivisa, il telefono avvisa da sé:
con una vibrazione e una frase detta a voce quando ci si avvicina (cento metri
da una zona interdetta, ottanta da una strada chiusa che si ha davanti), con un
allarme che suona anche col telefono in silenzioso quando si entra in una zona
interdetta. La sala riceve lo stesso avviso. Se nella zona c'è l'intervento
della squadra entrarci è il lavoro previsto: l'avviso è calmo, senza allarme,
e non si avvisa avvicinandosi. Lo stesso per una strada chiusa su cui si trova
l'intervento. Le zone restano sul telefono, così gli avvisi arrivano anche
dove manca la rete. Le notifiche hanno due voci nelle impostazioni del
telefono, "Strade chiuse e zone vicine" e "Ingresso in zona interdetta": si
possono silenziare, ma in emergenza conviene di no.

![La sala dal telefono](immagini/app/19-sala.png)

**Chi è in sala** (squadra Sala operativa) e chi apre le emergenze (coordinatore e
amministratore, anche fuori dalla sala) trova nel riquadro dell'emergenza, nella
schermata principale, il pulsante **Sala operativa**, anche in simulazione. Se
la sua squadra ha un intervento assegnato, sopra c'è anche **Apri il mio
intervento**, che porta alla schermata della squadra con stato, foto e
posizione. Gli avvisi della sala aprono la sala, quelli sull'intervento aprono
il proprio intervento. Gli altri volontari il pulsante della sala non lo hanno.

Dalla sala si vedono tutte le segnalazioni aperte, si aprono, si legge il
diario e si scrivono note. In cima tre numeri: le aperte, quelle da
assegnare e quelle senza squadra da più dei minuti critici della sala. Sotto
l'elenco ci sono le squadre con il loro impegno e lo stato (partita, sul
posto...); toccando una squadra impegnata si apre la sua segnalazione. Le
squadre che vengono da fuori hanno davanti la sigla della loro qualifica
("VVF Bravo", "PL Charlie").

**Volontari.** Con un'emergenza aperta, in cima alla sala c'è la voce
**Volontari**: chi è da chiamare a voce, chi non ha ancora risposto e se il suo
telefono ha ricevuto la chiamata, chi arriva e a che ora, chi è in sede. Accanto
a ogni nome ci sono **Telefona**, per chi può vedere i numeri, e i tasti per segnare che cosa ha
detto. Chi apre le emergenze trova anche **Chiama volontari**, **Richiama chi non
ha risposto** e **Siamo abbastanza**, che avvisa di non partire chi non ha ancora
risposto.

**Squadre.** Il coordinatore, l'amministratore e chi è nella squadra Sala operativa
trovano in Gestione la voce **Squadre**, con un'emergenza aperta e anche
fuori. Toccando una squadra se ne vedono i membri: **Capo** nomina il
caposquadra, **Togli** fa uscire una persona, e sotto si cerca per nome fra chi
è senza squadra e si tocca **Aggiungi**. **Sciogli la squadra** si può solo
quando è libera dall'intervento. **Nuova squadra** chiede il nome radio, fra
quelli liberi, e una descrizione facoltativa. Senza rete le squadre si vedono
come all'ultima lettura ma i comandi sono spenti: cambiare le squadre senza
che la sala lo veda farebbe confusione.

![Le mie attività](immagini/app/20-mie-attivita.png)

**Le mie attività** è per chi fa parte di una funzione di supporto. Ogni
incarico dice perché è stato dato e dove: **Prendo in carico**, **Nota** (scrive
nel diario con la sigla della funzione) e **Concludi** con l'esito. Qui serve la
rete.


### La radio (Orion Voice)

![Orion Voice](immagini/app/30-voce.png)

Se l'associazione ha acceso Orion Voice, durante un'emergenza chi è in squadra
parla con la squadra e con la sala come con la radio. La schermata è fatta
come la sala radio del web, così chi usa tutte e due non impara due cose.

In cima c'è una **striscia sola**: a riposo dice se la voce è collegata, il
proprio stato e chi ha parlato per ultimo ("Collegata · In ascolto · ultimo
Sala 16:07"); diventa arancione con il canale e il nome di chi si sta
ascoltando, verde con i secondi mentre si parla, color sabbia quando manca la
rete. Toccandola a riposo si cambia il proprio stato.

Sotto c'è il **canale selezionato**, grande al centro ("BRAVO", con accanto
"1 di 3"), con una freccia a sinistra e una a destra e dei puntini colorati sotto,
uno per canale. I canali sono in quest'ordine: la propria squadra, il
**Generale** (blu), **Sala** (viola) se la sala ha aperto il canale diretto solo
con la persona, poi i canali permanenti. Le frecce spostano di un canale alla
volta, si fermano al primo e all'ultimo e non funzionano mentre si parla; a ogni
cambio il telefono dice il nome del canale ad alta voce, così si sa dove si
parlerà anche con il telefono in tasca. Il canale non cambia mai da solo, e
fuori dalla propria squadra compare **Torna a Bravo**. Se la sala chiude il
canale su cui si è, il telefono torna da solo alla squadra e lo dice ("Canale
chiuso: ora sei su Bravo").

Nel riquadro del canale, sotto il nome, c'è quanti ricevono in diretta, per
esempio "4 su 6 ricevono in diretta": sono le persone che sentono subito un
messaggio detto adesso, senza contare sé stessi. Toccandolo si apre l'elenco di
chi è nel canale, ognuno con il suo stato: riceve in diretta, Non disturbare
(sente dopo), Assente, in squadra durante l'emergenza (i canali permanenti sono
in pausa), oppure non collegato. Sul Generale e sui diretti si contano solo i
collegati, perché lì non c'è un elenco di membri. Il numero si aggiorna da solo
ogni venti secondi e a ogni tocco.

![Sul Generale, con le frecce](immagini/app/31b-voce-sala.png)

In fondo c'è il **tasto grande**, del colore del canale selezionato: ardesia la
squadra ("PARLA A BRAVO · Ti sentono la squadra e la sala"), blu il Generale
("PARLA SUL GENERALE · Ti sentono tutti"), viola la sala ("PARLA ALLA SALA · Ti
sente solo la sala"), verde acqua i canali permanenti. Il tasto grande, il
tasto laterale dei telefoni da lavoro, il pulsante Bluetooth e quello
dell'auricolare parlano tutti sul canale selezionato. Sul Generale parlano la
sala, chi coordina e i capisquadra: il volontario lo può selezionare per
ascoltare e rileggere, e il tasto dice "SOLO ASCOLTO".

Se l'associazione ha scelto il solo Generale, il canale della squadra non c'è:
il tasto grande è "PARLA SUL GENERALE", lo sentono tutti, e i tasti fisici
parlano lì. Se la scelta cambia durante l'emergenza il telefono lo annuncia
("Ora sei in Generale") e passa da solo al canale nuovo.

Prima di ogni messaggio si sente un segnale breve, diverso per la squadra
(un bip), per il Generale e gli avvisi (due note che salgono) e per la sala
(due bip uguali): con il telefono in tasca si capisce da dove arriva la voce
prima che cominci.

Un tocco su un messaggio, in qualunque punto della bolla, lo riascolta;
tenendolo premuto lo riascolta più veloce. Mentre suona, un altro tocco lo
mette in pausa e il successivo lo fa ripartire da dove era; il quadrato nella
barra in basso lo ferma. Sotto il messaggio che suona, o che è in pausa, c'è
una barra con il tempo: trascinandola si riascolta da quel punto, come nelle
app di messaggi. Se l'associazione ha acceso la
trascrizione, sotto ogni messaggio compare anche il testo, tra virgolette: è
automatico e può sbagliare, l'audio resta da ascoltare. Chi non lo vuole
vedere spegne **Mostra il testo dei messaggi** nelle impostazioni di Orion
Voice; nei canali permanenti il responsabile può spegnere la trascrizione per
tutti. La lente accanto a
"MESSAGGI DI BRAVO" apre la ricerca nei testi e nei nomi. I messaggi stanno nell'ordine in cui sono stati
detti, anche quelli registrati senza rete e arrivati dopo. Anche i propri si
riascoltano con un tocco, e dicono a che punto sono: in invio, consegnato,
sentito dalla sala, ricevuto da chi ha confermato.

Sotto i messaggi detti in diretta c'è anche quanto ci hanno messo ad arrivare.
Sotto i propri compare per esempio "arrivato a 4 su 6 · in 0,5 s": toccandolo si
apre l'elenco di chi è nel canale, con un pallino verde per chi l'ha sentito
(in diretta o dopo, con l'ora dei riascolti), arancione per chi l'ha ricevuto ma
non l'ha ancora ascoltato e grigio per chi non l'ha avuto, con il motivo (Non
disturbare, Assente, non collegato). Sotto i messaggi degli altri compare "ti è
arrivato in 0,4 s", in verde, o in arancione quando è lento; toccandolo il tempo
si divide in due tratti, da chi ha parlato al server e dal server al proprio
telefono, ognuno con il suo valore solito, così si vede subito se la rete lenta
è la propria o quella dell'altro. La frase che lo dice compare solo quando un
tratto è lento, cioè oltre un secondo e mezzo o molto oltre il solito di quella
persona. Nell'elenco del canale, accanto a chi riceve in diretta, c'è il suo
tempo solito ("di solito 0,3 s"). I tempi li misura il server, l'unico orologio
comune a tutti i telefoni: il tratto di chi parla è metà del suo ping più il
ritardo con cui è arrivata la fine del parlato, quello verso chi ascolta è metà
del giro fra il primo pacchetto mandato e la conferma del telefono. Valgono solo
per i messaggi andati in diretta fino alla fine. Chi non li vuole vedere spegne
**Statistiche di ricezione** nelle impostazioni di Orion Voice; il telefono
continua comunque a confermare quello che riceve, perché serve a chi parla.

In fondo alle altre
schermate dell'app compare una barra con il canale selezionato, chi sta
parlando e un PARLA piccolo; toccando il nome si apre Orion Voice. Orion Voice
si apre anche dalla voce **Radio** della schermata principale, che dice il
canale di casa, il proprio stato e quanti messaggi aspettano.

Il proprio **stato** si cambia toccando la striscia in cima: si sceglie fra in
ascolto, non disturbare (per un'ora, fino a stasera, fino a domattina o finché
non lo si toglie) e assente. In non disturbare i messaggi non suonano e restano
da ascoltare; allo scadere si torna in ascolto da soli e arrivano. Mettere il
telefono in silenzioso vale come non disturbare, e toglierlo riporta in ascolto.
Assente spegne la radio, la notifica fissa e la barra in fondo; si torna da
**Radio** nella schermata principale, con **Torna in ascolto**.
In emergenza, per chi è in squadra, solo i messaggi d'emergenza superano il non
disturbare.

Chi è in una squadra durante un'emergenza deve poter essere raggiunto: se la
radio è assente o in non disturbare, oppure se il telefono è in "Non disturbare"
o in silenzioso, l'app lo dice con la notifica "Sei in squadra ma non sei
raggiungibile" e con una fascia rossa nella schermata principale. Tutte e due
portano a **Torna operativo**: un tocco rimette la radio in ascolto (e la
riaccende se era assente) e toglie il "Non disturbare" e il silenzioso del
telefono, se si è dato a ORION il permesso di farlo; senza permesso la schermata
offre **Consenti a ORION**, oppure lo si toglie dalla tendina. ORION non lo fa
mai da sé. Finché si è in squadra il silenzioso non mette più la radio in non
disturbare. La sala, nella pagina Sala radio, vede chi della squadra non è
raggiungibile e perché.

Se l'associazione usa i **canali permanenti**, chi fa parte di un gruppo ha la
radio anche senza emergenza: le frecce passano fra i suoi canali, e si parte da
quello scelto come casa. Si entra solo su invito: la notifica "Invito al canale
radio" si tocca e si sceglie **Accetta** o **Rifiuta**.

**Canali radio** si apre dall'antenna in alto in Orion Voice e, per chi li
gestisce, da Gestione. Ognuno vede i propri canali con chi c'è e il suo stato,
gli inviti in attesa da accettare, sceglie il **Canale di casa** (quello del
tasto grande fuori dalle emergenze) ed **Esce dal canale** quando vuole: per
rientrare serve un nuovo invito. Il responsabile di un canale invita le
persone, ritira gli inviti e toglie chi non deve più esserci. Chi gestisce i
canali radio (di serie il coordinatore) crea un canale con il nome, quanti
giorni tenere i messaggi (7, 30 o 90) e una scadenza facoltativa, lo modifica,
nomina e toglie i responsabili e lo chiude. Chi gestisce i canali vede chi c'è
ma non sente i messaggi di un canale di cui non fa parte. Tutto quello che si
fa qui finisce nel registro delle operazioni, come dal web. Quando si apre un'emergenza e si è in squadra, i canali permanenti
vanno in pausa ("In pausa durante l'emergenza" sotto il nome) e si parte dalla squadra;
i loro messaggi si ascoltano dopo.

Un telefono può fare **solo da radio**, su un mezzo o in sede, senza nome utente
né password. Un amministratore prepara il dispositivo dalla pagina web
Dispositivi radio, che mostra un QR e un codice. Nella schermata di accesso si
tocca **Accedi con un QR** e lo si inquadra, oppure **Dispositivo radio con un
codice** e si scrivono l'indirizzo e gli otto caratteri; il trattino e le
minuscole non contano. L'app mostra a quale ORION si sta collegando e chiede
conferma. Poi c'è solo Orion Voice, con il nome del dispositivo in alto: niente
interventi, mappa, avvisi o SOS. Se in quel momento non ha canali la radio resta
accesa e aspetta. L'accesso si rinnova da solo. Dopo un riavvio del telefono o un
aggiornamento dell'app compare la notifica **Tocca per riaccendere la radio**:
serve un tocco, perché Android non lascia accendere il microfono da solo. Su un
dispositivo conviene togliere dal Play Store l'aggiornamento automatico e farlo
a mano, per non spegnere la radio durante un servizio. Il pulsante di spegnimento in alto
**scollega** il telefono, dopo una conferma: per ricollegarlo serve un codice
nuovo.

**SOS** è il pulsante rosso per chiedere aiuto. C'è appena si viene messi in una
squadra, in ogni schermata dell'app: nella barra in fondo, sopra la tastiera
mentre si scrive, sul video del drone a tutto schermo e in alto a destra in
Orion Voice. Funziona anche senza un'emergenza aperta e senza Orion Voice. Si
tiene premuto due secondi, così un tocco per sbaglio non parte.

L'SOS avvisa subito la sala e tutta la squadra, con la posizione. Se Orion Voice
è accesa e l'app ha il permesso del microfono, questo si apre da solo per dieci
secondi: quello che si dice arriva alla squadra e alla sala. Se dopo trenta
secondi in sala nessuno ha risposto, l'avviso arriva anche ai coordinatori e ai
capisquadra; senza un'emergenza aperta arriva a loro subito, perché in sala
potrebbe non esserci nessuno.

Da quel momento una fascia in cima a ogni schermata dice a che punto è l'SOS, e
resta finché non è chiuso. È rossa quando è inviato, verde quando la sala ha
risposto, con il nome di chi segue la richiesta, e arancione se manca la rete:
in quel caso l'SOS non è ancora partito, l'app lo riprova da sola ogni pochi
secondi e intanto si usa la radio o si chiama il 112. Il tasto **Chiama il 112**
apre il telefono con il numero già scritto. Finché l'SOS è aperto il telefono
manda la posizione anche a schermo spento, con la notifica fissa che lo dice.

**Annulla, è un errore** chiede prima se si sta bene. L'allarme si ferma e la
squadra legge che è stato annullato, ma l'SOS lo chiude la sala, dopo aver
verificato: fino ad allora la fascia resta grigia. Senza un'emergenza aperta
l'annullo lo chiude subito.

**Quando un compagno manda un SOS** il telefono suona come una sveglia e vibra,
anche in silenzioso e a telefono bloccato, finché non si apre l'app o la sala
risponde, al massimo per due minuti. Con "Non disturbare" suona solo se si è
dato a ORION il permesso di superarlo. La notifica dice chi è e a che ora ha
chiesto aiuto, e porta a **Riascolta** e **Sulla mappa**. Nell'app la fascia
rossa dice chi lo segue, a che distanza è e di quando è la posizione. La mappa
segue la persona, con il tratteggio di dove si è spostata, e **Portami lì** apre
il navigatore. Quando l'SOS è chiuso la fascia lo dice e si toglie con **Ok**; la
posizione della persona non si vede più.

![Mentre si parla](immagini/app/31-voce-parla.png)

Si tiene premuto PARLA, si aspetta il bip e si parla; lasciando, il messaggio
parte e un doppio bip dice che è arrivato. Se qualcun altro sta già parlando
il tasto è arancione, con scritto **OCCUPATO** e chi parla. Se si preme insieme a
un altro e la parola va a lui, si sentono tre toni bassi, il telefono vibra a
lungo e il tasto diventa arancione OCCUPATO: quello che si dice non parte. Lasciato
il tasto si sente il messaggio dell'altro, e poi si ripete il proprio. Trascinando il dito in su il
microfono resta aperto senza tenere premuto (un tocco poi invia); trascinandolo
fuori dal tasto il messaggio si annulla. Un messaggio dura al massimo un
minuto: negli ultimi dieci secondi il tasto conta alla rovescia. Chi preferisce
può scegliere nelle impostazioni **Tocca e ritocca**: il primo tocco apre, il
secondo invia.

![Senza rete](immagini/app/32-voce-senza-rete.png)

Senza rete il tasto diventa arancione e dice **REGISTRA, partirà dopo**: il
messaggio si registra lo stesso e parte da solo appena torna il campo, con
l'ora in cui è stato detto. Ne restano in attesa al massimo cinque. Se la cosa
è urgente, senza rete si usa la radio.

![La barra di Orion Voice](immagini/app/33-barra-voce.png)

I messaggi arrivano anche a schermo spento e ad app chiusa, finché nelle
notifiche c'è "Radio". Una voce alla volta: se ne arrivano due, la
seconda aspetta la fine della prima, e i messaggi della sala con priorità alta
passano davanti. La voce normale si sente al volume dei contenuti
multimediali, quella urgente al volume della sveglia. Durante una telefonata i
messaggi aspettano e partono alla fine. Quelli arrivati mentre il telefono era
senza rete si ascoltano con **Ascolta** in cima alla schermata.

![PARLA a telefono bloccato](immagini/app/34-voce-telefono-bloccato.png)

Dalla notifica, **Apri la radio** apre il tasto anche a telefono bloccato, senza
sbloccarlo: si vedono il canale, chi parla e gli ultimi tre messaggi, che si
riascoltano con un tocco. Il canale lì non si cambia: per le frecce bisogna
sbloccare, così il telefono in tasca non passa a un altro canale per sbaglio. Sui telefoni da lavoro con il
tasto laterale per parlare basta quello; il tasto dell'auricolare si accende
nelle impostazioni di Orion Voice (l'ingranaggio), dove si sceglie anche il
microfono dell'auricolare Bluetooth, la **sensibilità del microfono** (se in
sala si sente piano: Alta o Massima) e il volume. La prima volta l'app chiede il
microfono, propone di far suonare i messaggi urgenti anche con "Non
disturbare" e fa fare una **Prova voce**: si parla e ci si riascolta come ci
sentono gli altri. Dopo un riavvio del telefono Orion Voice riparte quando si apre
ORION. Se la stessa persona entra da un altro telefono Orion Voice passa lì, e su
questo compare **Riprendi qui**.

**Il pulsante PTT Bluetooth**, quello che si aggancia al giubbotto, si collega
prima al telefono dalle impostazioni Bluetooth di Android. Poi, nelle
impostazioni di Orion Voice, si tocca **Impara** e si preme il pulsante: da lì
in avanti, tenendolo premuto si parla come con PARLA. Il volume e i tasti del
telefono non si possono scegliere, perché si premono per sbaglio in tasca. Il
pulsante funziona con ORION aperta o con la schermata PARLA sopra il blocco;
con il telefono bloccato e ORION chiusa no. Se il pulsante manda il tasto
play/pausa, come quello degli auricolari, conviene accendere invece "Tasto
dell'auricolare": quello funziona anche a telefono bloccato.

Nello stesso riquadro, **Pulsanti e tasti fisici**, si possono imparare allo
stesso modo altri tre tasti: **Canale dopo** e **Canale prima**, che cambiano
canale e ne dicono il nome a voce, e **Riascolta l'ultimo**, che fa sentire
l'ultimo messaggio del canale scelto e, premuto di nuovo mentre suona, lo mette
in pausa. Servono con un pulsante Bluetooth a più tasti o con i tasti di un
telefono da lavoro. Un tasto fa una cosa sola: imparato per una funzione, si
toglie dalle altre. Come il pulsante PTT, funzionano con ORION aperta; sulla
schermata PARLA sopra il blocco il canale non si cambia, come con le frecce.

**I telefoni da lavoro con schermo piccolo o senza touch.** Per parlare vanno
bene: il tasto PTT laterale dei modelli più diffusi funziona anche a schermo
spento, e con i tasti imparati si cambia canale e si riascolta senza guardare.
L'accesso, la verifica in due passaggi e le impostazioni di Orion Voice però si
fanno sullo schermo e sono pensati per il touch: vanno fatti una volta su un
telefono con touch, o con un collega accanto, prima di dare il telefono a chi
lo usa sul campo.

### Il drone

Il drone è una funzione sperimentale. Se l'associazione lo usa, durante
un'emergenza nella schermata principale c'è **Drone**. La voce compare a chi è
in una squadra, alla sala e a chi apre le emergenze. L'elenco mostra i droni
che si possono guardare, con la squadra e il pilota a cui sono legati, e quali
sono in onda: la sala, il coordinatore e i caposquadra li vedono tutti, gli
altri solo quello della propria squadra. Il drone è della squadra del pilota
quando la sala indica il pilota, oppure della squadra che la sala sceglie;
senza né l'uno né l'altra lo vedono solo sala, coordinatore e caposquadra. Gli
esterni non lo vedono.

Accanto ai droni che hanno già volato c'è ↺: apre il volo registrato in
questa emergenza, con una barra unica per tutti i minuti per tornare indietro
o ripartire dall'inizio; resta indietro di circa un minuto e mezzo rispetto
alla diretta e, se il drone vola ancora, i minuti nuovi si aggiungono da soli.

Il video non parte da solo: si tocca ▶ accanto al drone in onda e si apre a
tutto schermo, con i comandi per metterlo in pausa e ingrandirlo. Arriva con
qualche secondo di ritardo rispetto alla sala, passa dal server ORION come il
resto dell'app e si ferma quando l'app va in secondo piano; tornando riparte
dal vivo. Sulla rete mobile una diretta consuma circa 1,3 GB l'ora, perché il
drone trasmette in alta qualità e il server non la abbassa. Girando il
telefono in orizzontale, o toccando il pulsante a tutto schermo del lettore,
il video prende tutto lo schermo: spariscono la barra in alto, quella di Orion
Voice e quelle di Android, che tornano con uno scorrimento dal bordo. Il
pulsante gira il telefono in orizzontale da solo; toccato di nuovo, o con
indietro, si torna alla schermata normale. Se il drone smette
di trasmettere, o la sala cambia la squadra a cui è legato, la schermata lo
dice e si può riprovare.

## 4. La chiamata della sala

![La chiamata](immagini/app/06-chiamata.png)

Quando la sala chiama i volontari arriva una notifica d'emergenza che apre
questa schermata, con il messaggio della sala; la stessa chiamata resta in cima alla
home con il pulsante **Rispondi**. Si risponde con un tocco:
**Arrivo subito**, **Fra 30 min**, **Fra 1 ora**, **Fra 2 ore** o **Non posso**.

Si può rispondere anche dalla notifica, senza aprire l'app e senza rientrare se
l'accesso è scaduto: i tasti sono **Arrivo**, **Fra 30 min** e **Non posso**. Se
manca la rete la risposta parte appena torna; dopo un quarto d'ora non parte più, e
l'app lo dice. Chi non risponde viene richiamato da solo una volta. Se intanto la
sala ha detto "siamo abbastanza" la notifica lo scrive, e non serve partire.

La chiamata suona come le altre notifiche: con il telefono in silenzioso o in
"Non disturbare" non si sente. Chi è di turno tenga la suoneria accesa.

![In arrivo](immagini/app/07-chiamata-in-arrivo.png)

Dopo la risposta, arrivati in sede si tocca **Sono arrivato in sede**. La
risposta si cambia finché non si è arrivati.

![La chiamata sulla schermata principale](immagini/app/08-home-chiamata.png)

Finché non si risponde, la chiamata resta in cima alla schermata principale.

![Le mie assenze](immagini/app/09-assenze.png)

**Le mie assenze** (dalla chiamata o dal calendario) segna i giorni in cui non
ci sei: le frecce spostano il primo giorno, più e meno dicono per quanti
giorni. In quei giorni le chiamate generali non ti arrivano.


## 5. Il calendario

![Il calendario](immagini/app/10-calendario.png)

L'agenda giorno per giorno, con le frecce per cambiare mese e i filtri. In cima
le convocazioni che aspettano risposta. **Le mie presenze** e **Le mie assenze**
stanno sotto il titolo.

![Una convocazione](immagini/app/11-scheda-attivita.png)

Toccando un'attività si leggono i dettagli e si risponde **Partecipo** o **Non
partecipo**, con una nota facoltativa per chi organizza.

Dopo aver risposto di sì compare **Aggiungi al calendario del telefono**: si
apre l'app del calendario con titolo, orari, luogo e il collegamento alla scheda
in ORION già scritti, e l'evento si salva nel calendario che si preferisce. Il
pulsante c'è anche per chi conduce l'attività. La descrizione e il nome del
responsabile non si copiano. ORION non chiede il
permesso sul calendario e non lo legge: se poi l'attività cambia o viene
annullata, l'evento sul telefono va corretto a mano, e l'avviso lo ricorda. Il pulsante resta finché
l'attività non è finita.

![Le mie presenze](immagini/app/12-presenze.png)

**Le mie presenze** mostra le ore dell'anno, in attività e in emergenza, con
l'**Attestato** in PDF da dare al datore di lavoro.


## 6. I miei dati

![I miei dati](immagini/app/13-miei-dati.png)

È il fascicolo in tasca. In alto il **tesserino** con il QR, che funziona anche
senza rete, e **Mostra il tesserino**, che apre il tesserino com'è stampato. Sotto i **DPI** in carico e, dopo l'impronta o il PIN del telefono,
le **visite** e i **corsi** (sono dati sanitari). Se il magazzino chiede la
conferma di una consegna, qui compare "Da confermare": confermare vale come
firma.

![Il mio tesserino](immagini/app/38-tesserino.png)

**Il mio tesserino** è lo stesso che stampa la segreteria, con i colori, i loghi,
la foto, il codice fiscale e il QR scelti dall'associazione, fronte e retro se
il modello ha il retro. Lo disegna il server ogni volta che si apre con la rete,
e l'app ne tiene una copia: senza rete si vede quella, con la data. Mentre è
aperto lo schermo va alla luminosità massima, perché chi controlla legga bene il
QR o il codice a barre; e non si possono fare schermate. Uscendo dall'app la
copia si cancella.

Coordinatori, segreteria e amministratori hanno in Gestione
**Tesserini dei volontari**: si cerca per nome o cognome e si apre il tesserino
di chiunque, per un controllo o per chi ha dimenticato il suo. Quello degli
altri si vede solo con la rete e non resta sul telefono, e ogni tesserino aperto
finisce nel registro delle operazioni, con chi l'ha guardato.

![Un DPI](immagini/app/14-scheda-dpi.png)

Toccando un DPI se ne vedono taglia, quantità, data di consegna, codice
dell'etichetta e scadenza. Toccando un corso, l'attestato si apre o si salva in
Download.

![Il mio profilo](immagini/app/15-profilo.png)

Da I miei dati si apre **Il mio profilo**: la foto del tesserino (scattata o
dalla galleria, da inquadrare nell'ovale), i dati anagrafici, la password, il
fascicolo in PDF e gli avvisi sul telefono. Chi apre le emergenze trova anche
**Avvisami delle novità della sala**: acceso, con un'emergenza aperta arriva
una notifica per una segnalazione ad alta priorità, per una segnalazione
rimasta senza squadra troppo a lungo e per una squadra entrata in una zona
interdetta, anche quando non si è in sala. Cambiando la password gli altri
dispositivi devono rientrare. **Conferma gli accessi** collega questo telefono
alla verifica in due passaggi, o lo scollega, chiedendo la password. **App
dei codici** aggiunge Google Authenticator o un'app simile come secondo modo
di entrare, utile se si disinstalla ORION o si cambia telefono: dopo la
password si apre l'app dei codici da ORION, o vi si copia la chiave, e si
scrive il codice che mostra. Per cambiarla si passa dal web.

**Entrare dal computer.** Con il telefono collegato, dopo la password il
browser mostra un numero e sul telefono arriva "Stai entrando in ORION?" con
tre numeri: si tocca quello del computer e si conferma con impronta o PIN. Se
non si sta entrando, **Non sono io** blocca l'accesso. Un numero sbagliato lo
blocca lo stesso. Se succede arriva l'avviso di cambiare la password, perché
qualcuno la conosce; dopo tre rifiuti il telefono non riceve altre richieste per
un'ora, e dal computer si entra con un codice.


### Quando la sessione scade

L'accesso dura 24 ore. Quando scade con l'app chiusa o in tasca arriva la
notifica **La sessione di ORION è scaduta**, che dice che cosa resta acceso;
toccandola si arriva all'accesso.

A emergenza aperta chi è in una squadra resta in servizio senza fare niente:
continuano radio, SOS, posizione, mappa e l'intervento della propria squadra. In
alto una fascia ricorda che la sessione è scaduta e **Entra** riporta tutto il
resto, cioè documenti, dati personali, tesserino e le funzioni di chi ha un
incarico. Il servizio finisce quando si chiude l'emergenza, quando si esce dalla
squadra e comunque dopo 14 giorni dall'ultimo accesso. Se nel frattempo non c'è
rete, il telefono ci riprova quando torna il campo. Al centro operativo e a chi
è entrato con un accesso temporaneo serve rientrare.

Negli altri casi resta la radio, anche sui canali permanenti fuori
dall'emergenza: riaprendo l'app si trova la sola radio, con **Entra** per il
resto ed **Esci** per spegnerla. Dopo 30 giorni senza uso la radio chiede un
nuovo accesso. Se si perde il telefono, dal profilo web in **I miei
dispositivi** si spegne la radio e si toglie il servizio, oppure con
**Scollega** si chiude tutto insieme.

## 7. Notifiche e avvisi

![Le notifiche](immagini/app/16-notifiche.png)

Le notifiche arrivano in quattro gruppi: **Emergenza** (ingresso in squadra,
intervento assegnato, chiamata), **Per te** (convocazioni, inviti, DPI da
confermare, proprie scadenze), **Segreteria** e **Magazzino** (i riepiloghi del
mattino, per chi ha quei ruoli). Toccando una notifica si arriva dove la cosa si
guarda.

Sul telefono, cioè nelle impostazioni di Android, conta invece quanto la
notifica si fa notare, e i canali sono questi:

| Canale | Cosa porta | Come si presenta |
|---|---|---|
| Emergenza | Apertura dell'emergenza, ingresso in squadra, intervento, chiamata in emergenza | Compare sullo schermo, accende lo schermo, si legge anche a telefono bloccato |
| SOS di un volontario | L'SOS di chi è nella propria squadra; per coordinatori e capisquadra anche quelli a cui la sala non ha risposto | Suona come la sveglia, anche in silenzioso, e si legge a telefono bloccato |
| Convocazioni e messaggi | Convocazioni, attività cambiate o annullate, chiamate per un'attività, inviti ai canali radio, allerte meteo, conferma dell'accesso, nuovo telefono collegato, la prova | Come un messaggio di WhatsApp: compare sullo schermo e accende lo schermo |
| Promemoria | Scadenze di visite e corsi, DPI da confermare, aggiornamenti, problemi dei backup | Suona e resta fra le notifiche, senza comparire sullo schermo; a telefono bloccato dice solo "Hai una novità su ORION" |
| Segreteria, Magazzino | I riepiloghi del mattino | Come i promemoria |

Ognuno si può regolare o silenziare senza toccare gli altri. I promemoria a
telefono bloccato non dicono di cosa si tratta perché una scadenza può essere
una visita medica. Chi aveva l'app prima di questa versione trova il vecchio
canale "Avvisi" con il nome "Promemoria" e le stesse regolazioni di prima, e un
canale nuovo per le convocazioni. Su alcuni telefoni, Samsung in testa, nelle
impostazioni di un canale c'è la voce "Mostra come pop-up": per Emergenza e
Convocazioni e messaggi deve restare accesa.

![Gli avvisi sul telefono](immagini/app/17-avvisi.png)

Perché gli avvisi arrivino anche ad app chiusa, l'app resta in ascolto del
server (un'icona discreta fra le notifiche). Se l'associazione usa Firebase,
l'icona non c'è: il telefono viene svegliato a ogni avviso e la schermata
dice "Avvisi con Firebase". Non c'è niente da fare: l'app passa da sola a
Firebase e torna indietro se l'associazione lo spegne. La schermata **Avvisi sul
telefono** controlla tutto quello che serve: permesso delle notifiche, canali
Emergenza e Convocazioni che compaiono sullo schermo, risparmio energetico,
collegamento con il server.
Ogni voce da sistemare si tocca e porta dove si sistema. **Manda una prova** fa
arrivare una notifica dopo venti secondi: conviene farla appena installata
l'app, con lo schermo spento.


## 8. I documenti

![I documenti](immagini/app/18-documenti.png)

Le stesse cartelle del web. Il segno verde accanto a un documento dice che è
sul telefono e si apre anche senza rete: sono i documenti "sempre con me" e i
libretti del materiale che si ha in carico.


## 9. La mappa

![La mappa con il radar della pioggia](immagini/app/36-mappa.png)

**Mappa**, dalla schermata principale, mostra il territorio con quello che la
sala ha disegnato: strade chiuse e zone interdette, zone di pericolo, aree del
piano (attesa, accoglienza, ammassamento). Le segnalazioni e le squadre non ci
sono: per l'intervento della propria squadra c'è la sua schermata. Toccando
una zona o una strada si leggono nome, livello e note. Il punto blu è il
telefono, se ha il permesso della posizione: la mappa si apre già lì, e il
pulsante col mirino ci torna. Se il GPS è spento o manca il permesso si apre sul
centro della mappa impostato dall'associazione. Se la posizione arriva dopo, la
mappa ci va da sola, a meno che non la si stia già spostando a mano. Dalla schermata dell'intervento, "Vedile tutte sulla mappa" apre la
stessa mappa.

![I livelli della mappa](immagini/app/37-mappa-livelli.png)

Il pulsante in alto a destra sceglie il fondo (strade o satellite, e la
cartografia del territorio se l'associazione l'ha caricata sul server) e cosa
mostrare: i tre gruppi di zone, il radar della pioggia e i fulmini, come nella
mappa della sala. Il radar ha in basso l'ora dell'immagine e ▶ per far
scorrere l'ultima ora. Quando la sala cambia qualcosa la mappa si aggiorna da
sola. Senza rete si apre lo stesso, con le zone dell'ultima volta e le
tessere già viste; il radar e il satellite servono la rete.


## 10. Il magazzino

![Il magazzino](immagini/app/21-magazzino.png)

Chi gestisce il magazzino lo lavora tutto dall'app: le schede **Inventario**,
**Chi ha cosa**, **Scade e manca**, il registro e le impostazioni. In cima
all'inventario ci sono **Consegna**, **Rientro** ed **Etichetta** (inquadra un
QR e apre il bene). Si cerca per nome, matricola, etichetta o ubicazione e si
filtra per tipo e per ubicazione. Quello che è sceso sotto la scorta minima
porta il segno **Sta finendo**, e sta anche in Scade e manca. **Nuovo bene** e **DPI a taglie** creano un bene o un DPI con le sue
taglie.

![La scheda di un bene](immagini/app/22-scheda-bene.png)

La scheda di un bene dice dove si trova, cosa scade e la sua storia. **Consegna
questo** apre la consegna con l'oggetto già scelto; se lo ha qualcuno, al suo
posto c'è **Registra il rientro**, che parte già da quella persona. Sotto ci
sono i movimenti che hanno senso in quel momento: **Carico** per quello che si
conta, **Tornato dall'officina** o **Ritrovato**, **In officina**, **Smarrito**,
**Dismetti**. La matita in alto lo modifica.

### Consegnare

![A chi va](immagini/app/23-consegna-chi.png)

Tre passi. **A chi**: si cerca la persona.

![Cosa](immagini/app/24-consegna-cosa.png)

**Cosa**: si aprono i DPI e si tocca la taglia, oppure **Scansiona
un'etichetta**. La taglia della persona è segnata in verde. In fondo, **Avanti**
porta al riepilogo e alla conferma.

![Consegna registrata](immagini/app/25-consegna-fatta.png)

Fatta la consegna, se c'è il verbale si può fotografare il foglio firmato: la
foto diventa il verbale. La consegna funziona anche senza rete: resta in coda e
parte appena c'è campo.

### Il rientro

![Cosa torna](immagini/app/26-rientro-cosa.png)

Si sceglie chi restituisce, si spunta cosa torna e quanto; se torna meno,
l'app chiede cosa ne è del resto. Il rientro vuole la rete.

### Le impostazioni del magazzino

![Le impostazioni](immagini/app/29-magazzino-impostazioni.png)

In cima si sceglie fra magazzino **Semplice** e **Avanzata**: vale per tutta
l'associazione, anche sul web. La semplice nasconde tagliandi e manutenzioni,
libretti, chilometri, categorie ed etichette, senza cancellare niente. La scelta
compare se il server è aggiornato.

Ogni scelta si salva appena la si tocca: mezzi scaduti, conferma dei DPI,
verbali, giorni prima di segnalare il materiale fuori, categorie, ubicazioni e
i propri avvisi via email. La stampa delle etichette resta sul web.


## 11. Iscrivere un volontario

Chi gestisce l'anagrafica trova in Gestione **Iscrivi un
volontario**: nome, cognome ed email facoltativa. L'app mostra un QR da far
inquadrare con la fotocamera del telefono della persona, che si attiva da sola
come nel primo accesso. Sotto ci sono l'indirizzo e il codice, per chi ha già
installato l'app, e **Manda l'invito** lo passa a un'altra app, per esempio
WhatsApp, quando la persona non è lì. L'invito vale sette giorni; se c'è l'email
parte anche lì. I ruoli diversi da volontario si danno dal web.


## 12. La segreteria

![La segreteria](immagini/app/27-segreteria.png)

Si apre con l'impronta o il PIN. In cima chi ha qualcosa da sistemare, sotto
l'elenco dei volontari da cercare per nome. Il fascicolo mostra contatti (si
chiama con un tocco), visite, corsi e DPI.

![Registrare una visita](immagini/app/28-segreteria-visita.png)

Si registra una visita o un corso: tipo, data, scadenza (proposta dal
catalogo), esito, e il certificato fotografato o scelto dai file. Anagrafica,
cataloghi e tesserini restano sul web. Senza rete la segreteria non si apre:
sono dati sanitari e sul telefono non si tengono.


## 13. Gli aggiornamenti

Quando l'associazione mette sul server una versione nuova, l'app se ne
accorge la prima volta che la si apre (o, se resta chiusa, entro un giorno),
la scarica da sola e la installa quando non la si sta usando; con
un'emergenza aperta e si è in squadra, o con la radio accesa, aspetta, perché la
radio dopo non ripartirebbe da sola. Chi la tiene sempre accesa aggiorna a mano. Nella schermata principale un
riquadro dice a che punto è, e "Aggiorna ora" la installa subito. La prima
volta Android chiede di consentire l'installazione da ORION (pulsante
"Consenti", poi "Consenti da questa fonte") e di confermare; da Android 12 in
poi le volte successive non chiede più niente. Dati e accesso restano. L'app
installa solo un file firmato con la stessa chiave e più recente.


## 14. Quando qualcosa non va

| Cosa succede | Cosa fare |
|---|---|
| "Sessione scaduta" | Radio, e in squadra anche SOS e intervento, continuano; per il resto si rientra; se non va, la password è cambiata o l'account è sospeso |
| "Troppi tentativi sbagliati per questo account" | Aspettare il tempo indicato e riprovare |
| La password nuova viene rifiutata | Il messaggio dice perché: meglio una frase o più parole che non stanno insieme |
| Il codice a sei cifre viene rifiutato | L'ora del telefono deve essere automatica |
| La richiesta d'accesso non compare sul telefono | Aprire l'app: compare da sola; altrimenti "Usa un altro metodo" nel browser |
| Telefono collegato perso o cambiato | Un codice di riserva, poi si collega il nuovo; senza codici l'amministratore azzera la verifica |
| Le notifiche non arrivano ad app chiusa | Avvisi sul telefono: sistemare le voci segnalate e fare la prova |
| Le convocazioni arrivano ma non compaiono a schermo bloccato | Avvisi sul telefono, voce "Emergenze e convocazioni": toccarla e accendere "Mostra come pop-up" (o l'importanza alta) |
| La sala non vede la squadra | Posizione "Consenti sempre" e persona in squadra |
| Una consegna non compare sul web | È in coda: parte appena c'è campo |
| L'accesso esterno è finito | L'emergenza è chiusa o l'accesso è stato revocato |
