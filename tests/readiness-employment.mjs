import {createRequire} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const req = createRequire(import.meta.url),
  {build} = createRequire(req.resolve('vite/package.json'))('esbuild'),
  {Miniflare} = createRequire(req.resolve('wrangler/package.json'))('miniflare');
await build({
  entryPoints: ['tests/api-entry.ts'],
  outfile: '.sites-runtime/readiness-test.mjs',
  bundle: true,
  format: 'esm',
  external: ['cloudflare:workers'],
});
const mf = new Miniflare({
  modules: true,
  scriptPath: '.sites-runtime/readiness-test.mjs',
  compatibilityDate: '2026-05-15',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: ['DB'],
  r2Buckets: ['BUCKET'],
});
try {
  const db = await mf.getD1Database('DB');
  const migrate = async file => {
    for (const sql of fs
      .readFileSync('drizzle/' + file, 'utf8')
      .split('--> statement-breakpoint')
      .map(x => x.trim())
      .filter(Boolean))
      await db.prepare(sql).run();
  };
  for (const f of fs
    .readdirSync('drizzle')
    .filter(f => f.endsWith('.sql') && !f.startsWith('0007'))
    .sort())
    await migrate(f);
  for (const id of [
    'U01001',
    'U01002',
    'U01003',
    'U01009',
    'U01019',
    'U01037',
    'U01034',
    'outsider',
    'target',
  ]) {
    await db
      .prepare('INSERT INTO members VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(
        id,
        id,
        id,
        id + '@example.test',
        JSON.stringify({fullName: id}),
        'unused',
        id === 'U01002' || id === 'outsider' ? 'super_admin' : 'user',
        'active',
        1,
      )
      .run();
    await db
      .prepare('INSERT INTO sessions VALUES (?,?,?)')
      .bind(createHash('sha256').update(id).digest('hex'), id, 4102444800)
      .run();
  }
  const resigned = [
    ['cce039f8-84d9-46c6-84da-cf070cd40bb2', 'Wisnu Yoga Wiratama', 'target'],
    ['5e00972f-d3c2-46f3-8f1b-bc2ff9952d0b', 'Dona', null],
    ['9a3bbc55-6668-4f6b-a313-ece780c8bdb2', 'Elang Kertapat', null],
    ['22746672-f5fe-4ea3-953c-68f3de9c0029', 'Heny Wahyuni', null],
  ];
  for (const [id, name, member] of resigned)
    await db
      .prepare('INSERT INTO hr_roster VALUES (?,?,?,?,?,?,?,?,?,?)')
      .bind(
        id,
        name,
        member ? 'target' : null,
        member,
        'Villa semi-operate',
        'Villa test',
        '',
        '',
        1,
        null,
      )
      .run();
  await db
    .prepare(
      'INSERT INTO employee_onboarding(employee,member,source,sent,expires,invite_token,invite_hash) VALUES (?,?,?,?,?,?,?)',
    )
    .bind('target', 'target', '{}', 1, 4102444800, 'old-token', 'old-password')
    .run();
  await migrate('0007_employment_status.sql');
  assert.equal((await db.prepare('SELECT count(*) n FROM hr_roster WHERE active=0').first()).n, 4);
  assert.equal(
    (await db.prepare("SELECT status FROM members WHERE id='target'").first()).status,
    'disabled',
  );
  assert.equal(
    (await db.prepare("SELECT count(*) n FROM sessions WHERE member='target'").first()).n,
    0,
  );
  assert.equal(
    (await db.prepare("SELECT invite_token FROM employee_onboarding WHERE member='target'").first())
      .invite_token,
    null,
  );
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
    return {status: r.status, cache: r.headers.get('cache-control'), data: await r.json()};
  };
  assert.equal((await call('unknown', 'surveys/readiness-2027')).status, 401);
  for (const id of ['U01002', 'U01003', 'U01019', 'U01009']) {
    const r = await call(id, 'surveys/readiness-2027');
    assert.equal(r.status, 200);
    assert.equal(r.data.draft.status, 'draft');
    assert.equal(r.data.draft.pillars.length, 6);
    assert.equal(r.data.draft.directions.length, 4);
    assert.equal(r.data.draft.reporting.length, 5);
    assert.match(r.cache, /no-store/);
    assert.equal((await call(id, 'me')).data.member.surveyReviewer, true);
    assert.equal((await call(id, 'surveys/readiness-2027', {answers: []})).status, 409);
  }
  for (const id of ['U01001', 'U01037', 'U01034', 'outsider']) {
    assert.equal((await call(id, 'surveys/readiness-2027')).status, 403);
    assert.equal((await call(id, 'me')).data.member.surveyReviewer, false);
  }
  await db
    .prepare(
      "INSERT INTO report_people(member,division,level,enabled) VALUES ('U01009','HR','hr',1)",
    )
    .run();
  const id = resigned[1][0];
  let payload = {id, active: true, version: 1, note: 'Kembali bekerja; disetujui HR'};
  for (const who of ['U01019', 'U01037', 'U01034'])
    assert.equal((await call(who, 'employees/access', payload)).status, 403);
  assert.equal((await call('U01003', 'employees/access', payload)).status, 200);
  assert.equal((await call('U01002', 'employees/access', payload)).status, 409);
  let state = (await call('U01002', 'hr-work/status-detail?id=' + id)).data;
  assert.equal(state.active, true);
  assert.equal(state.version, 2);
  assert.equal(state.history.length, 2);
  assert.equal(
    (await call('U01003', 'employees/access', {id, active: false, version: 2})).status,
    400,
  );
  assert.equal(
    (await call('U01003', 'employees/access', {id, active: false, version: 2, reason: 'Lainnya'}))
      .status,
    400,
  );
  assert.equal(
    (
      await call('U01009', 'employees/access', {
        id,
        active: false,
        version: 2,
        reason: 'Mengundurkan diri',
      })
    ).status,
    200,
  );
  // Account and roster are changed together and all onboarding/invitation access is revoked.
  const target = resigned[0][0];
  await db
    .prepare("UPDATE employee_onboarding SET password_changed=1,confirmed=1 WHERE member='target'")
    .run();
  assert.equal(
    (
      await call('U01002', 'employees/access', {
        id: target,
        active: true,
        version: 1,
        note: 'Reaktivasi setelah pemeriksaan HR',
      })
    ).status,
    200,
  );
  await db
    .prepare('INSERT INTO sessions VALUES (?,?,?)')
    .bind(createHash('sha256').update('target').digest('hex'), 'target', 4102444800)
    .run();
  assert.equal((await call('target', 'me')).status, 200);
  assert.equal(
    (
      await call('U01002', 'employees/access', {
        id: target,
        active: false,
        version: 2,
        reason: 'Kedisiplinan',
        note: 'Catatan HR',
      })
    ).status,
    200,
  );
  assert.equal((await call('target', 'me')).data.member, null);
  assert.equal(
    (
      await call('U01003', 'employees/access', {
        id: 'U01002',
        active: false,
        version: 0,
        reason: 'Lainnya',
        note: 'test',
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await call('U01002', 'employees/access', {
        id: 'U01002',
        active: false,
        version: 0,
        reason: 'Lainnya',
        note: 'test',
      })
    ).status,
    403,
  );
  // Imported office staff can be changed without a roster record.
  assert.equal(
    (
      await call('U01003', 'employees/access', {
        id: 'U01034',
        active: false,
        version: 0,
        reason: 'Kontrak selesai',
      })
    ).status,
    200,
  );
  assert.equal(
    (await db.prepare("SELECT status FROM members WHERE id='U01034'").first()).status,
    'disabled',
  );
  console.log(
    'PASS: four exact resignations incl. unregistered staff; account/roster sync, invitation/session revocation; reason validation; version conflicts; office without roster; protected accounts; survey exact four viewers, finance excluded, draft submission blocked.',
  );
} finally {
  await mf.dispose();
}
