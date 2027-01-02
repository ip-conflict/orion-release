exports.up = (pgm) => {
    pgm.sql(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS invito_impronta text;
        CREATE UNIQUE INDEX IF NOT EXISTS users_invito_impronta ON users (invito_impronta) WHERE invito_impronta IS NOT NULL;
    `);
};

exports.down = (pgm) => {
    pgm.sql(`
        DROP INDEX IF EXISTS users_invito_impronta;
        ALTER TABLE users DROP COLUMN IF EXISTS invito_impronta;
    `);
};
