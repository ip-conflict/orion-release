// Chi prende in carico un SOS, quando l'avviso si è allargato e chi l'ha chiuso: un SOS non scade da solo.
exports.up = (pgm) => {
    pgm.sql(`
        CREATE TABLE voce_sos (
            id SERIAL PRIMARY KEY,
            messaggio_id INTEGER NOT NULL UNIQUE REFERENCES voce_messaggi(id) ON DELETE CASCADE,
            emergency_id INTEGER NOT NULL REFERENCES emergencies(id) ON DELETE CASCADE,
            creato_il TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            presa_da_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
            presa_da_nome TEXT,
            presa_il TIMESTAMPTZ,
            allargato_il TIMESTAMPTZ,
            chiuso_da_nome TEXT,
            chiuso_il TIMESTAMPTZ,
            nota TEXT
        );
        CREATE INDEX voce_sos_aperti ON voce_sos (emergency_id) WHERE chiuso_il IS NULL;
        INSERT INTO voce_sos (messaggio_id, emergency_id, creato_il, presa_da_id, presa_da_nome, presa_il, chiuso_il)
        SELECT id, emergency_id, registrato_il, presa_da_id, presa_da_nome, presa_il, presa_il
          FROM voce_messaggi WHERE priorita = 'emergenza';
    `);
};

exports.down = (pgm) => {
    pgm.sql('DROP TABLE IF EXISTS voce_sos');
};
