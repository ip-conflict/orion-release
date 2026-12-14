// Il token degli avvisi del telefono che fa da chiave sopravvive alla chiusura delle sessioni:
// è il canale delle richieste di conferma dell'accesso. Togliendo la chiave se ne va anche lui.

exports.up = (pgm) => {
    pgm.addColumn('token_avvisi', {
        telefono_chiave_id: { type: 'integer', references: 'telefoni_chiave', onDelete: 'CASCADE' }
    }, { ifNotExists: true });
    pgm.createIndex('token_avvisi', 'telefono_chiave_id', { ifNotExists: true, where: 'telefono_chiave_id IS NOT NULL' });
};

exports.down = (pgm) => {
    pgm.dropColumns('token_avvisi', ['telefono_chiave_id'], { ifExists: true });
};
