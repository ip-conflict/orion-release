exports.up = (pgm) => {
    pgm.sql(`
        CREATE TABLE IF NOT EXISTS corsi_stazioni (
            id serial PRIMARY KEY,
            codice text NOT NULL UNIQUE,
            nome_fonte text NOT NULL,
            fiume text NOT NULL,
            comune text,
            lat double precision NOT NULL,
            lon double precision NOT NULL,
            quota integer,
            nome text NOT NULL,
            attenzione numeric(6,2),
            allarme numeric(6,2),
            salita_cm integer,
            avvisi text NOT NULL DEFAULT 'sempre' CHECK (avvisi IN ('sempre', 'emergenza', 'mai')),
            soglie_fonte jsonb,
            ogni_minuti integer NOT NULL DEFAULT 10,
            avvisato jsonb NOT NULL DEFAULT '{}'::jsonb,
            creata_il timestamptz NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS corsi_misure (
            codice text NOT NULL,
            istante timestamptz NOT NULL,
            livello numeric(7,3),
            portata numeric(10,3),
            PRIMARY KEY (codice, istante)
        );
        CREATE INDEX IF NOT EXISTS corsi_misure_istante ON corsi_misure USING brin (istante);
        CREATE TABLE IF NOT EXISTS corsi_modelli (
            codice text PRIMARY KEY,
            monte text,
            modello jsonb,
            piene integer NOT NULL DEFAULT 0,
            calcolato_il timestamptz NOT NULL DEFAULT NOW()
        );
    `);
};

exports.down = (pgm) => {
    pgm.sql(`
        DROP TABLE IF EXISTS corsi_modelli;
        DROP TABLE IF EXISTS corsi_misure;
        DROP TABLE IF EXISTS corsi_stazioni;
    `);
};
