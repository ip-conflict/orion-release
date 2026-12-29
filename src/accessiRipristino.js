// Un backup riporta indietro anche gli accessi: senza questo, sessioni e telefoni tolti dopo il backup tornerebbero validi.

const COLONNE_MFA = ['mfa_attiva', 'mfa_segreto', 'mfa_attivata_il', 'mfa_ultimo_passo'];

async function esiste(db, tabella, colonna = null) {
    const r = await db.query(
        `SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 AND ($2::text IS NULL OR column_name = $2) LIMIT 1`,
        [tabella, colonna]);
    return r.rowCount > 0;
}

const righe = async (db, tabella, sql) => (await esiste(db, tabella) ? (await db.query(sql)).rows : null);
const improntaCifratura = async (db) =>
    (await righe(db, 'branding_settings', "SELECT setting_value FROM branding_settings WHERE setting_key = 'cifratura_impronta'"))?.[0]?.setting_value ?? null;

// Da chiamare prima del ripristino. Null se qui non c'è un ORION da cui sapere che cosa è stato revocato.
export async function fotografaAccessi(db) {
    if (!await esiste(db, 'users', 'mfa_attiva')) return null;
    const utenti = (await db.query(`SELECT id, username, ${COLONNE_MFA.join(', ')} FROM users`)).rows;
    if (!utenti.length) return null;
    return {
        utenti,
        cifratura: await improntaCifratura(db),
        ultimoId: Number((await db.query("SELECT last_value FROM users_id_seq")).rows[0].last_value),
        telefoni: await righe(db, 'telefoni_chiave', 'SELECT user_id, chiave_pubblica, nome, creato_il, usato_il FROM telefoni_chiave'),
        riserva: await righe(db, 'mfa_codici_riserva', 'SELECT user_id, impronta, usato_il FROM mfa_codici_riserva'),
        avvisi: await righe(db, 'token_avvisi', 'SELECT impronta FROM token_avvisi'),
        radio: await righe(db, 'dispositivi_radio', 'SELECT chiave_pubblica FROM dispositivi_radio WHERE chiave_pubblica IS NOT NULL')
    };
}

async function riportaVerifica(db, foto) {
    const rimasti = (await db.query(
        `SELECT u.id FROM users u JOIN json_to_recordset($1::json) AS p(id int, username text) ON p.id = u.id AND p.username = u.username`,
        [JSON.stringify(foto.utenti.map(({ id, username }) => ({ id, username })))])).rows.map(r => r.id);
    const suoi = new Set(rimasti);
    for (const u of foto.utenti.filter(x => suoi.has(x.id))) {
        await db.query(`UPDATE users SET ${COLONNE_MFA.map((c, i) => `${c} = $${i + 2}`).join(', ')} WHERE id = $1`, [u.id, ...COLONNE_MFA.map(c => u[c])]);
    }
    if (foto.telefoni && await esiste(db, 'telefoni_chiave')) {
        const telefoni = foto.telefoni.filter(t => suoi.has(t.user_id));
        // Non si cancella e riscrive tutto: con un telefono se ne va il suo token degli avvisi, e non riceverebbe più notifiche.
        await db.query('DELETE FROM telefoni_chiave WHERE user_id = ANY($1::int[]) AND NOT (chiave_pubblica = ANY($2::text[]))',
            [rimasti, telefoni.map(t => t.chiave_pubblica)]);
        for (const t of telefoni) {
            await db.query(
                `INSERT INTO telefoni_chiave (user_id, chiave_pubblica, nome, creato_il, usato_il) VALUES ($1, $2, $3, $4, $5)
                 ON CONFLICT (chiave_pubblica) DO NOTHING`, [t.user_id, t.chiave_pubblica, t.nome, t.creato_il, t.usato_il]);
        }
    }
    if (foto.riserva && await esiste(db, 'mfa_codici_riserva')) {
        await db.query('DELETE FROM mfa_codici_riserva WHERE user_id = ANY($1::int[])', [rimasti]);
        for (const c of foto.riserva.filter(x => suoi.has(x.user_id))) {
            await db.query('INSERT INTO mfa_codici_riserva (user_id, impronta, usato_il) VALUES ($1, $2, $3)', [c.user_id, c.impronta, c.usato_il]);
        }
    }
}

// Dopo il ripristino, anche su un database di una versione vecchia a cui mancano tabelle.
export async function sistemaAccessi(pool, foto) {
    const db = await pool.connect();
    try {
        await db.query('BEGIN');
        if (await esiste(db, 'users', 'sessioni_valide_dal')) {
            await db.query('UPDATE users SET sessioni_valide_dal = to_timestamp($1::double precision / 1000)', [Date.now()]);
        }
        for (const tabella of ['token_rinnovo', 'token_voce', 'chiavi_servizio']) {
            if (await esiste(db, tabella)) await db.query(`DELETE FROM ${tabella}`);
        }
        if (foto) {
            // Un id riusato aprirebbe a una persona nuova la sessione di chi è stato iscritto dopo il backup.
            await db.query("SELECT setval('users_id_seq', GREATEST($1::bigint, (SELECT last_value FROM users_id_seq)))", [foto.ultimoId]);
            // I telefoni ancora collegati continuano a ricevere gli avvisi, anche prima di rifare l'accesso.
            if (foto.avvisi && await esiste(db, 'token_avvisi')) {
                await db.query('DELETE FROM token_avvisi WHERE NOT (impronta = ANY($1::text[]))', [foto.avvisi.map(a => a.impronta)]);
            }
            if (foto.radio && await esiste(db, 'dispositivi_radio')) {
                await db.query(
                    `UPDATE dispositivi_radio SET chiave_pubblica = NULL, codice_impronta = NULL, codice_a_mano_impronta = NULL, codice_scade_il = NULL
                      WHERE chiave_pubblica IS NULL OR NOT (chiave_pubblica = ANY($1::text[]))`, [foto.radio.map(d => d.chiave_pubblica)]);
            }
            // Con un'altra chiave dei dati i segreti di adesso non si leggerebbero: resta la verifica del backup.
            if (foto.cifratura === await improntaCifratura(db) && await esiste(db, 'users', 'mfa_attiva')) await riportaVerifica(db, foto);
        }
        await db.query('COMMIT');
    } catch (e) {
        await db.query('ROLLBACK').catch(() => {});
        throw e;
    } finally {
        db.release();
    }
}
