// Local development seed for the Ubu Team Sites project.
//
// Applies every Drizzle migration to the local Miniflare D1 database and
// inserts a small set of accounts so the app is usable without production
// data, secrets, or Apps Script.
//
// Usage:
//   node scripts/seed-local.mjs            # migrate + seed
//   node scripts/seed-local.mjs --reset    # wipe local D1 first, then seed
//
// Accounts use the same PBKDF2 format as lib/api/_context.ts so they log in
// through the normal /api/login endpoint.

import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {pbkdf2Sync, randomBytes} from 'node:crypto';

const root = fileURLToPath(new URL('../', import.meta.url));
const persistDir = path.join(root, '.wrangler', 'state');
const configPath = path.join(root, '.sites-runtime', 'wrangler-local.jsonc');
const wrangler = path.join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

const DATABASE_ID = '00000000-0000-4000-8000-000000000000';

const args = process.argv.slice(2);
const reset = args.includes('--reset');

// --- password helpers (mirror lib/api/_context.ts) --------------------

const encoder = new TextEncoder();

function password(plain, salt = randomBytes(16).toString('hex')) {
  const derived = pbkdf2Sync(plain, salt, 100000, 32, 'sha256');
  return `${salt}:${derived.toString('hex')}`;
}

// --- wrangler helpers -------------------------------------------------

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

function runWrangler(extra, {quiet = false} = {}) {
  const out = execFileSync(process.execPath, [wrangler, ...wranglerArgs(extra)], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (!quiet) process.stdout.write(out);
  return out;
}

function runSql(sql) {
  return runWrangler(['--command', sql], {quiet: true});
}

// --- schema ------------------------------------------------------------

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

function resetDatabase() {
  const dir = path.join(persistDir, 'v3', 'd1', 'miniflare-D1DatabaseObject');
  if (!fs.existsSync(dir)) return;
  for (const file of fs.readdirSync(dir)) {
    if (file.endsWith('.sqlite') && !file.startsWith('metadata')) {
      fs.rmSync(path.join(dir, file), {force: true});
    }
  }
}

function applyMigrations() {
  // Migrations are recorded so a second `pnpm db:seed` only applies what is
  // new. Without this the seed aborts on the first CREATE TABLE that already
  // exists, and a later migration is silently never applied to a local
  // database that was seeded before that migration existed.
  runSql(
    'CREATE TABLE IF NOT EXISTS __ubu_migrations(name TEXT PRIMARY KEY, applied INTEGER NOT NULL)',
  );
  const done = new Set(
    (
      runSql('SELECT group_concat(name, ",") AS applied FROM __ubu_migrations').match(
        /"applied":\s*"([^"]*)"/,
      )?.[1] || ''
    )
      .split(',')
      .filter(Boolean),
  );
  const dir = path.join(root, 'drizzle');
  const files = fs
    .readdirSync(dir)
    .filter(name => name.endsWith('.sql'))
    .sort();
  for (const file of files) {
    if (done.has(file)) {
      console.log(`  skipped ${file} (already applied)`);
      continue;
    }
    try {
      runWrangler(['--file', path.join(dir, file)], {quiet: true});
      console.log(`  applied ${file}`);
    } catch (e) {
      // A database seeded before this bookkeeping existed still holds that
      // schema. Treat it as applied instead of failing the whole seed.
      const detail = String(e.stderr || '') + String(e.message || '');
      if (!/already exists/i.test(detail)) throw e;
      console.log(`  marked ${file} (schema already present)`);
    }
    runSql(
      `INSERT OR IGNORE INTO __ubu_migrations(name, applied) VALUES(${quote(file)}, ${now()})`,
    );
  }
}

// --- seed data ---------------------------------------------------------

const now = () => Math.floor(Date.now() / 1000);

// Password for every seeded account. Meets the app rule: 8+ chars with an
// uppercase letter, a lowercase letter and a digit. UBU_DEMO_PASSWORD overrides
// it; the default below is a synthetic local credential for demo accounts only.
const DEMO_PASSWORD = process.env.UBU_DEMO_PASSWORD || 'UbuDemo2026';

