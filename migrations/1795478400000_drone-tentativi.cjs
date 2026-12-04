// L'ultimo collegamento arrivato con ogni chiave e com'è finito: il pilota vede solo "connessione fallita".
exports.up = (pgm) => {
    pgm.sql(`
        ALTER TABLE chiavi_drone ADD COLUMN IF NOT EXISTS ultimo_tentativo_il timestamptz;
        ALTER TABLE chiavi_drone ADD COLUMN IF NOT EXISTS ultimo_tentativo_esito text
            CHECK (ultimo_tentativo_esito IN ('in_onda', 'doppione', 'massimo', 'revocata', 'altra_emergenza', 'spento'));
        ALTER TABLE chiavi_drone ADD COLUMN IF NOT EXISTS ultimo_tentativo_ip text;
    `);
};

exports.down = (pgm) => {
    pgm.sql(`
        ALTER TABLE chiavi_drone DROP COLUMN IF EXISTS ultimo_tentativo_ip;
        ALTER TABLE chiavi_drone DROP COLUMN IF EXISTS ultimo_tentativo_esito;
        ALTER TABLE chiavi_drone DROP COLUMN IF EXISTS ultimo_tentativo_il;
    `);
};
