// Una riga per telefono che può rinnovare da sé la sessione ridotta di chi è in squadra.
exports.up = (pgm) => {
    pgm.sql(`
        CREATE TABLE IF NOT EXISTS chiavi_servizio (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            chiave_pubblica TEXT NOT NULL UNIQUE,
            dispositivo VARCHAR(100),
            sessione VARCHAR(64),
            rinnovo_id INTEGER,
            creata_il TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            verificata_il TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            usata_il TIMESTAMPTZ
        );
        CREATE INDEX IF NOT EXISTS idx_chiavi_servizio_persona ON chiavi_servizio (user_id);
    `);
};

exports.down = (pgm) => {
    pgm.sql('DROP TABLE IF EXISTS chiavi_servizio;');
};
