// I canali permanenti della voce: un messaggio è di un'emergenza oppure di un canale, e il collegamento
// della voce vale per la persona. Lo stato in ascolto, non disturbare, assente sta con la persona.
exports.up = (pgm) => {
    pgm.sql(`
        CREATE TABLE voce_canali (
            id SERIAL PRIMARY KEY,
            nome VARCHAR(60) NOT NULL,
            conservazione_giorni INTEGER NOT NULL DEFAULT 30 CHECK (conservazione_giorni BETWEEN 7 AND 90),
            scade_il TIMESTAMPTZ,
            creato_da INTEGER REFERENCES users(id) ON DELETE SET NULL,
            creato_il TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            chiuso_il TIMESTAMPTZ
        );
        CREATE TABLE voce_canali_membri (
            canale_id INTEGER NOT NULL REFERENCES voce_canali(id) ON DELETE CASCADE,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            responsabile BOOLEAN NOT NULL DEFAULT false,
            entrato_il TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY (canale_id, user_id)
        );
        CREATE TABLE voce_canali_inviti (
            id SERIAL PRIMARY KEY,
            canale_id INTEGER NOT NULL REFERENCES voce_canali(id) ON DELETE CASCADE,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            invitato_da INTEGER REFERENCES users(id) ON DELETE SET NULL,
            creato_il TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            risposta VARCHAR(10) CHECK (risposta IN ('accettato', 'rifiutato', 'ritirato')),
            risposto_il TIMESTAMPTZ
        );
        CREATE UNIQUE INDEX voce_canali_inviti_aperti ON voce_canali_inviti (canale_id, user_id) WHERE risposta IS NULL;

        ALTER TABLE voce_messaggi DROP CONSTRAINT voce_messaggi_tipo_check;
        ALTER TABLE voce_messaggi ADD CONSTRAINT voce_messaggi_tipo_check CHECK (tipo IN ('squadra', 'generale', 'avviso', 'diretto', 'permanente'));
        ALTER TABLE voce_messaggi ALTER COLUMN emergency_id DROP NOT NULL;
        ALTER TABLE voce_messaggi ADD COLUMN canale_permanente_id INTEGER REFERENCES voce_canali(id) ON DELETE CASCADE;
        ALTER TABLE voce_messaggi ADD CONSTRAINT voce_messaggi_di_chi CHECK ((emergency_id IS NULL) <> (canale_permanente_id IS NULL));
        CREATE INDEX voce_messaggi_permanenti ON voce_messaggi (canale_permanente_id, id) WHERE canale_permanente_id IS NOT NULL;

        ALTER TABLE token_voce ALTER COLUMN emergency_id DROP NOT NULL;

        ALTER TABLE users ADD COLUMN voce_stato VARCHAR(16) NOT NULL DEFAULT 'in_ascolto'
            CHECK (voce_stato IN ('in_ascolto', 'non_disturbare', 'assente'));
        ALTER TABLE users ADD COLUMN voce_stato_fino TIMESTAMPTZ;
        ALTER TABLE users ADD COLUMN voce_casa INTEGER REFERENCES voce_canali(id) ON DELETE SET NULL;
    `);
};

exports.down = (pgm) => {
    pgm.sql(`
        ALTER TABLE users DROP COLUMN IF EXISTS voce_casa, DROP COLUMN IF EXISTS voce_stato_fino, DROP COLUMN IF EXISTS voce_stato;
        DELETE FROM token_voce WHERE emergency_id IS NULL;
        ALTER TABLE token_voce ALTER COLUMN emergency_id SET NOT NULL;
        DELETE FROM voce_messaggi WHERE canale_permanente_id IS NOT NULL;
        ALTER TABLE voce_messaggi DROP CONSTRAINT IF EXISTS voce_messaggi_di_chi;
        ALTER TABLE voce_messaggi DROP COLUMN IF EXISTS canale_permanente_id;
        ALTER TABLE voce_messaggi ALTER COLUMN emergency_id SET NOT NULL;
        ALTER TABLE voce_messaggi DROP CONSTRAINT voce_messaggi_tipo_check;
        ALTER TABLE voce_messaggi ADD CONSTRAINT voce_messaggi_tipo_check CHECK (tipo IN ('squadra', 'generale', 'avviso', 'diretto'));
        DROP TABLE IF EXISTS voce_canali_inviti;
        DROP TABLE IF EXISTS voce_canali_membri;
        DROP TABLE IF EXISTS voce_canali;
    `);
};
