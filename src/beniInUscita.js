// Il materiale di chi sparisce non può sparire con lui: si decide riga per riga.
// "da_recuperare" non muove niente.

import { erroreRichiesta } from './costanti.js';
import { magazzino } from './istanze.js';
import { beniInCarico } from './magazzino.js';

const DECISIONI_BENI = ['rientrata', 'persa', 'da_recuperare'];

export async function sistemaBeniInCarico(client, req, tipo, id, decisioni) {
    const prima = await beniInCarico(client, tipo, id);
    if (prima.length === 0) return { sistemati: [] };
    await magazzino.bloccaBeni(client, prima.map(b => b.bene_id));
    // Riletto col lucchetto: nel frattempo qualcosa può essere rientrato.
    const inCarico = await beniInCarico(client, tipo, id);

    const scelte = new Map(
        (Array.isArray(decisioni) ? decisioni : [])
            .filter(d => d && DECISIONI_BENI.includes(d.decisione))
            .map(d => [parseInt(d.bene_id, 10), d])
    );

    const senzaScelta = inCarico.filter(b => !scelte.has(b.bene_id));
    if (senzaScelta.length > 0) {
        const errore = erroreRichiesta(
            `Ci sono ${inCarico.length} cose ancora in carico: prima di procedere indica per ognuna se è rientrata, persa o da recuperare.`);
        errore.beniInCarico = inCarico;
        errore.conflitto = true;
        throw errore;
    }

    const sistemati = [];
    for (const bene of inCarico) {
        const scelta = scelte.get(bene.bene_id);
        if (scelta.decisione === 'da_recuperare') {
            sistemati.push({ bene_id: bene.bene_id, denominazione: bene.denominazione, decisione: 'da_recuperare' });
            continue;
        }
        const movimento = scelta.decisione === 'rientrata' ? 'rientro' : 'smarrimento';
        const nota = String(scelta.note || '').trim() ||
            (movimento === 'smarrimento'
                ? `Dichiarata persa alla ${tipo === 'squadra' ? 'chiusura della squadra' : 'cancellazione del volontario'}`
                : null);
        await magazzino.registraMovimento(client, req, {
            beneId: bene.bene_id,
            tipo: movimento,
            quantita: bene.quantita,
            note: nota,
            da: { tipo, id }
        });
        sistemati.push({ bene_id: bene.bene_id, denominazione: bene.denominazione, decisione: scelta.decisione });
    }
    return { sistemati };
}
