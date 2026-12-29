// Legato all'assegnazione: tolta quella, il percorso sparisce con lei.
exports.up = (pgm) => {
    pgm.sql(`
        CREATE TABLE percorsi_squadre (
            assignment_id INTEGER PRIMARY KEY REFERENCES report_team_assignments(assignment_id) ON DELETE CASCADE,
            linea JSONB NOT NULL,
            metri INTEGER NOT NULL,
            secondi INTEGER NOT NULL,
            navigatore TEXT NOT NULL CHECK (navigatore IN ('google', 'orion')),
            evita INTEGER[] NOT NULL DEFAULT '{}',
            attraversa INTEGER[] NOT NULL DEFAULT '{}',
            scelto_da INTEGER REFERENCES users(id) ON DELETE SET NULL,
            scelto_il TIMESTAMPTZ NOT NULL
        );
    `);
};

exports.down = (pgm) => {
    pgm.sql('DROP TABLE IF EXISTS percorsi_squadre;');
};
