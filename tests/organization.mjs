import {createRequire} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const req = createRequire(import.meta.url),
  {build} = createRequire(req.resolve('vite/package.json'))('esbuild'),
  {Miniflare} = createRequire(req.resolve('wrangler/package.json'))('miniflare');
await build({
  entryPoints: ['tests/api-entry.ts'],
  outfile: '.sites-runtime/organization-test.mjs',
  bundle: true,
  format: 'esm',
  external: ['cloudflare:workers'],
});
const mf = new Miniflare({
  modules: true,
  scriptPath: '.sites-runtime/organization-test.mjs',
  compatibilityDate: '2026-05-15',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: ['DB'],
  r2Buckets: ['BUCKET'],
});
try {
  const db = await mf.getD1Database('DB');
  for (const file of fs
    .readdirSync('drizzle')
    .filter(x => x.endsWith('.sql'))
    .sort())
    for (const sql of fs
      .readFileSync('drizzle/' + file, 'utf8')
      .split('--> statement-breakpoint')
      .map(x => x.trim())
      .filter(Boolean))
      await db.prepare(sql).run();
  const roster = [
    ['owner', 'U01002', 'Management', 'chief', null],
    ['coo', 'U01003', 'Management', 'chief', null],
    ['gm', 'U02001', 'Management', 'general_manager', 'coo'],
    ['manager', 'U02002', 'Management', 'manager', 'gm'],
    ['spv', 'U02003', 'Housekeeping', 'spv', 'manager'],
    ['host', 'U02004', 'Tuan Rumah', 'staff', 'spv'],
    ['hr', 'U02005', 'HR & GA', 'hr', 'manager'],
    ['hrteam', 'U02006', 'HR & GA', 'staff', 'hr'],
    ['sales', 'U02007', 'Sales & CRM', 'staff', null],
    ['intern', 'U02008', 'Creative & Content', 'intern', null],
  ];
  for (const [id, employee, division, level, supervisor] of roster) {
    await db
      .prepare('INSERT INTO members VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(
        id,
        id,
        employee,
        id + '@example.test',
        JSON.stringify({fullName: id}),
        'unused',
        id === 'owner' ? 'super_admin' : 'user',
        'active',
        1,
      )
      .run();
    await db
      .prepare('INSERT INTO report_people VALUES (?,?,?,?,?)')
      .bind(id, division, level, supervisor, 1)
      .run();
    await db
      .prepare('INSERT INTO sessions VALUES (?,?,?)')
      .bind(createHash('sha256').update(id).digest('hex'), id, 4102444800)
      .run();
  }
  const call = async (id, path, data) => {
    const r = await mf.dispatchFetch('https://ubu.test/api/' + path, {
      method: data ? 'POST' : 'GET',
      headers: {
        Cookie: 'ubu_session=' + id,
        Origin: 'https://ubu.test',
        'Content-Type': 'application/json',
      },
      body: data ? JSON.stringify(data) : undefined,
    });
    return {status: r.status, data: await r.json()};
  };
  assert.equal((await call('unknown', 'organization/state')).status, 401);
  let state = (await call('owner', 'organization/state')).data;
  assert.equal(state.canAssign, true);
  assert.equal(state.people.length, 10);
  assert.equal(state.policy.thresholdsConfigured, false);
  assert(state.policy.hierarchy.includes('general_manager'));
  assert.deepEqual(state.policy.learning, ['My Bite', 'Kuis & Survei']);
  assert.equal(
    (
      await db
        .prepare('SELECT COUNT(*) n FROM report_settings WHERE id=?')
        .bind('organization-20261116')
        .first()
    ).n,
    1,
  );
  await call('owner', 'organization/state');
  assert.equal(
    (
      await db
        .prepare('SELECT COUNT(*) n FROM report_settings WHERE id=?')
        .bind('organization-20261116')
        .first()
    ).n,
    1,
  );
  state = (await call('coo', 'organization/state')).data;
  assert.equal(state.context.escalation, true);
  assert.equal(state.canAssign, false);
  state = (await call('sales', 'organization/state')).data;
  assert.equal(state.context.department, 'Sales');
  assert.deepEqual(
    state.people.map(x => x.id),
    ['sales'],
  );
  assert(!JSON.stringify(state).includes('@example'));
  state = (await call('gm', 'organization/state')).data;
  assert(state.people.some(x => x.id === 'host'));
  assert(!state.people.some(x => x.id === 'sales'));
  assert.equal(state.context.label, 'General Manager');
  assert.equal(
    (await call('gm', 'reports/people', {member: 'sales', division: 'Marketing', level: 'manager'}))
      .status,
    403,
  );
  assert.equal(
    (
      await call('owner', 'reports/people', {
        member: 'spv',
        division: 'Housekeeping',
        level: 'spv',
        supervisor: 'host',
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await call('owner', 'reports/people', {
        member: 'manager',
        division: 'Management',
        level: 'manager',
        supervisor: 'gm',
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await call('owner', 'reports/people', {
        member: 'gm',
        division: 'Management',
        level: 'general_manager',
        supervisor: 'manager',
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await call('owner', 'reports/people', {
        member: 'sales',
        division: 'Management',
        level: 'chief',
      })
    ).status,
    403,
  );
  assert.equal(
    (await call('owner', 'reports/people', {member: 'host', division: 'Tuan Rumah', level: 'spv'}))
      .status,
    400,
  );
  assert.equal(
    (
      await call('owner', 'reports/people', {
        member: 'host',
        division: 'Tuan Rumah',
        level: 'staff',
        supervisor: 'hr',
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await call('owner', 'reports/people', {
        member: 'host',
        division: 'Tuan Rumah',
        level: 'staff',
        supervisor: 'spv',
      })
    ).status,
    200,
  );
  const payload = {
    date: '2026-11-10',
    version: 0,
    submit: true,
    data: {tasks: [{task: 'Periksa villa', result: 'Checklist selesai'}], lateReason: 'Test'},
  };
  let r = (await call('host', 'reports/save', payload)).data.report;
  assert(r);
  assert.equal((await call('hrteam', 'reports/detail?id=' + r.id)).status, 403);
  assert.equal(
    (
      await call('host', 'reports/action', {
        id: r.id,
        version: r.version,
        action: 'supervisor_acknowledge',
      })
    ).status,
    403,
  );
  assert.equal(
    (await call('hr', 'reports/action', {id: r.id, version: r.version, action: 'hr_approve'}))
      .status,
    403,
  );
  assert.equal((await call('gm', 'reports/detail?id=' + r.id)).status, 200);
  r = (
    await call('spv', 'reports/action', {
      id: r.id,
      version: r.version,
      action: 'supervisor_acknowledge',
    })
  ).data.report;
  assert.equal(r.status, 'approved');
  assert.equal(
    (await call('hrteam', 'reports/action', {id: r.id, version: r.version, action: 'hr_approve'}))
      .status,
    403,
  );
  r = (await call('hr', 'reports/action', {id: r.id, version: r.version, action: 'hr_approve'}))
    .data.report;
  assert.equal(r.status, 'acknowledged');
  assert.equal(r.approver, 'spv');
  assert.equal(r.acknowledger, 'hr');
  assert.equal((await call('intern', 'recruitment/list')).status, 403);
  console.log(
    'PASS organization: persistent policy; Chief/GM/manager hierarchy; scoped teams; HK host supervisor; no cycles or self approval; no staff promotions; supervisor acknowledgement then HR approval; HR Team denied final approval; no payment limits invented.',
  );
} finally {
  await mf.dispose();
}
