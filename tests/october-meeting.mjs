import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const {build} = createRequire(require.resolve('vite/package.json'))('esbuild');
const {Miniflare} = createRequire(require.resolve('wrangler/package.json'))('miniflare');
const scriptPath = '.sites-runtime/october-test.mjs';
await build({
  entryPoints: ['tests/api-entry.ts'],
  outfile: scriptPath,
  bundle: true,
  format: 'esm',
  external: ['cloudflare:workers'],
});
const mf = new Miniflare({
  modules: true,
  scriptPath,
  compatibilityDate: '2026-05-15',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: ['DB'],
  r2Buckets: ['BUCKET'],
  bindings: {TEST_NOW: String(Date.parse('2026-11-10T02:00:00Z'))},
});
try {
  const db = await mf.getD1Database('DB'),
    fixture = JSON.parse(fs.readFileSync('lib/october-quiz.json'));
  const signatures = new Set();
  for (const ids of Object.values(fixture.sets)) {
    assert.equal(new Set(ids).size, ids === fixture.sets.U01019 ? 9 : 7);
    signatures.add([...ids].sort().join(','));
  }
  assert.equal(signatures.size, 19);
  for (const file of fs
    .readdirSync('drizzle')
    .filter(f => f.endsWith('.sql'))
    .sort())
    for (const sql of fs
      .readFileSync('drizzle/' + file, 'utf8')
      .split('--> statement-breakpoint')
      .map(x => x.trim())
      .filter(Boolean))
      await db.prepare(sql).run();
  for (const [id, role, level, birthDate] of [
    ['U01002', 'super_admin', 'chief', '1990-01-01'],
    ['U01003', 'user', 'chief', '1991-02-02'],
    ['U01009', 'user', 'hr', '1992-03-03'],
    ['U01034', 'user', 'staff', '1993-04-04'],
    ['U01019', 'user', 'chief', '1994-05-05'],
  ]) {
    await db
      .prepare('INSERT INTO members VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(
        id,
        id,
        id,
        id + '@example.org',
        JSON.stringify({birthDate, fullName: id}),
        'test',
        role,
        'active',
        1,
      )
      .run();
    await db
      .prepare('INSERT INTO report_people VALUES (?,?,?,?,?)')
      .bind(id, 'Management', level, null, 1)
      .run();
    await db
      .prepare('INSERT INTO sessions VALUES (?,?,?)')
      .bind(createHash('sha256').update(id).digest('hex'), id, 4102444800)
      .run();
  }
  const call = async (id, path, data) => {
    const res = await mf.dispatchFetch('https://ubu.test/api/' + path, {
      method: data ? 'POST' : 'GET',
      headers: {
        Origin: 'https://ubu.test',
        Cookie: 'ubu_session=' + id,
        'User-Agent': 'Android Mobile',
        'content-type': 'application/json',
      },
      body: data ? JSON.stringify(data) : undefined,
    });
    return {status: res.status, data: await res.json()};
  };
  for (const [id, dob, exportStatus] of [
    ['U01002', '010190', 200],
    ['U01003', '020291', 403],
    ['U01009', '030392', 200],
  ]) {
    assert.equal((await call(id, 'profile/view?member=U01034')).status, 403);
    assert.equal((await call(id, 'profile/unlock', {code: '040493'})).status, 403);
    assert.equal((await call(id, 'profile/unlock', {code: dob})).status, 200);
    assert.equal((await call(id, 'profile/view?member=U01034')).status, 200);
    assert.equal((await call(id, 'profile/export')).status, exportStatus);
  }
  assert.equal((await call('U01034', 'profile/view?member=U01009')).status, 403);
  assert.equal((await call('U01003', 'quiz/start', {mobileApp: true})).status, 403);
  assert.equal((await call('U01034', 'quiz/start', {mobileApp: false})).status, 403);
  const started = await call('U01034', 'quiz/start', {mobileApp: true});
  assert.equal(started.data.questions.length, 7);
  assert.equal(started.data.questions[0].key, undefined);
  assert.equal(
    (await call('U01034', 'quiz/lock', {mobileApp: true, answers: Array(7).fill(0)})).status,
    200,
  );
  assert.equal(
    (
      await call('U01034', 'quiz/submit', {
        mobileApp: true,
        extra: started.data.fields.map(f => (f.type === 'stars' ? '4' : 'Contoh jawaban')),
      })
    ).status,
    200,
  );
  assert.equal((await call('U01009', 'quiz/summary')).status, 403);
  assert.equal((await call('U01002', 'quiz/summary')).data.rows.filter(x => x.submitted).length, 1);
  assert.equal((await call('U01002', 'preview/hr/quiz/sample')).data.fields.length, 8);
  assert.equal((await call('U01034', 'preview/hr/quiz/sample')).status, 403);
  assert.equal((await call('U01003', 'quiz/meeting')).data.rows.length, 1);
  assert.equal((await call('U01009', 'quiz/meeting')).status, 403);

  const deany = await call('U01019', 'quiz/start', {mobileApp: true});
  assert.equal(deany.status, 200);
  assert.equal(deany.data.questions.length, 9);
  assert.equal(deany.data.fields.length, 4);
  assert.match(deany.data.questions[7].prompt, /otomasi/);
  assert.match(deany.data.questions[8].prompt, /Ask Ubu/);
  assert.ok(deany.data.questions.every(q => q.key === undefined));
  assert.match(deany.data.fields.at(-1).label, /pasti berhasil/);
  assert.equal(
    (await call('U01019', 'quiz/lock', {mobileApp: true, answers: Array(7).fill(0)})).status,
    400,
  );
  const keys = fixture.sets.U01019.map(id => fixture.bank[id - 1].key);
  assert.equal((await call('U01019', 'quiz/lock', {mobileApp: true, answers: keys})).status, 200);
  assert.equal(
    (
      await call('U01019', 'quiz/submit', {
        mobileApp: true,
        extra: deany.data.fields.map(() => 'Masukan dan serah terima'),
      })
    ).status,
    200,
  );
  const summary = (await call('U01002', 'quiz/summary')).data.rows.find(
    r => r.employee === 'U01019',
  );
  assert.equal(summary.score, 9);
  assert.equal(summary.total, 9);
  assert.equal(summary.extra.length, 4);

  for (const [id, confirmed] of [
    ['U01034', 1],
    ['U01019', 0],
  ]) {
    await db
      .prepare(
        'INSERT INTO employee_onboarding(employee,member,source,password_changed,confirmed) VALUES (?,?,?,?,?)',
      )
      .bind(id, id, '{}', 1, confirmed)
      .run();
    await db
      .prepare('UPDATE members SET profile=? WHERE id=?')
      .bind(
        JSON.stringify({
          birthDate: '1993-04-04',
          fullName: id,
          nationalId: '1234567890123456',
          idDocument: {key: 'test-id'},
        }),
        id,
      )
      .run();
  }
  const view = (await call('U01003', 'profile/view?member=U01034')).data;
  assert.equal(view.canReview, true);
  assert.equal(view.canHR, false);
  assert.equal(
    (await call('U01003', 'profile/verify', {member: 'U01019', version: 1})).status,
    409,
  );
  assert.equal(
    (await call('U01003', 'profile/verify', {member: 'U01034', version: view.version})).status,
    200,
  );
  assert.equal((await call('U01034', 'profile/review-ready', {})).status, 403);
  assert.equal((await call('U01002', 'profile/review-ready', {})).status, 200);
  assert.equal(
    (
      await db
        .prepare('SELECT confirmed FROM employee_onboarding WHERE member=?')
        .bind('U01019')
        .first()
    ).confirmed,
    0,
  );
  console.log(
    'PASS dated-profile unlock, separated exports, preview restrictions, 19 assignments including Deany website/automation/Ask Ubu, mobile launch and private scoring.',
  );
} finally {
  await mf.dispose();
}
