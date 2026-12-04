// La chiave fissa di un drone dell'associazione: senza emergenza, vale per quella aperta finché non la si toglie.
exports.up = (pgm) => {
    pgm.sql(`
        ALTER TABLE chiavi_drone ALTER COLUMN emergency_id DROP NOT NULL;
        CREATE INDEX IF NOT EXISTS chiavi_drone_fisse ON chiavi_drone (creata_il) WHERE emergency_id IS NULL;
        ALTER TABLE chiavi_drone DROP CONSTRAINT IF EXISTS chiavi_drone_ultimo_tentativo_esito_check;
        ALTER TABLE chiavi_drone ADD CONSTRAINT chiavi_drone_ultimo_tentativo_esito_check
            CHECK (ultimo_tentativo_esito IN ('in_onda', 'doppione', 'massimo', 'revocata', 'altra_emergenza', 'nessuna_emergenza', 'spento'));
    `);
};

// Le chiavi fisse non hanno un'emergenza in cui tornare: si tolgono, le riprese restano senza chiave.
exports.down = (pgm) => {
    pgm.sql(`
        DROP INDEX IF EXISTS chiavi_drone_fisse;
        DELETE FROM chiavi_drone WHERE emergency_id IS NULL;
        UPDATE chiavi_drone SET ultimo_tentativo_esito = 'altra_emergenza' WHERE ultimo_tentativo_esito = 'nessuna_emergenza';
        ALTER TABLE chiavi_drone DROP CONSTRAINT IF EXISTS chiavi_drone_ultimo_tentativo_esito_check;
        ALTER TABLE chiavi_drone ADD CONSTRAINT chiavi_drone_ultimo_tentativo_esito_check
            CHECK (ultimo_tentativo_esito IN ('in_onda', 'doppione', 'massimo', 'revocata', 'altra_emergenza', 'spento'));
        ALTER TABLE chiavi_drone ALTER COLUMN emergency_id SET NOT NULL;
    `);
};
