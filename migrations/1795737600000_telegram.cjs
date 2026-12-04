// Telegram: chi ha collegato il proprio account, i codici a uso singolo, i messaggi da aggiornare con i conteggi.
exports.up = (pgm) => {
    pgm.sql(`
        CREATE TABLE telegram_persone (
            user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            telegram_id BIGINT NOT NULL UNIQUE,
            categorie TEXT[] NOT NULL DEFAULT '{emergenza,personale}',
            collegato_il TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE telegram_codici (
            impronta TEXT PRIMARY KEY,
            tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('gruppo', 'persona')),
            user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
            scade_il TIMESTAMPTZ NOT NULL
        );
        CREATE TABLE telegram_messaggi (
            id SERIAL PRIMARY KEY,
            chat_id BIGINT NOT NULL,
            message_id BIGINT NOT NULL,
            tipo VARCHAR(12) NOT NULL CHECK (tipo IN ('chiamata', 'attivita', 'emergenza')),
            riferimento_id INTEGER NOT NULL,
            testo TEXT NOT NULL,
            creato_il TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX telegram_messaggi_riferimento ON telegram_messaggi (tipo, riferimento_id);
        ALTER TABLE disponibilita ADD COLUMN via VARCHAR(10);
        ALTER TABLE attivita_persone ADD COLUMN via VARCHAR(10);
    `);
};

exports.down = (pgm) => {
    pgm.sql(`
        ALTER TABLE attivita_persone DROP COLUMN IF EXISTS via;
        ALTER TABLE disponibilita DROP COLUMN IF EXISTS via;
        DROP TABLE IF EXISTS telegram_messaggi;
        DROP TABLE IF EXISTS telegram_codici;
        DROP TABLE IF EXISTS telegram_persone;
    `);
};
