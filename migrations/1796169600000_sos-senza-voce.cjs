// L'SOS vive da solo: parte anche a voce spenta o senza emergenza aperta, e resta se il messaggio vocale non arriva.
exports.up = (pgm) => {
    pgm.sql(`
        ALTER TABLE voce_sos DROP CONSTRAINT voce_sos_messaggio_id_fkey;
        ALTER TABLE voce_sos
            ALTER COLUMN messaggio_id DROP NOT NULL,
            ALTER COLUMN emergency_id DROP NOT NULL,
            ADD CONSTRAINT voce_sos_messaggio_id_fkey FOREIGN KEY (messaggio_id) REFERENCES voce_messaggi(id) ON DELETE SET NULL,
            ADD COLUMN uuid UUID,
            ADD COLUMN autore_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
            ADD COLUMN autore_nome TEXT,
            ADD COLUMN autore_squadra TEXT,
            ADD COLUMN squadra_id INTEGER REFERENCES squadre(id) ON DELETE SET NULL,
            ADD COLUMN annullato_il TIMESTAMPTZ,
            ADD COLUMN eventi JSONB NOT NULL DEFAULT '[]'::jsonb;
        UPDATE voce_sos s
           SET uuid = m.uuid, autore_id = m.autore_id, autore_nome = m.autore_nome, autore_squadra = m.autore_squadra, squadra_id = m.squadra_id
          FROM voce_messaggi m WHERE m.id = s.messaggio_id;
        UPDATE voce_sos SET uuid = gen_random_uuid() WHERE uuid IS NULL;
        ALTER TABLE voce_sos ALTER COLUMN uuid SET NOT NULL, ADD CONSTRAINT voce_sos_uuid_key UNIQUE (uuid);
        CREATE INDEX voce_sos_autore_aperto ON voce_sos (autore_id) WHERE chiuso_il IS NULL;

        CREATE TABLE sos_posizioni (
            id BIGSERIAL PRIMARY KEY,
            sos_id INTEGER NOT NULL REFERENCES voce_sos(id) ON DELETE CASCADE,
            latitudine DOUBLE PRECISION NOT NULL,
            longitudine DOUBLE PRECISION NOT NULL,
            rilevata_il TIMESTAMPTZ NOT NULL
        );
        CREATE INDEX sos_posizioni_sos ON sos_posizioni (sos_id, rilevata_il);
        INSERT INTO sos_posizioni (sos_id, latitudine, longitudine, rilevata_il)
        SELECT s.id, m.latitudine, m.longitudine, m.registrato_il
          FROM voce_sos s JOIN voce_messaggi m ON m.id = s.messaggio_id
         WHERE s.chiuso_il IS NULL AND m.latitudine IS NOT NULL AND m.longitudine IS NOT NULL;
    `);
};

exports.down = (pgm) => {
    pgm.sql(`
        DROP TABLE IF EXISTS sos_posizioni;
        DELETE FROM voce_sos WHERE messaggio_id IS NULL OR emergency_id IS NULL;
        DROP INDEX IF EXISTS voce_sos_autore_aperto;
        ALTER TABLE voce_sos DROP CONSTRAINT voce_sos_messaggio_id_fkey;
        ALTER TABLE voce_sos
            ALTER COLUMN messaggio_id SET NOT NULL,
            ALTER COLUMN emergency_id SET NOT NULL,
            ADD CONSTRAINT voce_sos_messaggio_id_fkey FOREIGN KEY (messaggio_id) REFERENCES voce_messaggi(id) ON DELETE CASCADE,
            DROP COLUMN uuid, DROP COLUMN autore_id, DROP COLUMN autore_nome, DROP COLUMN autore_squadra,
            DROP COLUMN squadra_id, DROP COLUMN annullato_il, DROP COLUMN eventi;
    `);
};
