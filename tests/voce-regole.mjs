// Le regole della voce che non hanno bisogno di un server: canali per ruolo, parola, contenitore Ogg.
//   node tests/voce-regole.mjs

import crypto from 'crypto';
import { canaliDi, prioritaConsentita, puoParlareSu } from '../src/voceCanali.js';
import { creaParola } from '../src/voceParola.js';
import { campioniPacchetto, leggiOggOpus, oggInWav, scriviOggOpus } from '../src/voceOgg.js';
import { pulisciTesto, secondiDiVoce, VOCE_MINIMA_S } from '../src/voceTrascrizioneFiltri.js';

let falliti = 0;
const verifica = (descr, ok, dettaglio = '') => {
    console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${descr}${ok ? '' : ` -> ${JSON.stringify(dettaglio)}`}`);
    if (!ok) falliti++;
};

const persona = (extra) => ({ id: 1, nome: 'Prova', ruoli: ['volontario'], permessi: [], voce_parla: true, squadra: null, ...extra });
const contesto = { squadre: [{ id: 5, nome_radio: 'Alfa' }, { id: 6, nome_radio: 'Bravo' }], diretti: [{ user_id: 1, nome: 'Prova' }] };
const elenco = (p) => canaliDi(p, contesto).map(c => `${c.id}${c.parla ? '+' : ''}`).sort().join(' ');

console.log('\nCanali');
verifica('fuori squadra non c\'è niente', elenco(persona({ id: 9 })) === '');
verifica('il volontario: la sua squadra, avvisi e generale in ascolto, il suo diretto',
    elenco(persona({ squadra: { id: 5, nome_radio: 'Alfa', coc: false, caposquadra: false } })) === 'avvisi diretto:1+ generale squadra:5+');
verifica('il caposquadra ha anche il generale',
    elenco(persona({ id: 2, squadra: { id: 5, nome_radio: 'Alfa', coc: false, caposquadra: true } })) === 'avvisi generale+ squadra:5+');
verifica('la sala parla su tutte le squadre, sul generale, sugli avvisi e sui diretti',
    elenco(persona({ id: 3, squadra: { id: 1, nome_radio: 'Sala operativa', coc: true } })) === 'avvisi+ diretto:1+ generale+ squadra:5+ squadra:6+');
verifica('chi coordina fuori dalla sala: generale, avvisi e diretti, non i canali delle squadre',
    elenco(persona({ id: 4, permessi: ['emergenze.apertura'] })) === 'avvisi+ diretto:1+ generale+');
verifica('l\'esterno con la casella spenta ascolta la squadra ma non parla',
    elenco(persona({ id: 7, ruoli: ['esterno'], voce_parla: false, squadra: { id: 6, nome_radio: 'Bravo', coc: false } })) === 'avvisi generale squadra:6');
verifica('un esterno non coordina anche con i permessi',
    elenco(persona({ id: 8, ruoli: ['esterno'], permessi: ['emergenze.apertura'], squadra: { id: 6, nome_radio: 'Bravo', coc: false } })) === 'avvisi generale squadra:6+');
const soloGenerale = (p) => canaliDi(p, { ...contesto, perSquadra: false }).map(c => `${c.id}${c.parla ? '+' : ''}${c.primo_piano ? '*' : ''}`).sort().join(' ');
verifica('solo Generale: il volontario parla lì, ed è il suo tasto grande',
    soloGenerale(persona({ squadra: { id: 5, nome_radio: 'Alfa', coc: false, caposquadra: false } })) === 'avvisi diretto:1+ generale+*');
verifica('solo Generale: la sala non ha canali di squadra',
    soloGenerale(persona({ id: 3, squadra: { id: 1, nome_radio: 'Sala operativa', coc: true } })) === 'avvisi+ diretto:1+ generale+');
verifica('solo Generale: l\'esterno con la casella spenta ascolta e basta',
    soloGenerale(persona({ id: 7, ruoli: ['esterno'], voce_parla: false, squadra: { id: 6, nome_radio: 'Bravo', coc: false } })) === 'avvisi generale*');
verifica('solo Generale: fuori squadra resta senza canali', soloGenerale(persona({ id: 9 })) === '');
verifica('solo Generale: i permanenti restano, in pausa per chi è in squadra',
    canaliDi(persona({ id: 2, squadra: { id: 5, coc: false }, permanenti: [{ id: 3, nome: 'Montagna' }] }), { ...contesto, perSquadra: false, permanenti: true })
        .find(c => c.id === 'permanente:3')?.in_pausa === true);
{
    const esterno = persona({ id: 7, ruoli: ['esterno'], voce_parla: false, squadra: { id: 6, nome_radio: 'Bravo', coc: false } });
    const suo = (perSquadra, id) => canaliDi(esterno, { ...contesto, perSquadra }).find(c => c.id === id);
    verifica('l\'esterno che ascolta soltanto manda l\'SOS sulla squadra, non sul generale', puoParlareSu(suo(true, 'squadra:6'), 'emergenza')
        && !puoParlareSu(suo(true, 'generale'), 'emergenza') && !puoParlareSu(suo(true, 'squadra:6'), 'normale'));
    verifica('solo Generale: l\'esterno che ascolta soltanto l\'SOS lo manda sul generale', puoParlareSu(suo(false, 'generale'), 'emergenza')
        && !puoParlareSu(suo(false, 'generale'), 'normale') && !puoParlareSu(suo(false, 'avvisi'), 'emergenza'));
}
const volontario = persona({ squadra: { id: 5, coc: false } });
verifica('priorità alta solo per la sala e chi coordina', !prioritaConsentita(volontario, 'squadra:5', 'alta')
    && prioritaConsentita(persona({ squadra: { id: 1, coc: true } }), 'squadra:5', 'alta'));
verifica('l\'emergenza la può mandare chiunque', prioritaConsentita(volontario, 'squadra:5', 'emergenza'));

console.log('\nParola');
let adesso = 0;
const parola = creaParola({ ora: () => adesso });
const chi = (userId, extra = {}) => ({ userId, uuid: crypto.randomUUID(), nome: `P${userId}`, sala: false, priorita: 'normale', ...extra });
const a = chi(1);
verifica('canale libero: si parla', parola.chiedi('c', a).esito === 'parla');
verifica('fra pari vince chi c\'era prima', parola.chiedi('c', chi(2)).esito === 'occupato');
const sala = chi(3, { sala: true });
const r = parola.chiedi('c', sala);
verifica('la sala prende la parola e interrompe il volontario', r.esito === 'parla' && r.interrotto?.uuid === a.uuid);
verifica('un\'altra postazione di sala non interrompe la prima', parola.chiedi('c', chi(4, { sala: true })).esito === 'occupato');
verifica('l\'emergenza passa sopra anche alla sala', parola.chiedi('c', chi(5, { priorita: 'emergenza' })).interrotto?.userId === 3);
adesso = 63_000;
verifica('un tasto rimasto premuto scade dopo il minuto', parola.scadute().length === 1);

console.log('\nContenitore Ogg Opus');
const pacchetti = Array.from({ length: 30 }, () => Buffer.concat([Buffer.from([11 << 3]), crypto.randomBytes(120)]));
const ogg = scriviOggOpus(pacchetti);
const letto = leggiOggOpus(ogg);
verifica('si rilegge con tutti i pacchetti, e con il CRC giusto', letto.pacchetti.length === 30 && letto.pacchetti.every((p, i) => p.equals(pacchetti[i])));
verifica('60 ms per pacchetto, contati dal TOC', campioniPacchetto(pacchetti[0]) === 2880);
verifica('la testa è OpusHead', letto.testa.subarray(0, 8).toString() === 'OpusHead');
const lungo = Buffer.concat([Buffer.from([31 << 3]), crypto.randomBytes(600)]);
verifica('un pacchetto oltre i 255 byte attraversa i segmenti', leggiOggOpus(scriviOggOpus([lungo])).pacchetti[0].equals(lungo));

console.log('\nPer la trascrizione');
{
    // Un pacchetto di solo TOC (SILK, 60 ms) è silenzio valido: il decodificatore ne ricava 960 campioni.
    const silenzio = Array.from({ length: 10 }, () => Buffer.from([11 << 3]));
    const wav = await oggInWav(scriviOggOpus(silenzio));
    verifica('dal contenitore Ogg si ricava un WAV a 16 kHz, mono, 16 bit', wav.toString('ascii', 0, 4) === 'RIFF' && wav.toString('ascii', 8, 12) === 'WAVE'
        && wav.readUInt32LE(24) === 16000 && wav.readUInt16LE(22) === 1 && wav.readUInt16LE(34) === 16, wav.subarray(0, 44));
    verifica('600 ms a 16 kHz: 9600 campioni', wav.readUInt32LE(40) === 9600 * 2, wav.readUInt32LE(40));
}

console.log('\nSilenzio e frasi inventate');
{
    // WAV a 16 kHz: pezzi di [secondi, ampiezza], tono a 220 Hz come una voce, ampiezza 0 per il silenzio.
    const wavDi = (...pezzi) => {
        const campioni = pezzi.flatMap(([secondi, ampiezza]) => Array.from({ length: Math.round(secondi * 16000) },
            (_, i) => Math.round(ampiezza * 32767 * Math.sin(2 * Math.PI * 220 * i / 16000))));
        const dati = Buffer.alloc(campioni.length * 2);
        campioni.forEach((v, i) => dati.writeInt16LE(v, i * 2));
        return Buffer.concat([Buffer.alloc(44), dati]);
    };
    const silenzio = await oggInWav(scriviOggOpus(Array.from({ length: 20 }, () => Buffer.from([11 << 3]))));
    verifica('un messaggio di solo silenzio non va a whisper', secondiDiVoce(silenzio) < VOCE_MINIMA_S, secondiDiVoce(silenzio));
    verifica('nemmeno un fruscio basso', secondiDiVoce(wavDi([1, 0.005])) < VOCE_MINIMA_S);
    verifica('nemmeno un colpo di un decimo di secondo', secondiDiVoce(wavDi([0.5, 0], [0.1, 0.3], [0.5, 0])) < VOCE_MINIMA_S);
    verifica('un "sì" di un quarto di secondo nel silenzio sì', secondiDiVoce(wavDi([0.4, 0], [0.25, 0.1], [0.4, 0])) >= VOCE_MINIMA_S,
        secondiDiVoce(wavDi([0.4, 0], [0.25, 0.1], [0.4, 0])));
    verifica('anche detto piano', secondiDiVoce(wavDi([0.3, 0], [0.3, 0.03])) >= VOCE_MINIMA_S);
    verifica('i titoli dei sottotitoli si tolgono', pulisciTesto('Sottotitoli creati dalla comunità Amara.org\n') === ''
        && pulisciTesto(' Grazie per la visione!\n') === '' && pulisciTesto('Iscriviti al canale.') === '');
    verifica('anche in coda a una frase vera, che resta', pulisciTesto(' Bravo arrivato sul posto. Sottotitoli a cura di QTSS\n') === 'Bravo arrivato sul posto.');
    verifica('un grazie detto davvero resta, e le parentesi di whisper no', pulisciTesto('[BLANK_AUDIO]\n Grazie a tutti.\n') === 'Grazie a tutti.'
        && pulisciTesto(' Sì.') === 'Sì.' && pulisciTesto(' Ricevuto.') === 'Ricevuto.');
}

console.log(falliti ? `\n${falliti} verifiche fallite.` : '\nTutto a posto.');
process.exit(falliti ? 1 : 0);
