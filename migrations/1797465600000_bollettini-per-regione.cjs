// Lo stesso bollettino nazionale si salva una volta per Regione: cambiandola, quello in vigore serve anche per la nuova.
exports.up = (pgm) => {
    pgm.dropConstraint('bollettini_allerta', 'bollettini_allerta_chiave_key');
    pgm.addConstraint('bollettini_allerta', 'bollettini_allerta_chiave_regione', { unique: ['chiave', 'regione'] });
};

exports.down = (pgm) => {
    pgm.sql(`DELETE FROM bollettini_allerta b USING bollettini_allerta altro
              WHERE altro.chiave = b.chiave AND altro.id > b.id`);
    pgm.dropConstraint('bollettini_allerta', 'bollettini_allerta_chiave_regione');
    pgm.addConstraint('bollettini_allerta', 'bollettini_allerta_chiave_key', { unique: ['chiave'] });
};