const accounts = [
  {
    id: 'seed-owner',
    nickname: 'Kunto',
    employee: 'U01002',
    email: 'kunto@ubu.team',
    role: 'super_admin',
    division: 'Management',
    level: 'general_manager',
    fullName: 'Kunto Isnaini Kuncoro',
    jobTitle: 'General Manager',
  },
  {
    id: 'seed-chief',
    nickname: 'Nandar',
    employee: 'U01003',
    email: 'nandar@ubu.team',
    role: 'admin',
    division: 'Management',
    level: 'chief',
    fullName: 'Nandar Sunandar',
    jobTitle: 'Chief of Operational',
  },
  {
    id: 'seed-hr',
    nickname: 'Vestika',
    employee: 'U01009',
    email: 'vestika@ubu.team',
    role: 'supervisor',
    division: 'HR & GA',
    level: 'hr',
    fullName: 'Vestika Riyanjani',
    jobTitle: 'HRD & Secretary',
  },
  {
    id: 'seed-staff',
    nickname: 'Rahmah',
    employee: 'U01034',
    email: 'rahmah@ubu.team',
    role: 'user',
    division: 'Web & Digital Improvement',
    level: 'staff',
    fullName: 'Rahmah Hidayat',
    jobTitle: 'Digital Marketing',
  },
  {
    id: 'seed-intern',
    nickname: 'Indra',
    employee: 'U01039',
    email: 'indra@ubu.team',
    role: 'user',
    division: 'Web & Digital Improvement',
    level: 'intern',
    fullName: 'Indra Saputra',
    jobTitle: 'Internship',
  },
  {
    id: 'seed-host',
    nickname: 'Tuan Rumah Contoh',
    employee: 'U02001',
    email: 'tuan-rumah@example.test',
    role: 'user',
    division: 'Tuan Rumah',
    level: 'staff',
    fullName: 'Tuan Rumah Contoh',
    jobTitle: 'Tuan Rumah',
  },
];

const staff = [
  {
    id: 'seed-owner',
    employee: 'U01002',
    name: 'Kunto Isnaini Kuncoro',
    category: 'Kantor',
    unit: 'Management',
    division: 'Management',
    level: 'general_manager',
    supervisor: null,
  },
  {
    id: 'seed-chief',
    employee: 'U01003',
    name: 'Nandar Sunandar',
    category: 'Kantor',
    unit: 'Management',
    division: 'Management',
    level: 'chief',
    supervisor: 'seed-owner',
  },
  {
    id: 'seed-hr',
    employee: 'U01009',
    name: 'Vestika Riyanjani',
    category: 'Kantor',
    unit: 'HR & GA',
    division: 'HR & GA',
    level: 'hr',
    supervisor: 'seed-owner',
  },
  {
    id: 'seed-staff',
    employee: 'U01034',
    name: 'Rahmah Hidayat',
    category: 'Kantor',
    unit: 'Web & Digital Improvement',
    division: 'Web & Digital Improvement',
    level: 'staff',
    supervisor: 'seed-chief',
  },
  {
    id: 'seed-intern',
    employee: 'U01039',
    name: 'Indra Saputra',
    category: 'Internship',
    unit: 'Web & Digital Improvement',
    division: 'Web & Digital Improvement',
    level: 'intern',
    supervisor: 'seed-staff',
  },
  {
    id: 'seed-host',
    employee: 'U02001',
    name: 'Tuan Rumah Contoh',
    category: 'Tuan Rumah',
    unit: 'Tuan Rumah',
    division: 'Tuan Rumah',
    level: 'staff',
    supervisor: 'seed-chief',
  },
];

function quote(value) {
  if (value === null || value === undefined) return 'NULL';
  return `'${String(value).replace(/'/g, "''")}'`;
}

function seedAccounts() {
  const hash = password(DEMO_PASSWORD);
  for (const account of accounts) {
    const profile = {
      fullName: account.fullName,
      nickname: account.nickname,
      preferredName: account.nickname,
      employee: account.employee,
      email: account.email,
      jobTitle: account.jobTitle,
      birthDate: '1990-01-01',
      birthPlace: 'Yogyakarta',
      gender: 'male',
      marital: 'single',
      phone: '081234567890',
      mobile: '081234567890',
      nationalId: '3401010101900001',
      address: 'Yogyakarta, Indonesia',
      children: [],
      joinDate: '2026-01-01',
      officeLevel: account.level,
      employeeStatus: 'Aktif',
      media: {},
      employmentManaged: false,
    };
    runSql(
      `INSERT INTO members(id,nickname,employee,email,profile,password,role,status,created)
       VALUES(${quote(account.id)},${quote(account.nickname)},${quote(account.employee)},
              ${quote(account.email)},${quote(JSON.stringify(profile))},${quote(hash)},
              ${quote(account.role)},'active',${now()})
       ON CONFLICT(id) DO UPDATE SET
         nickname=excluded.nickname, email=excluded.email, profile=excluded.profile,
         password=excluded.password, role=excluded.role, status='active'`,
    );
  }
  console.log(`  seeded ${accounts.length} accounts`);
}

