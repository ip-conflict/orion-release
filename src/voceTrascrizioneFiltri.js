// Cosa non va dato a whisper, e cosa togliere da quello che scrive.

// Quello che whisper scrive quando non sente parole.
const SENZA_PAROLE = /^\s*[[(][^\])]*[\])]\s*$/;
// Whisper ha imparato anche dai sottotitoli dei video: sul silenzio o sul fruscio scrive i loro titoli di coda.
// Solo frasi che alla radio nessuno dice: un "grazie" detto davvero resta.
const DA_SOTTOTITOLI = /amara\.org|sottotitol|grazie (per|della) (la )?visione|iscriv[ie]ti al (mio |nostro )?canale|al prossimo video/i;

export function pulisciTesto(uscita) {
    return uscita.split('\n').map(r => r.trim()).filter(r => r && !SENZA_PAROLE.test(r)).join(' ')
        .split(/(?<=[.!?])\s+/).filter(frase => !DA_SOTTOTITOLI.test(frase)).join(' ')
        .replace(/\s+/g, ' ').trim();
}

// Un "sì" ha un quarto di secondo di voce: sotto i 0,2 s di suono chiaro non c'è niente da trascrivere, e whisper
// lasciato fare inventerebbe. La soglia è bassa perché l'app alza già la voce debole e lascia basso il silenzio.
const FINESTRA_CAMPIONI = 320;
const SOGLIA_VOCE = 0.01;
export const VOCE_MINIMA_S = 0.2;

export function secondiDiVoce(wav) {
    const campioni = (wav.length - 44) >> 1;
    let finestreConVoce = 0;
    for (let inizio = 0; inizio + FINESTRA_CAMPIONI <= campioni; inizio += FINESTRA_CAMPIONI) {
        let somma = 0;
        for (let i = inizio; i < inizio + FINESTRA_CAMPIONI; i++) {
            const v = wav.readInt16LE(44 + i * 2) / 32768;
            somma += v * v;
        }
        if (Math.sqrt(somma / FINESTRA_CAMPIONI) > SOGLIA_VOCE) finestreConVoce++;
    }
    return finestreConVoce * FINESTRA_CAMPIONI / 16_000;
}
