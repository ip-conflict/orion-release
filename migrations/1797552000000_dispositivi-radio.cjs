// Un dispositivo è una riga di users perché messaggi, canali e registri citano un utente.
exports.up = (pgm) => {
    pgm.sql(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS dispositivo BOOLEAN NOT NULL DEFAULT false;
        CREATE TABLE IF NOT EXISTS dispositivi_radio (
            user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            chiave_pubblica TEXT UNIQUE,
            modello VARCHAR(100),
            collegato_il TIMESTAMPTZ,
            codice_impronta VARCHAR(64) UNIQUE,
            codice_a_mano_impronta VARCHAR(64) UNIQUE,
            codice_scade_il TIMESTAMPTZ,
            squadra_id INTEGER REFERENCES squadre(id) ON DELETE SET NULL,
            persona_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
            assegnato_il TIMESTAMP,
            silenzio_avvisato_il TIMESTAMPTZ,
            creato_da INTEGER REFERENCES users(id) ON DELETE SET NULL,
            creato_il TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            CONSTRAINT dispositivi_radio_una_assegnazione CHECK (squadra_id IS NULL OR persona_id IS NULL)
        );
        CREATE INDEX IF NOT EXISTS idx_dispositivi_radio_persona ON dispositivi_radio (persona_id) WHERE persona_id IS NOT NULL;
    `);
};

exports.down = (pgm) => {
    pgm.sql(`
        UPDATE users SET is_active = false, eliminato_il = COALESCE(eliminato_il, NOW()), sessioni_valide_dal = NOW() WHERE dispositivo;
        DROP TABLE IF EXISTS dispositivi_radio;
        ALTER TABLE users DROP COLUMN IF EXISTS dispositivo;
    `);
};
