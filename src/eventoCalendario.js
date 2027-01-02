// L'evento di un'attività per il calendario personale (.ics, RFC 5545).

const aData = (v) => v instanceof Date ? v : new Date(String(v).replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00'));
const utc = (v) => aData(v).toISOString().replace(/[-:]|\.\d{3}/g, '');
const pulito = (t) => String(t).replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/([;,])/g, '\\$1');

// Le righe hanno al massimo 75 byte, non caratteri: una lettera accentata non va spezzata.
function piega(riga) {
    const righe = [];
    let corrente = '', byte = 0;
    for (const c of riga) {
        const n = Buffer.byteLength(c);
        if (byte + n > 75) { righe.push(corrente); corrente = ' '; byte = 1; }
        corrente += c;
        byte += n;
    }
    return [...righe, corrente].join('\r\n');
}

// Un calendario esterno esce da ORION: niente descrizione, note, responsabile o altre persone.
export function eventoIcs(attivita, { dominio, revisione = 0, adesso = new Date() }) {
    const indirizzo = `https://${dominio}/calendario.html?attivita=${attivita.id}`;
    return [
        'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ORION//Calendario//IT', 'CALSCALE:GREGORIAN',
        'BEGIN:VEVENT',
        `UID:attivita-${attivita.id}@${dominio}`,
        `SEQUENCE:${revisione}`,
        `DTSTAMP:${utc(adesso)}`,
        `DTSTART:${utc(attivita.inizio)}`,
        `DTEND:${utc(attivita.fine)}`,
        `SUMMARY:${pulito(attivita.titolo)}`,
        ...(attivita.luogo ? [`LOCATION:${pulito(attivita.luogo)}`] : []),
        `DESCRIPTION:${pulito(`Dettagli e risposta in ORION: ${indirizzo}`)}`,
        `URL:${indirizzo}`,
        'END:VEVENT', 'END:VCALENDAR'
    ].map(piega).join('\r\n') + '\r\n';
}
