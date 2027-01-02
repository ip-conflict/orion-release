exports.up = (pgm) => {
    // Le chiamate già fatte restano senza richiamo: all'aggiornamento non deve suonare nessun telefono.
    pgm.sql(`
        ALTER TABLE chiamate
            ADD COLUMN IF NOT EXISTS richiamo_automatico boolean NOT NULL DEFAULT false,
            ADD COLUMN IF NOT EXISTS richiamo_automatico_il timestamptz,
            ADD COLUMN IF NOT EXISTS chiusa_il timestamptz,
            ADD COLUMN IF NOT EXISTS chiusa_da_nome text;
        ALTER TABLE chiamate_persone ADD COLUMN IF NOT EXISTS ricevuta_il timestamptz;
    `);
};

exports.down = (pgm) => {
    pgm.sql(`
        ALTER TABLE chiamate_persone DROP COLUMN IF EXISTS ricevuta_il;
        ALTER TABLE chiamate
            DROP COLUMN IF EXISTS chiusa_da_nome,
            DROP COLUMN IF EXISTS chiusa_il,
            DROP COLUMN IF EXISTS richiamo_automatico_il,
            DROP COLUMN IF EXISTS richiamo_automatico;
    `);
};
