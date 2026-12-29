exports.up = (pgm) => {
    pgm.sql(`
        -- Due aperture nello stesso istante ne lasciavano due: resta quella con cui lavora il server, la più recente.
        UPDATE emergencies SET status = 'CLOSED', end_time = COALESCE(end_time, NOW())
         WHERE status = 'ACTIVE' AND id <> (SELECT id FROM emergencies WHERE status = 'ACTIVE' ORDER BY start_time DESC NULLS LAST, id DESC LIMIT 1);
        CREATE UNIQUE INDEX IF NOT EXISTS una_sola_emergenza_attiva ON emergencies ((true)) WHERE status = 'ACTIVE';
        ALTER TABLE posizioni_squadre ADD COLUMN IF NOT EXISTS precisione_m INTEGER;
    `);
};

exports.down = (pgm) => {
    pgm.sql(`
        ALTER TABLE posizioni_squadre DROP COLUMN IF EXISTS precisione_m;
        DROP INDEX IF EXISTS una_sola_emergenza_attiva;
    `);
};
