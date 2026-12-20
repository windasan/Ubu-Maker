import {createRequire} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import {attendanceScript} from './helpers/attendance-script.mjs';

const require = createRequire(import.meta.url);
const {build} = createRequire(require.resolve('vite/package.json'))('esbuild');
const {Miniflare} = createRequire(require.resolve('wrangler/package.json'))('miniflare');
await build({
  entryPoints: ['tests/api-entry.ts'],
  outfile: '.sites-runtime/attendance-api.mjs',
  bundle: true,
  format: 'esm',
  external: ['cloudflare:workers'],
});
const script = attendanceScript();
let outbound = 0,
  malicious = false;
const mf = new Miniflare({
  modules: true,
  scriptPath: '.sites-runtime/attendance-api.mjs',
  compatibilityDate: '2026-05-15',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: ['DB'],
  r2Buckets: ['BUCKET'],
  bindings: {
    UBU_ATTENDANCE_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/attendance-test/exec',
    UBU_ATTENDANCE_SECRET: script.secret,
    UBU_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/email-test/exec',
    UBU_AUTOMATION_SECRET: 'email-secret-is-separate-from-attendance',
  },
  outboundService: async request => {
    outbound++;
    assert.equal(request.url, 'https://script.google.com/macros/s/attendance-test/exec');
    if (malicious)
      return Response.json({
        ok: false,
        owner: malicious === 'owner' ? 'ubu.maker@gmail.com' : 'cyborged30s@gmail.com',
        code: 'INPUT',
        error: 'secret-pin-and-coordinates',
      });
    return Response.json(script.context.doPost({postData: {contents: await request.text()}}));
  },
});
try {
  const db = await mf.getD1Database('DB');
  for (const file of fs
    .readdirSync('drizzle')
    .filter(f => f.endsWith('.sql'))
    .sort())
    for (const sql of fs
      .readFileSync('drizzle/' + file, 'utf8')
      .split('--> statement-breakpoint')
      .map(s => s.trim())
      .filter(Boolean))
      await db.prepare(sql).run();
  const people = [
    ['host-a', 'U02001', 'Tuan rumah', 1, true],
    ['host-b', 'U02002', 'Villa full-operate', 1, true],
    ['host-semi', 'U02003', 'Villa semi-operate', 1, true],
    ['host-both', 'U02004', 'Villa full dan semi-operate', 1, true],
    ['office', 'U09990', 'Kantor', 1, false],
    ['intern', 'U09991', 'Internship', 1, false],
    ['inactive', 'U02991', 'Tuan rumah', 0, false],
    ['unclassified', 'U02992', null, 1, false],
    ['owner', 'U01002', 'Kantor', 1, false],
  ];
  for (const [id, employee, category, active] of people) {
    await db
      .prepare('INSERT INTO members VALUES(?,?,?,?,?,?,?,?,?)')
      .bind(
        id,
        id,
        employee,
        id + '@example.test',
        '{}',
        'unused',
        id === 'owner' ? 'super_admin' : 'user',
        'active',
        1,
      )
      .run();
    await db
      .prepare('INSERT INTO sessions VALUES(?,?,?)')
      .bind(createHash('sha256').update(id).digest('hex'), id, 4102444800)
      .run();
    if (category)
      await db
        .prepare('INSERT INTO hr_roster VALUES(?,?,?,?,?,?,?,?,?,?)')
        .bind(id, id, employee, id, category, 'Villa Test', '', '', active, null)
        .run();
  }
  let sequence = 0;
  const call = (id, path, body, origin = 'https://ubu.test') =>
    mf.dispatchFetch('https://ubu.test/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        Origin: origin,
        Cookie: id ? 'ubu_session=' + id : '',
        'Content-Type': 'application/json',
        'cf-connecting-ip': 'test-' + sequence++,
      },
      ...(body ? {body: JSON.stringify(body)} : {}),
    });
  assert.equal((await call('', 'attendance/state')).status, 401);
  for (const [id, , , , allowed] of people) {
    const me = await (await call(id, 'me')).json();
    assert.equal(me.member.attendance.allowed, allowed, id);
    const before = outbound;
    const response = await call(id, 'attendance/state');
    assert.equal(response.status, !allowed ? 403 : ['host-a'].includes(id) ? 200 : 409, id);
    if (!allowed) assert.equal(outbound, before, 'non-host never reaches the bridge');
  }
  assert.equal((await call('office', 'attendance/record', {member: 'host-a'})).status, 403);
  assert.equal(
    (await call('host-a', 'attendance/challenge', {kind: 'masuk'}, 'https://evil.test')).status,
    403,
  );
  assert.equal(
    (await call('host-a', 'attendance/record', {kind: 'masuk', actor: {member: 'host-b'}})).status,
    400,
  );
  const challengeResponse = await call('host-a', 'attendance/challenge', {kind: 'masuk'});
  assert.equal(challengeResponse.status, 200);
  const challenge = await challengeResponse.json();
  script.advance(2500);
  const input = {
    kind: 'masuk',
    challenge: challenge.challenge,
    clientNow: script.now,
    photo: script.photo,
    operationId: randomUUID(),
    samples: [0, 1000, 2000].map(delta => ({
      lat: -7.8,
      lng: 110.3,
      accuracy: 10,
      timestamp: challenge.issuedAt + delta,
    })),
  };
  const recorded = await call('host-a', 'attendance/record', input);
  assert.equal(recorded.status, 200);
  const receipt = await recorded.json();
  assert.match(receipt.receipt, /^[A-F0-9]{8}$/);
  assert.equal(
    (await call('host-a', 'attendance/record', input)).status,
    200,
    'same exact write can be retried safely',
  );
  const state = await (await call('host-a', 'attendance/state')).json();
  assert(state.today.timeIn);
  const photo = await call('host-a', 'attendance/photo?id=' + state.today.photoIn);
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get('cache-control'), 'private, no-store');
  assert.equal(photo.headers.get('content-type'), 'image/jpeg');
  const month = state.date.slice(0, 7);
  assert.equal(
    (await (await call('host-a', 'attendance/history?month=' + month)).json()).records.length,
    1,
  );
  script.sheets
    .get('staff')
    .appendRow([
      'staff-b',
      'Host B',
      '',
      'pin-test',
      'staff',
      'Villa Test',
      'TRUE',
      '',
      '08:00',
      '17:00',
      '{}',
    ]);
  script.sheets.get('maker_members').appendRow(['host-b', 'U02002', 'staff-b', 'TRUE']);
  assert.equal((await call('host-b', 'attendance/photo?id=' + state.today.photoIn)).status, 404);
  assert.equal(
    (await (await call('host-b', 'attendance/history?month=' + month + '&member=host-a')).json())
      .records.length,
    0,
  );
  assert.equal(
    (
      await call('host-a', 'attendance/leave', {
        start: '2026-02-31',
        end: '2026-03-01',
        kind: 'sakit',
        note: 'test',
        operationId: randomUUID(),
      })
    ).status,
    400,
  );
  malicious = true;
  const rejected = await call('host-a', 'attendance/state');
  assert.equal(rejected.status, 400);
  assert(!(await rejected.text()).includes('secret-pin-and-coordinates'));
  malicious = 'owner';
  assert.equal(
    (await call('host-a', 'attendance/state')).status,
    503,
    'unexpected bridge owner is rejected',
  );
  malicious = false;
  await db.prepare("UPDATE hr_roster SET active=0 WHERE member='host-a'").run();
  assert.equal(
    (await call('host-a', 'attendance/state')).status,
    403,
    'roster revocation applies immediately',
  );
  // Merely assigning an Office employee to the Housekeeping/Tuan Rumah department does not grant access.
  await db
    .prepare('INSERT INTO report_people VALUES(?,?,?,?,?)')
    .bind('office', 'Tuan Rumah', 'staff', null, 1)
    .run();
  assert.equal((await call('office', 'attendance/state')).status, 403);
  console.log(
    'PASS attendance API: Tuan Rumah roster gate, no admin bypass, CSRF/body validation, signed bridge, idempotency and private photo/history isolation',
  );
} finally {
  await mf.dispose();
}
