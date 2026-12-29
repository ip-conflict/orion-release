// I canali non sono una tabella: si ricavano dalle squadre e dall'emergenza, così non
// possono andare fuori allineamento. Vedi "Orion Voice" nel manuale tecnico.

import { permessiDi } from './permessi.js';

export const GENERALE = 'generale';
export const AVVISI = 'avvisi';
export const canaleSquadra = (id) => `squadra:${id}`;
export const canaleDiretto = (userId) => `diretto:${userId}`;
export const canalePermanente = (id) => `permanente:${id}`;

export function tipoCanale(id) {
    if (id === GENERALE) return 'generale';
    if (id === AVVISI) return 'avviso';
    if (/^squadra:\d+$/.test(id)) return 'squadra';
    if (/^diretto:\d+$/.test(id)) return 'diretto';
    if (/^permanente:\d+$/.test(id)) return 'permanente';
    return null;
}

export const numeroCanale = (id) => Number(String(id).split(':')[1]) || null;

export function ruoloVoce(profilo) {
    // Assegnato a chi è nella Sala operativa o fa il caposquadra, il dispositivo non ne prende i poteri.
    if (profilo.dispositivo) return { esterno: true, sala: false, coordinatore: false, caposquadra: false };
    const esterno = profilo.ruoli.includes('esterno');
    return {
        esterno,
        sala: profilo.squadra?.coc === true || (!esterno && profilo.permessi.includes('voce.sala')),
        coordinatore: !esterno && profilo.permessi.includes('emergenze.apertura'),
        caposquadra: profilo.squadra?.coc === false && profilo.squadra.caposquadra === true
    };
}

// Il volontario parla sulla sua squadra; il generale lo sentono tutti, ma ci parlano solo sala,
// chi coordina e capisquadra, perché non diventi il traffico di tutte le squadre. Gli avvisi
// arrivano a tutti, ma li manda solo chi coordina.
// Con perSquadra spento (le associazioni piccole) le squadre non hanno un canale: tutti parlano sul generale.
// I canali permanenti si aggiungono a quelli dell'emergenza; durante un'emergenza chi è in squadra li
// ha in pausa, e il tasto grande resta sulla squadra.
export function canaliDi(profilo, { squadre = [], diretti = [], emergenza = true, permanenti = false, perSquadra = true } = {}) {
    const r = ruoloVoce(profilo);
    const canali = new Map();
    const aggiungi = (id, nome, parla, extra = {}) => {
        const prima = canali.get(id);
        canali.set(id, { ...prima, ...extra, id, tipo: tipoCanale(id), nome: prima?.nome ?? nome, parla: parla || prima?.parla === true });
    };
    const mieiPermanenti = permanenti ? profilo.permanenti || [] : [];
    const casa = mieiPermanenti.find(c => c.id === profilo.voce_casa) || mieiPermanenti[0];
    const inPausa = emergenza && !!profilo.squadra && !profilo.squadra.coc;
    const aggiungiPermanenti = () => {
        for (const c of mieiPermanenti) {
            aggiungi(canalePermanente(c.id), c.nome, true, { primo_piano: !emergenza && c === casa, responsabile: c.responsabile, in_pausa: inPausa });
        }
    };
    if (!emergenza) {
        aggiungiPermanenti();
        return [...canali.values()];
    }

    const squadra = profilo.squadra && !profilo.squadra.coc ? profilo.squadra : null;
    const parlaInSquadra = !(r.esterno && profilo.voce_parla === false);
    if (perSquadra) {
        if (squadra) aggiungi(canaleSquadra(squadra.id), squadra.nome_radio, parlaInSquadra, { primo_piano: true });
        if (r.sala) {
            for (const s of squadre) aggiungi(canaleSquadra(s.id), s.nome_radio, true);
        }
        if (r.sala || r.coordinatore || squadra) aggiungi(GENERALE, 'Generale', r.sala || r.coordinatore || r.caposquadra);
    } else if (r.sala || r.coordinatore || squadra) {
        aggiungi(GENERALE, 'Generale', r.sala || r.coordinatore || (squadra && parlaInSquadra), squadra ? { primo_piano: true } : {});
    }
    if (r.sala || r.coordinatore || squadra) aggiungi(AVVISI, 'Avvisi a tutti', r.sala || r.coordinatore);

    for (const d of diretti) {
        if (d.user_id === profilo.id) aggiungi(canaleDiretto(d.user_id), 'Diretto con la sala', true);
        else if (r.sala || r.coordinatore) aggiungi(canaleDiretto(d.user_id), d.nome, true);
    }
    aggiungiPermanenti();
    return [...canali.values()];
}

// Chi ascolta soltanto (l'esterno senza "Può parlare") l'emergenza la manda lo stesso sul suo canale: la squadra,
// il diretto, o il generale quando è l'unico canale (primo_piano). Sugli altri generali e sugli avvisi no, arriverebbe a tutti.
export function puoParlareSu(info, priorita) {
    if (!info) return false;
    if (info.parla) return true;
    return priorita === 'emergenza' && (['squadra', 'diretto'].includes(info.tipo) || (info.tipo === 'generale' && info.primo_piano === true));
}

// Non disturbare scaduto vale come in ascolto: lo scadere non aspetta il giro che lo scrive nel database.
export function statoVoceDi(profilo) {
    const scaduto = profilo.voce_stato_fino && new Date(profilo.voce_stato_fino) <= new Date();
    return scaduto ? 'in_ascolto' : (profilo.voce_stato || 'in_ascolto');
}

