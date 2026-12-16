// Creates every table the app uses, including the ones normally created
// lazily the first time an endpoint runs.
//
// The application declares 25 extra tables with `CREATE TABLE IF NOT EXISTS`
// inside request handlers (lib/hr-access.ts, lib/hiring.ts, and so on). That
// means a fresh database is missing 18 tables until someone happens to open
// the matching screen. This script provisions all of them up front so the
// schema can be inspected in full.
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

// Extracted verbatim from the CREATE TABLE statements in lib/*.ts.
const RUNTIME_TABLES = [
  `CREATE TABLE IF NOT EXISTS hr_changes(id TEXT PRIMARY KEY,kind TEXT NOT NULL,target TEXT NOT NULL,payload TEXT NOT NULL,before_data TEXT NOT NULL,version INTEGER NOT NULL,actor TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',reviewer TEXT,note TEXT NOT NULL,review_note TEXT NOT NULL DEFAULT '',marker TEXT NOT NULL DEFAULT '',created INTEGER NOT NULL,updated INTEGER NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS hr_change_pending ON hr_changes(kind,target) WHERE status='pending'`,
  `CREATE TABLE IF NOT EXISTS hr_revisions(id TEXT PRIMARY KEY,version INTEGER NOT NULL DEFAULT 0,marker TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS hr_person_details(id TEXT PRIMARY KEY,data TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS maker_notifications(id TEXT PRIMARY KEY,recipient TEXT NOT NULL,kind TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,target TEXT NOT NULL,created INTEGER NOT NULL,seen INTEGER NOT NULL DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS maker_notifications_recipient ON maker_notifications(recipient,created)`,
  `CREATE TABLE IF NOT EXISTS hiring_positions(id TEXT PRIMARY KEY,title TEXT NOT NULL,department TEXT NOT NULL,description TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open',created INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS hiring_candidates(id TEXT PRIMARY KEY,position TEXT NOT NULL,data TEXT NOT NULL,stage TEXT NOT NULL DEFAULT 'screening',version INTEGER NOT NULL DEFAULT 1,created INTEGER NOT NULL,updated INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS hiring_events(id TEXT PRIMARY KEY,candidate TEXT NOT NULL,actor TEXT NOT NULL,stage TEXT NOT NULL,note TEXT NOT NULL,created INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS hiring_web_ai_submissions(candidate TEXT PRIMARY KEY,member TEXT NOT NULL,receipt TEXT NOT NULL,answers TEXT NOT NULL,created INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS recruitment_submissions (code TEXT PRIMARY KEY, receipt TEXT NOT NULL UNIQUE, name TEXT NOT NULL, data TEXT NOT NULL, submitted_at INTEGER NOT NULL, penalty INTEGER NOT NULL, email_status TEXT NOT NULL DEFAULT 'pending', email_sent_at INTEGER)`,
  `CREATE TABLE IF NOT EXISTS recruitment_reviews (code TEXT NOT NULL, reviewer TEXT NOT NULL, scores TEXT NOT NULL, note TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(code,reviewer))`,
  `CREATE TABLE IF NOT EXISTS maintenance_owner (token TEXT PRIMARY KEY, villa TEXT NOT NULL, sender TEXT NOT NULL, phone TEXT NOT NULL, details TEXT NOT NULL, expires INTEGER NOT NULL, response TEXT, submitted TEXT)`,
  `CREATE TABLE IF NOT EXISTS maintenance_policy (id INTEGER PRIMARY KEY, payload TEXT NOT NULL, actor TEXT NOT NULL, published TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS chief_decisions(id TEXT PRIMARY KEY,title TEXT NOT NULL,decision TEXT NOT NULL,due TEXT NOT NULL,priority TEXT NOT NULL,status TEXT NOT NULL,pic TEXT NOT NULL,note TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,updated INTEGER,actor TEXT,marker TEXT)`,
  `CREATE TABLE IF NOT EXISTS creative_cards (id TEXT PRIMARY KEY,kind TEXT NOT NULL,title TEXT NOT NULL,note TEXT NOT NULL,person TEXT NOT NULL,day TEXT NOT NULL,detail TEXT NOT NULL,author TEXT NOT NULL,closed INTEGER NOT NULL DEFAULT 0,version INTEGER NOT NULL DEFAULT 1,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS studio_details(card TEXT PRIMARY KEY,villa TEXT NOT NULL,photo TEXT NOT NULL,pillar TEXT NOT NULL,caption TEXT NOT NULL, destination TEXT NOT NULL DEFAULT '',version INTEGER NOT NULL DEFAULT 1)`,
  `CREATE TABLE IF NOT EXISTS studio_entries(id TEXT PRIMARY KEY,card TEXT NOT NULL,kind TEXT NOT NULL,title TEXT NOT NULL,note TEXT NOT NULL,person TEXT NOT NULL,day TEXT NOT NULL,detail TEXT NOT NULL,author TEXT NOT NULL,closed INTEGER NOT NULL DEFAULT 0,version INTEGER NOT NULL DEFAULT 1,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS maker_card_tokens(member TEXT PRIMARY KEY,token TEXT UNIQUE,expires INTEGER)`,
  `CREATE TABLE IF NOT EXISTS maker_demo_accounts(employee TEXT PRIMARY KEY, password TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1)`,
  `CREATE TABLE IF NOT EXISTS maker_demo_sessions(token TEXT PRIMARY KEY, employee TEXT NOT NULL, version INTEGER NOT NULL, expires INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS maker_survey_config (id TEXT PRIMARY KEY,live INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS maker_survey_answers (kind TEXT,member TEXT,answers TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(kind,member))`,
  `CREATE TABLE IF NOT EXISTS quiz_oct26(member TEXT PRIMARY KEY,started INTEGER NOT NULL,locked INTEGER,answers TEXT,score INTEGER,submitted INTEGER,extra TEXT)`,
  `CREATE TABLE IF NOT EXISTS quiz_oct26_shared(member TEXT PRIMARY KEY)`,
  `CREATE TABLE IF NOT EXISTS bite_push (endpoint TEXT PRIMARY KEY,member TEXT NOT NULL,last_event TEXT DEFAULT '',lease INTEGER DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS bite_push_key (id INTEGER PRIMARY KEY, jwk TEXT NOT NULL, public TEXT NOT NULL)`,
];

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

ensureLocalConfig();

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
