import {createRequire} from 'node:module';
import {readFileSync, readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url),
  {build} = createRequire(require.resolve('vite/package.json'))('esbuild'),
  {Miniflare} = createRequire(require.resolve('wrangler/package.json'))('miniflare');
await build({
  entryPoints: ['tests/elevate-entry.ts'],
  outfile: '.sites-runtime/elevate-test.mjs',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  external: ['cloudflare:workers'],
});
await build({
  entryPoints: ['lib/elevate.ts'],
  outfile: '.sites-runtime/elevate-pure.mjs',
  bundle: true,
  format: 'esm',
  platform: 'node',
});
const {calendar, shuffled, grade, assignedQuiz} =
  await import('../.sites-runtime/elevate-pure.mjs');
const weeks = JSON.parse(readFileSync('lib/bite-pilot.json', 'utf8'));
for (const lesson of Object.values(weeks)) {
  const packs = new Set();
  for (let slot = 0; slot < 27; slot++) {
    const id = lesson.id + '@v1:' + slot,
      member = 'member-' + slot,
      q = assignedQuiz(lesson, id, member).questions;
    assert.deepEqual(q, assignedQuiz(lesson, id, member).questions);
    assert.equal(q.length, 3);
    packs.add(
      q
        .map(v => v.prompt)
        .sort()
        .join('|'),
    );
    assert.deepEqual(
      grade(
        q,
        q.map(v => v.correct),
      ),
      [2, 2, 2],
    );
  }
  assert.equal(packs.size, 27);
}
const at = s => Date.parse('2026-11-11T' + s + '+07:00');
assert.equal(calendar(at('05:59:59')).minute, 359);
assert.equal(calendar(at('06:00:00')).minute, 360);
assert.equal(calendar(at('15:00:00')).minute, 900);
assert.equal(calendar(at('00:00:00')).date, '2026-11-11');
assert.equal(calendar(at('23:59:59')).week, '2026-11-09');
const sample = JSON.parse(readFileSync('lib/elevate-readings.json', 'utf8'));
const ids = sample.lessons.map(x => x.id);
for (let i = 0; i < 30; i++) {
  const a = shuffled(ids, 'user' + i + ':2026-11-09');
  assert.deepEqual([...a].sort(), [...ids].sort());
  assert.deepEqual(a, shuffled(ids, 'user' + i + ':2026-11-09'));
}
assert.notDeepEqual(shuffled(ids, 'a'), shuffled(ids, 'b'));
assert.deepEqual(grade(sample.lessons[0].questions, [1, 1, null]), [2, 1, 0]);
assert.throws(() => grade(sample.lessons[0].questions, [1, 2, 99]));
const mf = new Miniflare({
  modules: true,
  scriptPath: '.sites-runtime/elevate-test.mjs',
  compatibilityDate: '2026-05-15',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: ['DB'],
});
try {
  const db = await mf.getD1Database('DB');
  for (const f of readdirSync('drizzle')
    .filter(x => x.endsWith('.sql'))
    .sort())
    for (const s of readFileSync('drizzle/' + f, 'utf8')
      .split('--> statement-breakpoint')
      .map(s => s.trim())
      .filter(Boolean))
      await db.prepare(s).run();
  for (const [id, name, employee] of [
    ['staff', 'Staff', 'U10001'],
    ['owner', 'Kunto', 'U01002'],
  ])
    await db
      .prepare('INSERT INTO members VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(id, name, employee, id + '@example.test', '{}', 'test', 'user', 'active', 1)
      .run();
  for (const [id, category, active] of [
    ['staff', 'Kantor', 1],
    ['intern', 'Internship', 1],
    ['former', 'Internship', 0],
    ['villa', 'Villa full-operate', 1],
  ]) {
    if (id !== 'staff')
      await db
        .prepare('INSERT INTO members VALUES (?,?,?,?,?,?,?,?,?)')
        .bind(id, id, id, id + '@example.test', '{}', 'test', 'user', 'active', 1)
        .run();
    await db
      .prepare(
        'INSERT INTO hr_roster(id,name,member,category,unit,email,phone,active) VALUES(?,?,?,?,?,?,?,?)',
      )
      .bind(id, id, id, category, '', '', '', active)
      .run();
  }
  await db
    .prepare("INSERT INTO report_people(member,division,enabled) VALUES('owner','Management',1)")
    .run();
  const call = async (path, data, now = at('08:00:00'), user = 'staff') => {
    const r = await mf.dispatchFetch('https://test/' + path, {
      method: data ? 'POST' : 'GET',
      headers: {'Content-Type': 'application/json', 'x-user': user, 'x-now': String(now)},
      ...(data ? {body: JSON.stringify(data)} : {}),
    });
    return {status: r.status, body: await r.json()};
  };
  const board = await call('elevate/leaderboard');
  assert.deepEqual(board.body.rows.map(p => p.employee).sort(), ['U01002', 'U10001', 'intern']);
  assert.ok(board.body.rows.every(p => p.score === 0));
  for (const user of ['villa', 'former'])
    assert.equal((await call('elevate/state', null, at('08:00:00'), user)).status, 403);
  for (const [date, status, title, source] of [
    ['2026-11-11T08:00', 'upcoming', 'Elevate'],
    ['2026-11-13T05:59', 'upcoming', 'Elevate'],
    ['2026-11-13T06:00', 'open', 'Elevate'],
    ['2026-11-13T17:59', 'open', 'Elevate'],
    ['2026-11-13T18:00', 'closed', 'Elevate'],
    ['2026-11-15T22:59', 'closed', 'Elevate'],
    ['2026-11-15T23:00', 'unavailable', undefined],
    ['2026-11-16T00:00', 'upcoming', 'Atomic Habits'],
    [
      '2026-11-27T09:00',
      'open',
      'Thanks for the Feedback',
      'https://www.f15library.com/books/thanks-for-the-feedback',
    ],
    [
      '2026-12-04T09:00',
      'open',
      'Extreme Ownership',
      'https://www.f15library.com/books/extreme-ownership',
    ],
    ['2026-12-07T06:00', 'unavailable', undefined],
  ]) {
    for (const user of ['staff']) {
      const state = await call('elevate/state', null, Date.parse(date + '+07:00'), user);
      assert.equal(state.body.status, status, JSON.stringify(state));
      assert.equal(state.body.lesson?.title, title);
      if (source) assert.equal(state.body.lesson.source, source);
    }
  }
  for (const [time, expected] of [
    ['05:59', 'upcoming'],
    ['06:00', 'open'],
    ['17:59', 'open'],
    ['18:00', 'closed'],
  ]) {
    const ms = Date.parse('2026-11-13T' + time + '+03:00');
    const state = await call('elevate/state', null, ms, 'owner');
    assert.equal(state.body.status, expected);
    const read = await call(
      'elevate/read',
      {date: '2026-11-13', lessonId: 'capacity', confirm: true},
      ms,
      'owner',
    );
    assert.equal(read.status, expected === 'open' ? 200 : 403);
  }
  const ms = Date.parse('2026-11-13T08:00+07:00'),
    data = {date: '2026-11-13', lessonId: 'capacity', confirm: true};
  assert.equal((await call('elevate/read', data, ms)).status, 200);
  const state = (await call('elevate/state', null, ms)).body;
  const stored = await db
    .prepare("SELECT lesson_id FROM elevate_entries WHERE member='staff' AND date=?")
    .bind(data.date)
    .first();
  const graded = assignedQuiz(weeks['2026-11-09'], stored.lesson_id, 'staff').questions;
  assert.deepEqual(
    state.lesson.questions,
    graded.map(({prompt, options}) => ({prompt, options})),
  );
  assert.equal((await call('elevate/read', data, ms)).status, 200);
  assert.deepEqual(
    (await call('elevate/state', null, ms)).body.lesson.questions,
    state.lesson.questions,
  );
  const submission = {
    ...data,
    answers: [graded[0].correct, (graded[1].correct + 1) % 3, null],
    insight: 'Elevate — satu ide',
    action: 'Coba satu aksi',
  };
  assert.equal((await call('elevate/submit', submission, ms)).body.score, 3);
  assert.equal((await call('elevate/submit', submission, ms)).status, 409);
  assert.equal((await call('elevate/leaderboard', null, ms)).body.rows[0].pilotScore, 3);
  console.log('Pilot windows, roles, grading, duplicate protection and totals passed');
} finally {
  await mf.dispose();
}