export function prioritaConsentita(profilo, canale, priorita) {
    if (tipoCanale(canale) === 'permanente') return priorita === 'normale';
    if (profilo.dispositivo) return priorita === 'normale';
    const r = ruoloVoce(profilo);
    if (priorita === 'emergenza') return true;
    if (canale === AVVISI) return priorita === 'alta';
    if (priorita === 'alta') return r.sala || r.coordinatore;
    return priorita === 'normale';
}

export const apreDiretti = (profilo) => {
    const r = ruoloVoce(profilo);
    return r.sala || r.coordinatore;
};
// Anche un coordinatore fuori dalle squadre: la sala deve poterlo chiamare mentre è in giro.
export const riceveDiretti = (profilo) => profilo.attivo === true && !profilo.dispositivo
    && ((profilo.squadra && !profilo.squadra.coc) || ruoloVoce(profilo).coordinatore);

export function nomeRuoloVoce(profilo) {
    if (profilo.dispositivo) return 'Dispositivo radio';
    const r = ruoloVoce(profilo);
    if (r.coordinatore) return 'Coordinatore';
    if (r.sala) return 'Sala radio';
    if (r.caposquadra) return 'Caposquadra';
    return r.esterno ? 'Esterno' : 'Volontario';
}

// Un dispositivo radio usa la squadra a cui è assegnato, o quella in cui si trova adesso la persona che lo ha.
export async function leggiProfili(pool, ids) {
    if (!ids.length) return new Map();
    const { rows } = await pool.query(`
        SELECT u.id, u.username, u.nome, u.cognome,
               COALESCE(u.is_active, true) AND u.eliminato_il IS NULL AS attivo,
               (EXTRACT(EPOCH FROM u.sessioni_valide_dal) * 1000)::bigint AS valide_dal, u.dispositivo,
               CASE WHEN EXISTS (SELECT 1 FROM utenti_ruoli WHERE user_id = ap.id AND ruolo = 'esterno') THEN ap.voce_parla ELSE u.voce_parla END AS voce_parla,
               u.voce_stato, u.voce_stato_fino, u.voce_casa,
               COALESCE((SELECT json_agg(json_build_object('id', c.id, 'nome', c.nome, 'responsabile', m.responsabile, 'entrato_il', m.entrato_il) ORDER BY c.nome)
                           FROM voce_canali_membri m JOIN voce_canali c ON c.id = m.canale_id
                          WHERE m.user_id = u.id AND c.chiuso_il IS NULL AND (c.scade_il IS NULL OR c.scade_il > NOW())), '[]'::json) AS permanenti,
               ARRAY(SELECT ruolo::text FROM utenti_ruoli WHERE user_id = u.id) AS ruoli,
               ARRAY(SELECT permesso FROM utenti_permessi WHERE user_id = u.id) AS permessi_in_piu,
               s.id AS squadra_id, sm.caposquadra, GREATEST(sm.joined_at, dr.assegnato_il) AS joined_at, s.nome_radio, s.coc
          FROM users u
          LEFT JOIN dispositivi_radio dr ON dr.user_id = u.id AND u.dispositivo
          LEFT JOIN users ap ON ap.id = dr.persona_id AND COALESCE(ap.is_active, true) AND ap.eliminato_il IS NULL
          LEFT JOIN LATERAL (SELECT squadra_id, caposquadra, joined_at FROM squadra_membri
                              WHERE username = CASE WHEN u.dispositivo THEN ap.username ELSE u.username END ORDER BY joined_at DESC NULLS LAST LIMIT 1) sm ON true
          LEFT JOIN squadre s ON s.id = COALESCE(sm.squadra_id, dr.squadra_id)
         WHERE u.id = ANY($1::int[])`, [ids]);
    return new Map(rows.map(u => [u.id, {
        id: u.id,
        username: u.username,
        nome: `${u.nome || ''} ${u.cognome || ''}`.trim() || u.username,
        attivo: u.attivo === true,
        valide_dal: u.valide_dal == null ? null : Number(u.valide_dal),
        dispositivo: u.dispositivo === true,
        voce_parla: u.voce_parla !== false,
        voce_stato: u.voce_stato, voce_stato_fino: u.voce_stato_fino, voce_casa: u.voce_casa, permanenti: u.permanenti,
        ruoli: u.ruoli,
        permessi: permessiDi(u.ruoli, u.permessi_in_piu),
        squadra: u.squadra_id ? {
            id: u.squadra_id, nome_radio: u.nome_radio, coc: u.coc === true,
            caposquadra: u.caposquadra === true, entrato_il: u.joined_at
        } : null
    }]));
}

export async function leggiSquadre(pool) {
    return (await pool.query(
        `SELECT s.id, s.nome_radio, s.nome, (SELECT COUNT(*)::int FROM squadra_membri sm WHERE sm.squadra_id = s.id) AS membri
           FROM squadre s WHERE NOT s.coc ORDER BY s.nome_radio`)).rows;
}

export async function leggiDiretti(pool, emergencyId) {
    if (!emergencyId) return [];
    return (await pool.query(`
        SELECT d.user_id, TRIM(CONCAT(u.nome, ' ', u.cognome)) AS nome
          FROM voce_diretti d JOIN users u ON u.id = d.user_id
         WHERE d.emergency_id = $1 AND d.chiuso_il IS NULL AND COALESCE(u.is_active, true) AND u.eliminato_il IS NULL
         ORDER BY d.aperto_il DESC`, [emergencyId])).rows;
}
