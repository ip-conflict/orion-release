// Il ripristino di un backup: quello buono torna byte per byte, quello manomesso non esegue niente e lascia il database com'era.
// Crea ed elimina un database a parte (DB_DATABASE con _ripristino in fondo): l'utente deve poterne creare.
//   DB_HOST=... DB_PORT=... DB_USER=... DB_PASSWORD=... DB_DATABASE=... node tests/ripristino.mjs

import 'dotenv/config';
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import pg from 'pg';
import { fotografaAccessi, sistemaAccessi } from '../src/accessiRipristino.js';
import { ripristinaDatabase, verificaArchivio } from '../src/ripristinoDb.js';

let falliti = 0;
const verifica = (descr, ok, dettaglio = '') => {
    console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${descr}${ok ? '' : ` -> ${typeof dettaglio === 'string' ? dettaglio : JSON.stringify(dettaglio)}`}`);
    if (!ok) falliti++;
};

const connessione = { host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 5432), user: process.env.DB_USER, password: process.env.DB_PASSWORD };
const NOME = `${process.env.DB_DATABASE}_ripristino`;
const cartella = fs.mkdtempSync(path.join(os.tmpdir(), 'orion-ripristino-'));
const spia = path.join(cartella, 'eseguito');
const perRipristino = { host: connessione.host, porta: connessione.port, utente: connessione.user, password: connessione.password, database: NOME };

const suServizio = async (sql) => {
    const c = new pg.Client({ ...connessione, database: process.env.DB_DATABASE });
    await c.connect();
    try { await c.query(sql); } finally { await c.end(); }
};
const suProva = async (sql) => {
    const c = new pg.Client({ ...connessione, database: NOME });
    await c.connect();
    try { return (await c.query(sql)).rows; } finally { await c.end(); }
};
const archivio = (nome, contenuto) => {
    const file = path.join(cartella, `${nome}.sql.gz`);
    fs.writeFileSync(file, zlib.gzipSync(contenuto));
    return file;
};
const prova = (file) => ripristinaDatabase(file, perRipristino).then(() => null, e => e.message);

console.log('\nRipristino del database');
await suServizio(`DROP DATABASE IF EXISTS ${NOME}`);
await suServizio(`CREATE DATABASE ${NOME}`);
try {
    const TESTO = 'perché\n\\! touch /tmp/no\n\\restrict finto\n\\.\ttab \\ barra';
    await suProva('CREATE TABLE diario (id int PRIMARY KEY, testo text, dati bytea)');
    const c = new pg.Client({ ...connessione, database: NOME });
    await c.connect();
    await c.query('INSERT INTO diario VALUES (1, $1, $2), (2, $3, NULL)', [TESTO, Buffer.from([0, 255, 92, 10]), '\\restrict'.repeat(20000)]);
    await c.end();
    const dump = execFileSync('pg_dump', ['-h', connessione.host, '-p', String(connessione.port), '-U', connessione.user, '--no-owner', NOME],
        { env: { ...process.env, PGPASSWORD: connessione.password || '' }, maxBuffer: 1e8 });
    const prima = await suProva('SELECT id, testo, dati FROM diario ORDER BY id');

    const buono = archivio('buono', dump);
    verifica('un backup di pg_dump supera la verifica', (await verificaArchivio(buono)).valido === true);
    await suProva('DELETE FROM diario');
    verifica('e si ripristina', await prova(buono) === null);
    verifica('con i dati identici, anche quelli che somigliano a comandi di psql',
        JSON.stringify(await suProva('SELECT id, testo, dati FROM diario ORDER BY id')) === JSON.stringify(prima));

    const senzaRestrizione = dump.toString('latin1').split('\n').filter(r => !/^\\(un)?restrict /.test(r)).join('\n');
    verifica('un backup di una versione vecchia, senza \\restrict, si ripristina', await prova(archivio('vecchio', Buffer.from(senzaRestrizione, 'latin1'))) === null);

    const latin1 = Buffer.concat([
        Buffer.from("-- PostgreSQL database dump\nSET client_encoding = 'LATIN1';\nCREATE TABLE public.diario (id int, testo text);\nCOPY public.diario (id, testo) FROM stdin;\n1\tperch"),
        Buffer.from([0xe9]), Buffer.from('\n\\.\n')
    ]);
    verifica('i byte che non sono UTF-8 arrivano intatti', await prova(archivio('latin1', latin1)) === null
        && (await suProva('SELECT testo FROM diario'))[0]?.testo === 'perché');
    await prova(buono);

    const ATTACCHI = {
        'un comando a metà riga': `SELECT 1 \\! touch ${spia}\n;\n`,
        'un comando dentro un finto COPY in un commento': `/*\nCOPY finto FROM stdin;\n*/\n\\! touch ${spia}\n`,
        'un \\unrestrict indovinato a metà riga': `SELECT 1 \\unrestrict abc \\! touch ${spia}\n;\n`,
        'un COPY verso un programma con \\copy': `SELECT 1; \\copy (SELECT 1) TO PROGRAM 'touch ${spia}'\n`,
        'un comando in testa alla riga': `\\! touch ${spia}\n`
    };
    for (const [descr, codice] of Object.entries(ATTACCHI)) {
        const errore = await prova(archivio('manomesso', Buffer.concat([dump, Buffer.from(`\n${codice}`)])));
        verifica(`${descr}: fermato, e il messaggio lo dice`, /comando di psql non ammesso/.test(errore || ''), errore);
        verifica('  niente eseguito e database com\'era', !fs.existsSync(spia) && (await suProva('SELECT count(*)::int AS n FROM diario'))[0].n === 2);
        fs.rmSync(spia, { force: true });
    }

    console.log('\nAccessi dopo il ripristino');
    await suProva('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    const pool = new pg.Pool({ ...connessione, database: NOME });
    pool.on('error', () => {});
    verifica('su un database vuoto non c\'è niente da ricordare', await fotografaAccessi(pool) === null);
    await sistemaAccessi(pool, null);
    await suProva(`
        CREATE TABLE users (id serial PRIMARY KEY, username text, sessioni_valide_dal timestamptz, mfa_attiva boolean DEFAULT false, mfa_segreto text, mfa_attivata_il timestamptz, mfa_ultimo_passo bigint);
        CREATE TABLE branding_settings (setting_key text, setting_value text);
        CREATE TABLE telefoni_chiave (id serial PRIMARY KEY, user_id int, chiave_pubblica text UNIQUE, nome text, creato_il timestamptz, usato_il timestamptz);
        CREATE TABLE token_avvisi (id serial PRIMARY KEY, user_id int, impronta text, telefono_chiave_id int REFERENCES telefoni_chiave(id) ON DELETE CASCADE);
        CREATE TABLE token_rinnovo (user_id int);
        CREATE TABLE mfa_codici_riserva (user_id int, impronta text, usato_il timestamptz);
        INSERT INTO branding_settings VALUES ('cifratura_impronta', 'k1');
        INSERT INTO users (username, mfa_attiva) VALUES ('anna', true), ('bea', false);
        INSERT INTO telefoni_chiave (user_id, chiave_pubblica) VALUES (1, 'buono'), (1, 'perso');
        INSERT INTO token_avvisi (user_id, impronta, telefono_chiave_id) VALUES (1, 'a-buono', 1), (1, 'a-perso', 2);
        INSERT INTO token_rinnovo VALUES (1);
        INSERT INTO mfa_codici_riserva VALUES (1, 'r1', NULL)`);
    const allora = archivio('accessi', execFileSync('pg_dump', ['-h', connessione.host, '-p', String(connessione.port), '-U', connessione.user, '--no-owner', NOME],
        { env: { ...process.env, PGPASSWORD: connessione.password || '' }, maxBuffer: 1e8 }));
    await suProva(`DELETE FROM telefoni_chiave WHERE chiave_pubblica = 'perso'; INSERT INTO telefoni_chiave (user_id, chiave_pubblica) VALUES (1, 'nuovo'), (2, 'di-bea');
        UPDATE users SET mfa_attiva = true WHERE username = 'bea'; UPDATE mfa_codici_riserva SET usato_il = NOW();
        INSERT INTO users (username) VALUES ('dopo'), ('dopo2')`);
    const foto = await fotografaAccessi(pool);
    await prova(allora);
    await sistemaAccessi(pool, foto);
    const telefoni = (await suProva('SELECT chiave_pubblica FROM telefoni_chiave ORDER BY 1')).map(t => t.chiave_pubblica);
    verifica('il telefono tolto dopo il backup non torna, quelli collegati dopo restano', JSON.stringify(telefoni) === '["buono","di-bea","nuovo"]', telefoni);
    const avvisi = (await suProva('SELECT impronta FROM token_avvisi')).map(t => t.impronta);
    verifica('i telefoni ancora collegati continuano a ricevere gli avvisi', JSON.stringify(avvisi) === '["a-buono"]', avvisi);
    const persone = await suProva('SELECT username, mfa_attiva, sessioni_valide_dal IS NOT NULL AS chiuse FROM users ORDER BY id');
    verifica('sessioni chiuse per tutti, e la verifica attivata dopo il backup resta', persone.length === 2 && persone.every(p => p.chiuse && p.mfa_attiva), persone);
    verifica('i token per l\'impronta non tornano', (await suProva('SELECT 1 FROM token_rinnovo')).length === 0);
    verifica('un codice di riserva già usato resta usato', (await suProva('SELECT 1 FROM mfa_codici_riserva WHERE usato_il IS NOT NULL')).length === 1);
    verifica('un nuovo iscritto non prende il numero di chi c\'era prima', (await suProva("INSERT INTO users (username) VALUES ('nuovo') RETURNING id"))[0].id > 4);
    await pool.end();
} catch (e) {
    verifica('prova completata', false, e.message);
} finally {
    await suServizio(`DROP DATABASE IF EXISTS ${NOME} WITH (FORCE)`);
    fs.rmSync(cartella, { recursive: true, force: true });
}

console.log(falliti ? `\n${falliti} prove fallite.` : '\nTutte le prove superate.');
process.exit(falliti ? 1 : 0);
