exports.up = (pgm) => {
    pgm.sql(`
        -- Il tratto da chi parla al server, solo per i messaggi andati in diretta fino alla fine.
        ALTER TABLE voce_messaggi ADD COLUMN IF NOT EXISTS mittente_ms integer;
        ALTER TABLE voce_ascolti ADD COLUMN IF NOT EXISTS riascoltato_il timestamptz;
        CREATE TABLE IF NOT EXISTS voce_arrivi (
            messaggio_id integer NOT NULL REFERENCES voce_messaggi(id) ON DELETE CASCADE,
            user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            arrivato_il timestamptz NOT NULL DEFAULT now(),
            destinatario_ms integer NOT NULL,
            PRIMARY KEY (messaggio_id, user_id)
        );
        CREATE INDEX IF NOT EXISTS voce_arrivi_persona ON voce_arrivi (user_id, arrivato_il DESC);
        CREATE INDEX IF NOT EXISTS voce_messaggi_mittente_ms ON voce_messaggi (autore_id, id DESC) WHERE mittente_ms IS NOT NULL;
    `);
};

exports.down = (pgm) => {
    pgm.sql(`
        DROP INDEX IF EXISTS voce_messaggi_mittente_ms;
        DROP TABLE IF EXISTS voce_arrivi;
        ALTER TABLE voce_ascolti DROP COLUMN IF EXISTS riascoltato_il;
        ALTER TABLE voce_messaggi DROP COLUMN IF EXISTS mittente_ms;
    `);
};
