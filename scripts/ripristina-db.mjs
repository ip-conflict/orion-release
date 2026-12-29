#!/usr/bin/env node
// Ripristino di un dump senza passare dalla pagina Sistema: lo usa l'agente dei container per
// tornare a una versione precedente con i dati di allora.
//   node scripts/ripristina-db.mjs <file .sql.gz>

import { pool } from '../src/db.js';
import { preparaCifratura, usaChiaveDelFile } from '../src/cifratura.js';
import { fotografaAccessi, sistemaAccessi } from '../src/accessiRipristino.js';
import { ripristinaDatabase, verificaArchivio } from '../src/ripristinoDb.js';

const file = process.argv[2];
if (!file) {
    console.error('Uso: node scripts/ripristina-db.mjs <file .sql.gz>');
    process.exit(2);
}
let codice = 0;
try {
    await preparaCifratura().catch(() => usaChiaveDelFile());
    const verifica = await verificaArchivio(file);
    if (!verifica.valido) throw new Error(`Archivio non utilizzabile: ${verifica.motivo}.`);
    const accessi = await fotografaAccessi(pool).catch(e => { console.error(`Accessi di adesso non letti: ${e.message}`); return null; });
    await ripristinaDatabase(file, {
        host: process.env.DB_HOST, porta: process.env.DB_PORT || 5432, utente: process.env.DB_USER,
        database: process.env.DB_DATABASE, password: process.env.DB_PASSWORD || ''
    });
    // I dati sono già tornati: un errore qui si dice, ma non fa credere all'agente che il ripristino sia fallito.
    await sistemaAccessi(pool, accessi).catch(e => console.error(`Sessioni e telefoni di allora non chiusi: ${e.message}`));
    console.log('RIPRISTINATO');
} catch (e) {
    console.error(e.message);
    codice = 1;
}
await pool.end().catch(() => {});
process.exit(codice);
