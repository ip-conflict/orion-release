exports.up = (pgm) => {
    pgm.sql(`
        ALTER TABLE beni ADD COLUMN IF NOT EXISTS scorta_minima numeric(12,2) CHECK (scorta_minima >= 0);
        ALTER TABLE modelli_dpi ADD COLUMN IF NOT EXISTS scorta_minima numeric(12,2) CHECK (scorta_minima >= 0);
    `);
    // Solo le installazioni nuove, ancora senza utenti: chi usa già ORION non deve vedersi sparire niente.
    pgm.sql(`
        INSERT INTO branding_settings (setting_key, setting_value, updated_at)
        SELECT 'magazzino_config', '{"modalita":"semplice"}', NOW()
        WHERE NOT EXISTS (SELECT 1 FROM users)
        ON CONFLICT (setting_key) DO NOTHING;
    `);
};

exports.down = (pgm) => {
    pgm.sql(`
        ALTER TABLE modelli_dpi DROP COLUMN IF EXISTS scorta_minima;
        ALTER TABLE beni DROP COLUMN IF EXISTS scorta_minima;
    `);
};
