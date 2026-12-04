// Il ruolo di chi fa la sala radio senza i poteri del coordinatore.
exports.up = (pgm) => {
    pgm.sql("ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'operatore_radio' AFTER 'magazziniere'");
};

// Un valore di un tipo enumerato non si toglie in PostgreSQL senza ricreare il tipo: chi torna indietro lo lascia.
exports.down = () => {};
