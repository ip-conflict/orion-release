// Il responsabile di un canale permanente può spegnerne la trascrizione: il server smette di
// trascriverlo e toglie i testi già fatti. L'audio resta, e riaccendendo si trascrive di nuovo.

exports.up = (pgm) => {
    pgm.sql(`
        ALTER TABLE voce_canali ADD COLUMN IF NOT EXISTS trascrizione boolean NOT NULL DEFAULT true;
        ALTER TABLE voce_messaggi DROP CONSTRAINT IF EXISTS voce_messaggi_trascrizione_stato_check;
        ALTER TABLE voce_messaggi ADD CONSTRAINT voce_messaggi_trascrizione_stato_check
            CHECK (trascrizione_stato IN ('fatta', 'vuota', 'errore', 'spenta'));
    `);
};

exports.down = (pgm) => {
    pgm.sql(`
        UPDATE voce_messaggi SET trascrizione_stato = NULL WHERE trascrizione_stato = 'spenta';
        ALTER TABLE voce_messaggi DROP CONSTRAINT IF EXISTS voce_messaggi_trascrizione_stato_check;
        ALTER TABLE voce_messaggi ADD CONSTRAINT voce_messaggi_trascrizione_stato_check
            CHECK (trascrizione_stato IN ('fatta', 'vuota', 'errore'));
        ALTER TABLE voce_canali DROP COLUMN IF EXISTS trascrizione;
    `);
};
