// Creates every table the app uses, including the ones normally created
// lazily the first time an endpoint runs.
//
// Migration 0008 declares the 25 formerly runtime-only tables. This local
// utility reads that migration so it cannot drift from a second SQL copy.
// It never connects to production.
//
// Usage:
//   node scripts/db-schema.mjs          # create missing tables only
//   node scripts/db-schema.mjs --drop   # drop the runtime tables first, then recreate

import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const persistDir = path.join(root, '.wrangler', 'state');
const configPath = path.join(root, '.sites-runtime', 'wrangler-local.jsonc');
const wrangler = path.join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

const DATABASE_ID = '00000000-0000-4000-8000-000000000000';
const drop = process.argv.includes('--drop');

// Migration 0008 is also safe on databases already initialized by old handlers.
const RUNTIME_TABLES = fs
  .readFileSync(path.join(root, 'drizzle', '0008_runtime_schema.sql'), 'utf8')
  .replace(/^--(?!>)[^\n]*\n/gm, '')
  .split('--> statement-breakpoint')
  .map(sql => sql.trim().replace(/;$/, ''))
  .filter(Boolean);

function wranglerArgs(extra) {
  return [
    'd1',
    'execute',
    'DB',
    '--local',
    '--persist-to',
    persistDir,
    '--config',
    configPath,
    ...extra,
  ];
}

function runWrangler(extra, quiet = true) {
  const out = execFileSync(process.execPath, [wrangler, ...wranglerArgs(extra)], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (!quiet) process.stdout.write(out);
  return out;
}

function ensureLocalConfig() {
  fs.mkdirSync(path.dirname(configPath), {recursive: true});
  fs.writeFileSync(
    configPath,
    JSON.stringify({
      name: 'ubu-team-local',
      compatibility_date: '2026-05-15',
      compatibility_flags: ['nodejs_compat'],
      d1_databases: [
        {
          binding: 'DB',
          database_name: 'site-creator-d1',
          database_id: DATABASE_ID,
        },
      ],
    }),
  );
}

function tableNames() {
  const out = runWrangler(
    ['--command', "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"],
    false,
  );
  const match = out.match(/\[\s*\{[\s\S]*?"results":\s*\[([\s\S]*?)\]/);
  if (!match) return [];
  return [...match[1].matchAll(/"name":\s*"([^"]+)"/g)].map(m => m[1]);
}

ensureLocalConfig();

if (drop) {
  console.log('Dropping runtime tables…');
  const existing = new Set(tableNames());
  for (const table of RUNTIME_TABLES) {
    const name =
      table.match(/CREATE (?:UNIQUE )?INDEX IF NOT EXISTS \w+ ON (\w+)/)?.[1] ??
      table.match(/CREATE TABLE IF NOT EXISTS (\w+)/)?.[1];
    if (name && existing.has(name)) {
      runWrangler(['--command', `DROP TABLE IF EXISTS ${name}`]);
      console.log(`  dropped ${name}`);
    }
  }
}

const before = new Set(tableNames());
let created = 0;
for (const statement of RUNTIME_TABLES) {
  const name = statement.match(/CREATE TABLE IF NOT EXISTS (\w+)/)?.[1];
  if (name && before.has(name)) continue;
  runWrangler(['--command', statement]);
  if (name) {
    console.log(`  created ${name}`);
    created++;
  }
}

const after = tableNames();
console.log(`\n${created} tabel baru dibuat. Total tabel sekarang: ${after.length}`);
console.log('\nUntuk melihat isinya, buka database ini di tool SQLite apa pun:');
console.log('  .wrangler/state/v3/d1/miniflare-D1DatabaseObject/');
console.log('  (atau jalankan `node scripts/db-inspect.mjs`)');
