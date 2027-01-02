// Gli idrometri di ARPAV (CC BY 4.0, da citare con il sito): un XML con l'elenco e uno per stazione.

// Solo in portata: nel Bellunese la Regione non dà soglie di livello, e ARPAV non le mette nei file (DGR Veneto 1408/2024).
const SOGLIE_PORTATA = {
    271: [1000, 1500, 2000],
    277: [400, 600, 800],
    628: [700, 1000, 1400],
    652: [600, 850, 1150]
};

const ENTITA = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const campo = (xml, nome) => {
    const m = new RegExp(`<${nome}>(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([^<]*))</${nome}>`).exec(xml);
    if (!m) return null;
    return (m[1] ?? m[2].replace(/&(\w+);/g, (t, e) => ENTITA[e] ?? t)).trim();
};
// ">>" vuol dire misura mancante: diventare zero sarebbe un fiume asciutto.
const numero = (testo) => (/^-?\d+(\.\d+)?$/.test(testo ?? '') ? Number(testo) : null);

// ARPAV scrive sempre in ora solare, anche d'estate.
export function istanteArpav(testo) {
    const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(testo || '');
    if (!m) return null;
    const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 1, +m[5]);
    return Number.isNaN(ms) ? null : new Date(ms);
}

// Il primo " a " o " ad " separa il fiume dal luogo: "Cordevole di Visdende" resta un altro torrente.
export const fiumeDi = (nome) => nome.split(/ ad? /)[0].trim();

export function leggiElenco(xml) {
    const stazioni = [];
    for (const [, s] of xml.matchAll(/<STAZIONE>([\s\S]*?)<\/STAZIONE>/g)) {
        const codice = campo(s, 'IDSTAZ');
        const nome = (campo(s, 'NOME') || '').slice(0, 120);
        const lon = numero(campo(s, 'X')), lat = numero(campo(s, 'Y'));
        if (!/^\d{1,6}$/.test(codice || '') || !nome || lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
        const quota = numero(campo(s, 'QUOTA'));
        stazioni.push({
            codice: String(Number(codice)), nome, fiume: fiumeDi(nome), lat, lon, quota: quota === null ? null : Math.round(quota),
            comune: (campo(s, 'COMUNE') || '').slice(0, 80) || null, provincia: (campo(s, 'PROVINCIA') || '').slice(0, 4) || null
        });
    }
    if (!stazioni.length) throw new Error("l'elenco delle stazioni non è nel formato atteso");
    return stazioni;
}

function serie(sensore) {
    const valori = new Map();
    for (const [, istante, v] of sensore.matchAll(/<DATI ISTANTE="(\d{12})">\s*<VM>([^<]*)<\/VM>/g)) {
        const quando = istanteArpav(istante), valore = numero(v.trim());
        if (quando && valore !== null) valori.set(quando.getTime(), valore);
    }
    return valori;
}
const ultima = (valori) => Math.max(0, ...valori.keys());

export function leggiStazione(xml, codice, adesso = Date.now()) {
    const suo = campo(xml, 'IDSTAZ');
    if (suo === null || String(Number(suo)) !== String(codice)) throw new Error('il file della stazione non è nel formato atteso');
    const migliore = { LIVIDRO: null, PORTATA: null };
    for (const [, s] of xml.matchAll(/<SENSORE>([\s\S]*?)<\/SENSORE>/g)) {
        const tipo = campo(s, 'TYPE');
        if (!Object.hasOwn(migliore, tipo)) continue;
        const letto = { valori: serie(s), ogni: numero(campo(s, 'FREQ')), guardie: [1, 2, 3].map(n => numero(campo(s, `GUARDIA${n}`))) };
        if (!migliore[tipo] || ultima(letto.valori) > ultima(migliore[tipo].valori)) migliore[tipo] = letto;
    }
    const livelli = migliore.LIVIDRO?.valori ?? new Map();
    const portate = migliore.PORTATA?.valori ?? new Map();
    const misure = [...new Set([...livelli.keys(), ...portate.keys()])]
        .filter(t => t <= adesso + 3600000).sort((a, b) => a - b)
        .map(t => ({ istante: new Date(t), livello: livelli.get(t) ?? null, portata: portate.get(t) ?? null }));
    const guardie = migliore.LIVIDRO?.guardie;
    const soglie = {};
    if (guardie?.every(g => g !== null)) soglie.livello = guardie;
    if (Object.hasOwn(SOGLIE_PORTATA, codice)) soglie.portata = SOGLIE_PORTATA[codice];
    const ogni = migliore.LIVIDRO?.ogni;
    return { misure, soglie, ogniMinuti: ogni >= 1 && ogni <= 1440 ? Math.round(ogni) : 10 };
}
