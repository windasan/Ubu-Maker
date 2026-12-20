import {createRequire} from 'node:module';
import {readFileSync, readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const {build} = createRequire(require.resolve('vite/package.json'))('esbuild');
const {Miniflare} = createRequire(require.resolve('wrangler/package.json'))('miniflare');
await build({
  entryPoints: ['lib/capabilities.ts'],
  outfile: '.sites-runtime/capabilities-lib.mjs',
  bundle: true,
  format: 'esm',
  platform: 'node',
});
await build({
  entryPoints: ['tests/api-entry.ts'],
  outfile: '.sites-runtime/capabilities-api.mjs',
  bundle: true,
  format: 'esm',
  external: ['cloudflare:workers'],
});
const {capabilitiesOf, capabilityDefaults, capabilityEmployees} =
  await import('../.sites-runtime/capabilities-lib.mjs');
const mf = new Miniflare({
  modules: true,
  scriptPath: '.sites-runtime/capabilities-api.mjs',
  compatibilityDate: '2026-05-15',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: ['DB'],
  r2Buckets: ['BUCKET'],
});
const expected = {
  chief: ['U01001', 'U01002', 'U01003'],
  owner: ['U01002'],
  hr_supervisor: ['U01009'],
  hr_view: ['U01003'],
  hr_workspace: ['U01002', 'U01003', 'U01009', 'U01019'],
  employment_manage: ['U01002', 'U01003'],
  recruitment_view: ['U01002', 'U01003', 'U01009', 'U01019'],
  recruitment_edit: ['U01003'],
  employee_card: ['U01002', 'U01003', 'U01009'],
  villa_sender: ['U01002', 'U01003', 'U01009', 'U01032'],
  maintenance: ['U01003', 'U01019'],
  quiz: ['U01001', 'U01002', 'U01003'],
  survey_review: ['U01002', 'U01003', 'U01009', 'U01019'],
  survey_publish: ['U01009'],
  survey_report: ['U01003'],
  survey_strategy: ['U01009', 'U01019'],
  report_summary: ['U01009', 'U01019'],
  pilot: ['U01002', 'U01003', 'U01009', 'U01019'],
  preview_identity: ['U01002'],
  hr_notify: ['U01002', 'U01003'],
};
assert.deepEqual(
  capabilityDefaults,
  expected,
  'compatibility matrix matches the old access checks',
);
try {
  const db = await mf.getD1Database('DB');
  async function apply(file) {
    for (const sql of readFileSync('drizzle/' + file, 'utf8')
      .split('--> statement-breakpoint')
      .map(s => s.trim())
      .filter(Boolean))
      await db.prepare(sql).run();
  }
  for (const file of readdirSync('drizzle')
    .filter(f => f.endsWith('.sql'))
    .sort())
    await apply(file);
  const identities = [
    ...new Set([...Object.values(expected).flat(), 'U09999', 'OTHER-ADMIN', 'NEW-HR', 'INTERN-HR']),
  ];
  for (const employee of identities) {
    const role = ['U01002', 'OTHER-ADMIN'].includes(employee) ? 'super_admin' : 'user';
    await db
      .prepare('INSERT INTO members VALUES(?,?,?,?,?,?,?,?,?)')
      .bind(
        employee,
        employee,
        employee,
        employee + '@example.test',
        '{}',
        'unused',
        role,
        'active',
        1,
      )
      .run();
    await db
      .prepare('INSERT INTO sessions VALUES(?,?,?)')
      .bind(createHash('sha256').update(employee).digest('hex'), employee, 4102444800)
      .run();
    const caps = await capabilitiesOf(db, employee);
    assert.deepEqual(
      caps,
      Object.keys(expected)
        .filter(cap => expected[cap].includes(employee))
        .sort(),
      employee,
    );
  }
  await apply('0009_capabilities.sql');
  const count = (await db.prepare('SELECT count(*) n FROM capabilities').first()).n;
  await apply('0009_capabilities.sql');
  assert.equal((await db.prepare('SELECT count(*) n FROM capabilities').first()).n, count);
  for (const cap of Object.keys(expected))
    assert.deepEqual(await capabilityEmployees(db, cap), [...expected[cap]].sort());
  const call = (employee, path, data) =>
    mf.dispatchFetch('https://ubu.test/api/' + path, {
      method: data ? 'POST' : 'GET',
      headers: {
        Origin: 'https://ubu.test',
        Cookie: 'ubu_session=' + employee,
        'Content-Type': 'application/json',
      },
      ...(data ? {body: JSON.stringify(data)} : {}),
    });
  const override = (employee, cap, granted) =>
    db
      .prepare(
        'INSERT INTO capabilities(member,capability,granted,updated,updated_by) VALUES(?,?,?,1,?) ON CONFLICT(member,capability) DO UPDATE SET granted=excluded.granted',
      )
      .bind(employee, cap, granted, 'test')
      .run();
  for (const employee of identities) {
    const response = await call(employee, 'chief/list');
    assert.equal(
      response.status,
      expected.chief.includes(employee) ? 200 : 403,
      employee + ' chief baseline',
    );
    const verify = await call(employee, 'employee-card/verify', {token: 'synthetic-card-test'});
    assert.equal(
      verify.status,
      expected.employee_card.includes(employee) ? 200 : 403,
      employee + ' card baseline',
    );
    const me = (await (await call(employee, 'me')).json()).member;
    assert.deepEqual(me.caps, await capabilitiesOf(db, employee));
    assert(!('password' in me) && !('email' in me));
  }
  await override('U09999', 'chief', 1);
  assert.equal(
    (await call('U09999', 'chief/list')).status,
    200,
    'grant works in the existing session',
  );
  assert.equal((await (await call('U09999', 'me')).json()).member.chief, true);
  await override('U01003', 'chief', 0);
  assert.equal(
    (await call('U01003', 'chief/list')).status,
    403,
    'revocation overrides compatibility defaults',
  );
  assert(!(await (await call('U01003', 'me')).json()).member.caps.includes('chief'));
  await apply('0009_capabilities.sql');
  assert.equal(
    (await call('U01003', 'chief/list')).status,
    403,
    'seed never restores a revoked grant',
  );
  const chiefEmployees = await capabilityEmployees(db, 'chief');
  assert(
    chiefEmployees.includes('U09999') && !chiefEmployees.includes('U01003'),
    'SQL audience uses the same policy',
  );
  await override('U09999', 'employee_card', 1);
  assert.equal(
    (await call('U09999', 'employee-card/verify', {token: 'synthetic-card-test'})).status,
    200,
  );
  await override('U09999', 'preview_identity', 1);
  assert.equal(
    (await call('U09999', 'preview/hr/me')).status,
    403,
    'capability does not remove the super_admin role gate',
  );
  // HR permissions continue to derive from enabled assignments, including new HR employees.
  for (const [employee, level, enabled] of [
    ['NEW-HR', 'hr', 1],
    ['INTERN-HR', 'intern', 1],
  ]) {
    await db
      .prepare('INSERT INTO report_people VALUES(?,?,?,?,?)')
      .bind(employee, 'HR & GA', level, null, enabled)
      .run();
    const me = (await (await call(employee, 'me')).json()).member;
    assert.equal(me.directory.hrDesk, level !== 'intern');
  }
  await db.prepare("UPDATE report_people SET enabled=0 WHERE member='NEW-HR'").run();
  assert.equal((await (await call('NEW-HR', 'me')).json()).member.directory.hrDesk, false);
  console.log(
    'PASS 20 capability defaults, idempotent migration, immediate grants/revocations, SQL parity, role and HR gates',
  );
} finally {
  await mf.dispose();
}
