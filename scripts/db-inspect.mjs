// Read-only viewer for the local D1 database.
//
// The local database is a plain SQLite file, so it can be opened with any
// SQLite tool. This script covers the common cases without one.
//
// Usage:
//   node scripts/db-inspect.mjs                    # list all tables + row counts
//   node scripts/db-inspect.mjs members            # show rows of one table
//   node scripts/db-inspect.mjs members --limit 5  # limit rows
//   node scripts/db-inspect.mjs --sql "SELECT * FROM members"
//   node scripts/db-inspect.mjs --schema members    # show column definitions

import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';

const root = fileURLToPath(new URL('../', import.meta.url));
const d1Dir = path.join(root, '.wrangler', 'state', 'v3', 'd1', 'miniflare-D1DatabaseObject');

function findDatabase() {
  if (!fs.existsSync(d1Dir)) return null;
  const file = fs
    .readdirSync(d1Dir)
    .find(name => name.endsWith('.sqlite') && !name.startsWith('metadata'));
  return file ? path.join(d1Dir, file) : null;
}

const file = findDatabase();
if (!file) {
  console.error('Database lokal belum ada. Jalankan `pnpm db:reset` terlebih dahulu.');
  process.exit(1);
}

const db = new DatabaseSync(file, {readOnly: true});
const args = process.argv.slice(2);

const sqlFlag = args.indexOf('--sql');
if (sqlFlag !== -1) {
  const query = args[sqlFlag + 1];
  if (!query) {
    console.error('Masukkan SQL setelah --sql');
    process.exit(1);
  }
  const rows = db.prepare(query).all();
  console.table(rows);
  console.log(`\n${rows.length} baris`);
  process.exit(0);
}

const schemaFlag = args.indexOf('--schema');
if (schemaFlag !== -1) {
  const table = args[schemaFlag + 1];
  if (!table) {
    console.error('Masukkan nama tabel setelah --schema');
    process.exit(1);
  }
  const rows = db.prepare(`PRAGMA table_info(${table})`).all();
  console.log(`\nStruktur tabel ${table}\n`);
  console.table(
    rows.map(r => ({
      kolom: r.name,
      tipe: r.type,
      wajib: r.notnull ? 'ya' : 'tidak',
      default: r.dflt_value,
      pk: r.pk ? 'ya' : '',
    })),
  );
  process.exit(0);
}

const tables = db
  .prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE '\\_%' ESCAPE '\\' ORDER BY name",
  )
  .all()
  .map(r => r.name);

const limitIndex = args.indexOf('--limit');
const limit = limitIndex !== -1 ? Number(args[limitIndex + 1]) : 50;

if (args.length > 0 && !args[0].startsWith('--')) {
  const table = args[0];
  if (!tables.includes(table)) {
    console.error(`Tabel "${table}" tidak ada. Tabel yang tersedia:\n  ${tables.join('\n  ')}`);
    process.exit(1);
  }
  const rows = db.prepare(`SELECT * FROM ${table} LIMIT ?`).all(limit);
  console.log(`\n${table} — ${rows.length} baris ditampilkan (maks ${limit})\n`);
  console.table(rows);
  process.exit(0);
}

console.log(`\nDatabase lokal: ${path.relative(root, file)}\n`);
console.log(`${tables.length} tabel:\n`);

const summary = tables.map(name => {
  const count = db.prepare(`SELECT COUNT(*) AS n FROM ${name}`).get().n;
  return {tabel: name, baris: count};
});

console.table(summary);
console.log('\nLihat isi satu tabel: node scripts/db-inspect.mjs <nama-tabel>');
console.log('Lihat struktur:      node scripts/db-inspect.mjs --schema <nama-tabel>');
console.log('Jalankan SQL bebas:  node scripts/db-inspect.mjs --sql "SELECT ..."');