function seedStaff() {
  for (const person of staff) {
    runSql(
      `INSERT INTO report_people(member,division,level,supervisor,enabled)
       VALUES(${quote(person.id)},${quote(person.division)},${quote(person.level)},
              ${quote(person.supervisor)},1)
       ON CONFLICT(member) DO UPDATE SET
         division=excluded.division, level=excluded.level,
         supervisor=excluded.supervisor, enabled=1`,
    );
    runSql(
      `INSERT INTO hr_roster(id,name,employee,member,category,unit,email,phone,active,source)
       VALUES(${quote(`roster-${person.id}`)},${quote(person.name)},${quote(person.employee)},
              ${quote(person.id)},${quote(person.category)},${quote(person.unit)},
              ${quote(accounts.find(a => a.id === person.id).email)},'081234567890',1,
              ${quote(`seed:${person.id}`)})
       ON CONFLICT(source) DO UPDATE SET
         name=excluded.name, employee=excluded.employee, member=excluded.member,
         category=excluded.category, unit=excluded.unit, email=excluded.email,
         active=1`,
    );
  }
  console.log(`  seeded ${staff.length} staff assignments`);
}

function seedReviews() {
  const catalog = JSON.parse(fs.readFileSync(path.join(root, 'lib', 'catalog.json'), 'utf8'));
  for (const entry of catalog) {
    runSql(
      `INSERT INTO reviews(id,status) VALUES(${quote(entry.id)},'active')
       ON CONFLICT(id) DO UPDATE SET status='active'`,
    );
  }
  console.log(`  seeded ${catalog.length} catalog reviews`);
}

function seedOrganization() {
  const policy = {
    version: '20261116-001',
    hierarchy: ['chief', 'general_manager', 'manager', 'spv', 'staff', 'intern'],
    departments: [
      'Web & Digital Improvement',
      'HR',
      'Marketing',
      'Sales',
      'Finance',
      'Housekeeping',
      'Operational',
      'Tuan Rumah',
    ],
    chiefEscalationEmployee: 'U01003',
    dailyReport: ['Tim mengirim', 'Acknowledgement supervisor', 'Approval HR'],
    approval: {
      routine: 'Supervisor sesuai mandat',
      significant: 'Manager / General Manager sesuai mandat',
      exceptional: 'Sunandar · Chief of Operational',
    },
    thresholdsConfigured: false,
    learning: ['My Bite', 'Kuis & Survei'],
    recruitment: 'HR → Rekrutmen → Ubu Maker to Be',
    hostSupervisorDepartment: 'Housekeeping',
  };
  runSql(
    `INSERT INTO report_settings(id,data) VALUES('organization-20261116',${quote(JSON.stringify(policy))})
     ON CONFLICT(id) DO UPDATE SET data=excluded.data`,
  );
  runSql(
    `INSERT INTO report_settings(id,data) VALUES('calendar',${quote(JSON.stringify({holidays: [], reviewDays: [1, 2, 3, 4, 5]}))})
     ON CONFLICT(id) DO UPDATE SET data=excluded.data`,
  );
  console.log('  seeded organization policy');
}

// --- main --------------------------------------------------------------

console.log('Seeding local Ubu Team database…');
ensureLocalConfig();
if (reset) {
  console.log('  resetting local D1');
  resetDatabase();
}
applyMigrations();
seedAccounts();
// New local accounts did not exist when migrations first ran. Seed grants idempotently.
runWrangler(['--file', path.join(root, 'drizzle/0009_capabilities.sql')], {quiet: true});
seedStaff();
seedReviews();
seedOrganization();

// Provision schema from migrations, including compatibility tables.
execFileSync(process.execPath, [path.join(root, 'scripts', 'db-schema.mjs')], {
  cwd: root,
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'pipe'],
});

console.log('\nDone. Local accounts seeded (one shared password):');
for (const account of accounts) {
  console.log(`  ${account.employee.padEnd(8)} ${account.nickname.padEnd(8)} ${account.role}`);
}
console.log(
  '\nThe password is the UBU_DEMO_PASSWORD environment value, or the default in this file. It is not printed here.',
);
console.log('Run `pnpm dev` and open http://127.0.0.1:5173/ubu-maker');
