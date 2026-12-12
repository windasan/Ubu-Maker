import {createRequire} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash, pbkdf2Sync} from 'node:crypto';
const require = createRequire(import.meta.url);
const {build} = createRequire(require.resolve('vite/package.json'))('esbuild');
const {Miniflare} = createRequire(require.resolve('wrangler/package.json'))('miniflare');
await build({
  entryPoints: ['tests/api-entry.ts'],
  outfile: '.sites-runtime/staff-transition-test.mjs',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  external: ['cloudflare:workers'],
});
const mf = new Miniflare({
  modules: true,
  scriptPath: '.sites-runtime/staff-transition-test.mjs',
  compatibilityDate: '2026-05-15',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: ['DB'],
  r2Buckets: ['BUCKET'],
});
try {
  const db = await mf.getD1Database('DB'),
    run = (sql, ...values) =>
      db
        .prepare(sql)
        .bind(...values)
        .run(),
    one = (sql, ...values) =>
      db
        .prepare(sql)
        .bind(...values)
        .first();
  for (const file of fs
    .readdirSync('drizzle')
    .filter(f => f.endsWith('.sql'))
    .sort())
    for (const sql of fs
      .readFileSync('drizzle/' + file, 'utf8')
      .split('--> statement-breakpoint')
      .map(x => x.trim())
      .filter(Boolean))
      await run(sql);
  const pass = 'Original123',
    salt = 'test-salt',
    pw = salt + ':' + pbkdf2Sync(pass, salt, 100000, 32, 'sha256').toString('hex');
  const digest = v => createHash('sha256').update(v).digest('hex');
  const expiry = Math.floor(Date.now() / 1000) + 3600;
  for (const [id, employee, name, role] of [
    ['owner', 'U01002', 'Test Owner', 'super_admin'],
    ['nandar', 'U01003', 'Test Chief', 'user'],
    ['intern', 'U03014', 'Test Intern', 'user'],
    ['former', 'U01019', 'Test Former', 'user'],
  ]) {
    const p = {
      fullName: name,
      jobTitle: id === 'intern' ? 'Internship' : id === 'former' ? 'General Manager' : 'Staff',
      birthDate: '1990-01-02',
      phone: '+628111111111',
      joinDate: '2026-09-16',
    };
    await run(
      'INSERT INTO members VALUES(?,?,?,?,?,?,?,?,?)',
      id,
      employee,
      employee,
      id + '@example.test',
      JSON.stringify(p),
      pw,
      role,
      'active',
      1,
    );
    await run('INSERT INTO sessions VALUES(?,?,?)', digest(id + '-session'), id, expiry);
  }
  await run(
    'INSERT INTO hr_roster VALUES(?,?,?,?,?,?,?,?,?,NULL)',
    'intern-roster',
    'Test Intern',
    'U03014',
    'intern',
    'Internship',
    'Operations',
    'intern@example.test',
    '628111111111',
    1,
  );
  await run(
    'INSERT INTO report_people VALUES(?,?,?,?,?)',
    'intern',
    'Operations',
    'intern',
    null,
    1,
  );
  await run('INSERT INTO profile_state(member,verified) VALUES (?,1)', 'intern');
  const call = async (path, data, cookie = 'owner-session', ip = 'test') => {
    let headers = {
        Origin: 'https://ubu.test',
        cookie: 'ubu_session=' + cookie,
        'cf-connecting-ip': ip,
      },
      body = data ? JSON.stringify(data) : undefined;
    if (data) headers['Content-Type'] = 'application/json';
    if (data instanceof FormData) {
      const packed = new Request('https://ubu.test', {method: 'POST', body: data});
      body = new Uint8Array(await packed.arrayBuffer());
      headers['Content-Type'] = packed.headers.get('content-type');
    }
    const res = await mf.dispatchFetch('https://ubu.test/api/' + path, {
      method: data ? 'POST' : 'GET',
      body,
      headers,
    });
    const value = res.headers.get('content-type')?.includes('application/json')
      ? await res.json()
      : new Uint8Array(await res.arrayBuffer());
    return {
      status: res.status,
      value,
      cookie: res.headers.get('set-cookie')?.match(/ubu_session=([^;]+)/)?.[1],
    };
  };
  const ok = async task => {
    const x = await task;
    assert.equal(x.status, 200, JSON.stringify(x.value));
    return x;
  };
  const move = {id: 'intern-roster', joinDate: '2026-12-01'};
  assert.equal((await call('staff-transition/promote', move, 'intern-session')).status, 403);
  const moved = (await ok(call('staff-transition/promote', move))).value;
  assert.equal((await one('SELECT status FROM members WHERE id=?', 'intern')).status, 'disabled');
  assert.equal(
    (await one('SELECT enabled FROM report_people WHERE member=?', 'intern')).enabled,
    0,
  );
  assert.equal((await call('me', null, 'intern-session')).value.member, null);
  assert.equal((await call('staff-transition/promote', move)).status, 409);
  const newStaff = await one('SELECT * FROM members WHERE employee=?', moved.employee);
  assert.equal(newStaff.email, 'intern@example.test');
  assert.equal(JSON.parse(newStaff.profile).joinDate, '2026-12-01');
  assert.equal(
    (await one('SELECT level FROM report_people WHERE member=?', newStaff.id)).level,
    'staff',
  );
  assert.equal(
    (await one('SELECT confirmed FROM employee_onboarding WHERE employee=?', moved.employee))
      .confirmed,
    0,
  );
  const wa = (await ok(call('staff-transition/wa', {id: moved.id}))).value;
  assert(!wa.message.includes('Password sementara'));
  const token = wa.message.match(/#activate=([a-f0-9]+)\b/)[1];
  const loginData = {employee: moved.employee, token, password: 'OnlyMyOwn42'};
  assert.equal((await call('onboarding/activate-wa', loginData, '', 'guest')).status, 401);
  await ok(call('staff-transition/wa', {id: moved.id, version: wa.version, confirm: true}));
  assert.equal(
    (await call('onboarding/activate-wa', {...loginData, token: '0'.repeat(64)}, '', 'guest'))
      .status,
    401,
  );
  await ok(call('onboarding/activate-wa', loginData, '', 'guest'));
  assert.equal((await call('onboarding/activate-wa', loginData, '', 'guest')).status, 401);
  const inviteLogin = await ok(
    call('login', {employee: moved.employee, password: 'OnlyMyOwn42'}, '', 'guest'),
  );
  assert.equal(inviteLogin.value.member.onboarding.confirmationRequired, true);
  assert.equal((await call('employees', null, inviteLogin.cookie)).status, 403);
  await ok(call('hiring/state'));
  await run(
    'INSERT INTO hiring_candidates VALUES (?,?,?,?,?,?,?)',
    'candidate',
    'ubu-default-0',
    JSON.stringify({
      name: 'Test New GM',
      email: 'candidate@example.test',
      phone: '628222222222',
      cvKey: 'recruitment/cv/private',
      notes: 'Private CV notes',
    }),
    'management_review',
    1,
    1,
    1,
  );
  const draftResult = (await ok(call('staff-transition/draft', {id: 'candidate', version: 1})))
    .value;
  const gm = await one('SELECT * FROM members WHERE employee=?', draftResult.employee);
  assert.equal(JSON.parse(gm.profile).jobTitle, 'General Manager');
  assert.equal(JSON.parse(gm.profile).joinDate, '');
  assert(!gm.profile.includes('cvKey'));
  assert.deepEqual(await one('SELECT level,supervisor FROM report_people WHERE member=?', gm.id), {
    level: 'general_manager',
    supervisor: 'nandar',
  });
  assert.equal((await one('SELECT sent FROM employee_onboarding WHERE member=?', gm.id)).sent, 0);
  assert.equal((await call('staff-transition/draft', {id: 'candidate', version: 1})).status, 409);
  await ok(
    call('employees/access', {
      id: 'former',
      active: false,
      version: 0,
      reason: 'Lainnya',
      note: 'Berhenti efektif 2026-11-30',
    }),
  );
  assert.equal((await call('me', null, 'former-session')).value.member, null);
  const unlock = await ok(call('profile/unlock', {code: '020190'}));
  const version = (await ok(call('profile/view'))).value.version;
  assert.equal(
    (
      await call('profile/signature', {
        version,
        signatureMode: 'typed',
        signatureName: 'Wrong',
        signatureConsent: true,
      })
    ).status,
    400,
  );
  const f = new FormData();
  f.set('data', JSON.stringify({version, signatureMode: 'upload', signatureConsent: true}));
  f.set(
    'signature',
    new Blob(['%PDF-1.7 minimal test pdf content.'], {type: 'application/pdf'}),
    'sign.pdf',
  );
  await ok(call('profile/signature', f));
  const signed = (await ok(call('profile/view'))).value.member.profile.signature;
  assert.equal(signed.mode, 'upload');
  assert.equal(signed.file, true);
  assert(!('key' in signed));
  const blob = await ok(call('profile/signature'));
  assert(Buffer.from(blob.value).toString().startsWith('%PDF-'));
  assert.equal((await call('profile/signature', null, 'unknown')).status, 401);
  console.log(
    'PASS promotion keeps history, new ID and revoked internship, restricted GM draft without CV data or invite, WhatsApp one-time activation, offboarding, controlled signature storage/download',
  );
} finally {
  await mf.dispose();
}
