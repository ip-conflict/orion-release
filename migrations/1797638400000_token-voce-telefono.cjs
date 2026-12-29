// Il token della radio scade se non si usa, e si spegne insieme al telefono da cui viene.

exports.up = (pgm) => {
    pgm.sql(`
        ALTER TABLE token_voce ADD COLUMN IF NOT EXISTS usato_il timestamptz NOT NULL DEFAULT now();
        ALTER TABLE token_voce ADD COLUMN IF NOT EXISTS sessione varchar(64);
        ALTER TABLE token_voce ADD COLUMN IF NOT EXISTS rinnovo_id integer;
        CREATE INDEX IF NOT EXISTS token_voce_persona ON token_voce (user_id);
    `);
};

exports.down = (pgm) => {
    pgm.sql(`
        DROP INDEX IF EXISTS token_voce_persona;
        ALTER TABLE token_voce DROP COLUMN IF EXISTS rinnovo_id;
        ALTER TABLE token_voce DROP COLUMN IF EXISTS sessione;
        ALTER TABLE token_voce DROP COLUMN IF EXISTS usato_il;
    `);
};
