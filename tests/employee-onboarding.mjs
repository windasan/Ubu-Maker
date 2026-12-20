import {createRequire} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {pbkdf2Sync} from 'node:crypto';
const require = createRequire(import.meta.url);
const {build} = createRequire(require.resolve('vite/package.json'))('esbuild');
const {Miniflare} = createRequire(require.resolve('wrangler/package.json'))('miniflare');
await build({
  entryPoints: ['tests/api-entry.ts'],
  outfile: '.sites-runtime/onboarding-test.mjs',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  external: ['cloudflare:workers'],
});
let pilot = ['UVI20200805003', 'UVI20200805002', 'UVI20220906019', 'UVI20210401009'];
const profile = {
  fullName: 'Kunto Test',
  nickname: 'Kunto',
  birthPlace: 'Test',
  birthDate: '1977-01-31',
  gender: 'male',
  religion: 'Test',
  nationalId: '1234567890123456',
  mobile: '+97412345678',
  phone: '+97412345678',
  address: 'Test address',
  jobTitle: 'Management',
  joinDate: '2020-08-05',
  marital: '',
  spouse: null,
  children: [],
};
const roster = Array.from({length: 23}, (_, i) => ({
  employee: pilot[i] || 'UVI20261001' + String(i).padStart(3, '0'),
  nickname: i ? 'Employee ' + i : 'Kunto',
  email: 'employee' + i + '@example.test',
  profile: {
    ...profile,
    nickname: i ? 'Employee ' + i : 'Kunto',
    fullName: i ? 'Employee Test ' + i : 'Kunto Test',
    phone: i ? '081234567890' : '+97412345678',
  },
  warnings: ['Check source'],
}));
roster[2].profile.gender = 'female';
let mail;
const mf = new Miniflare({
  modules: true,
  scriptPath: '.sites-runtime/onboarding-test.mjs',
  compatibilityDate: '2026-05-15',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: ['DB'],
  r2Buckets: ['BUCKET'],
  outboundService: async request => {
    assert.equal(request.url, 'https://script.google.com/macros/s/test/exec');
    mail = JSON.parse((await request.json()).payload);
    return new Response(JSON.stringify({ok: true, sender: 'cyborged30s@gmail.com'}));
  },
  bindings: {
    UVI_IMPORT_KEY: 'test-import-key',
    UBU_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/test/exec',
    UBU_AUTOMATION_SECRET: 'test-only-automation-secret-1234567890',
    UBU_HR_EMAIL_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/test/exec',
    UBU_HR_EMAIL_SECRET: 'test-only-hr-email-secret-1234567890',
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
      .map(x => x.trim())
      .filter(Boolean))
      await db.prepare(sql).run();
  const initial = 'Original123',
    salt = 'test-salt',
    hash = salt + ':' + pbkdf2Sync(initial, salt, 100000, 32, 'sha256').toString('hex');
  await db
    .prepare('INSERT INTO members VALUES (?,?,?,?,?,?,?,?,?)')
    .bind(
      'owner',
      'Kunto',
      'OWNER-KUNTO',
      'existing-owner@example.test',
      JSON.stringify({fullName: 'Kunto', children: []}),
      hash,
      'super_admin',
      'active',
      1,
    )
    .run();
  const call = async (path, data, cookie = '', ip = 'test') => {
    const multipart = data instanceof FormData;
    let headers = {Origin: 'https://ubu.test', Cookie: cookie, 'cf-connecting-ip': ip},
      body = data ? (multipart ? data : JSON.stringify(data)) : undefined;
    if (data && !multipart) headers['Content-Type'] = 'application/json';
    if (multipart) {
      const encoded = new Request('https://ubu.test', {method: 'POST', body});
      headers['Content-Type'] = encoded.headers.get('content-type');
      body = new Uint8Array(await encoded.arrayBuffer());
    }
    const r = await mf.dispatchFetch('https://ubu.test/api/' + path, {
      method: data ? 'POST' : 'GET',
      headers,
      body,
    });
    return {
      status: r.status,
      body: await r.json(),
      cookie: r.headers.get('set-cookie')?.split(';')[0],
    };
  };
  const pass = async result => {
    const x = await result;
    assert.equal(x.status, 200, JSON.stringify(x.body));
    return x;
  };
  assert.equal((await call('onboarding/bootstrap', {key: 'wrong'})).status, 403);
  const boot = await pass(call('onboarding/bootstrap', {key: 'test-import-key', records: roster}));
  assert.equal(boot.body.created, 22);
  assert.equal(boot.body.linked, 1);
  assert.equal(boot.body.total, 23);
  assert.equal(
    (await pass(call('onboarding/bootstrap', {key: 'test-import-key', records: roster}))).body
      .created,
    0,
  );
  const original = await db.prepare('SELECT * FROM members WHERE id=?').bind('owner').first();
  assert.equal(original.password, hash);
  assert.equal(original.email, 'existing-owner@example.test');
  assert.equal(original.employee, pilot[0]);
  assert.equal(JSON.parse(original.profile).fullName, 'Kunto Test');
  const updated = roster.map((r, i) => ({
    ...r,
    oldEmployee: r.employee,
    employee: ['U01002', 'U01003', 'U01019', 'U01009'][i] || 'U02' + String(i).padStart(3, '0'),
  }));
  for (const r of updated)
    r.member = (
      await db
        .prepare('SELECT member FROM employee_onboarding WHERE employee=?')
        .bind(r.oldEmployee)
        .first()
    ).member;
  assert.equal((await call('onboarding/refresh', {key: 'wrong', records: updated})).status, 403);
  const broken = structuredClone(updated);
  broken[22].email = 'wrong@example.test';
  assert.equal(
    (await call('onboarding/refresh', {key: 'test-import-key', records: broken})).status,
    409,
  );
  assert.equal(
    (await db.prepare('SELECT employee FROM members WHERE id=?').bind('owner').first()).employee,
    pilot[0],
  );
  await pass(call('onboarding/refresh', {key: 'test-import-key', records: updated}));
  await pass(call('onboarding/refresh', {key: 'test-import-key', records: updated}));
  assert.equal((await db.prepare('SELECT count(*) n FROM members').first()).n, 23);
  assert.equal(
    (await db.prepare('SELECT password FROM members WHERE id=?').bind('owner').first()).password,
    hash,
  );
  assert.equal(
    (await call('login', {nickname: 'Kunto', password: initial}, '', 'legacy')).status,
    401,
  );
  assert.equal(
    (await call('login', {employee: pilot[0], password: initial}, '', 'legacy')).status,
    401,
  );
  pilot = ['U01002', 'U01003', 'U01019', 'U01009'];
  assert.deepEqual((await call('nicknames')).body.nicknames, []);
  assert.equal((await call('register', {})).status, 403);
  assert.equal((await call('onboarding/admin')).status, 401);
  let owner = await pass(call('login', {employee: pilot[0], password: initial}));
  assert.equal(owner.body.member.onboarding.passwordRequired, true);
  assert.equal((await call('reports/config', null, owner.cookie)).status, 403);
  assert.equal((await call('profile/status', null, owner.cookie)).status, 403);
  assert.equal((await call('onboarding/profile', null, owner.cookie)).status, 403);
  assert.equal(
    (await call('password/change', {currentPassword: initial, password: initial}, owner.cookie))
      .status,
    400,
  );
  await pass(
    call(
      'password/change',
      {currentPassword: initial, password: 'Private-owner-123'},
      owner.cookie,
    ),
  );
  assert.equal((await call('me', null, owner.cookie)).body.member, null);
  owner = await pass(call('login', {employee: pilot[0], password: 'Private-owner-123'}));
  assert.equal(owner.body.member.onboarding.passwordRequired, false);
  let pre = await pass(call('onboarding/profile', null, owner.cookie));
  assert.equal(pre.body.member.profile.fullName, 'Kunto Test');
  assert.equal(pre.body.sourceEmail, 'employee0@example.test');
  const confirm = async (cookie, pre, includePhoto = true) => {
    const f = new FormData();
    f.append(
      'data',
      JSON.stringify({
        ...pre.body.member.profile,
        nickname: pre.body.member.nickname,
        employee: pre.body.member.employee,
        email: pre.body.member.email,
        version: pre.body.version,
        marital: 'single',
        children: [],
        preferredName: 'Nama Panggilan',
        confirmData: true,
        signatureMode: 'typed',
        signatureName: pre.body.member.profile.fullName,
        signatureConsent: true,
        voiceQuestion: 'Apa hal yang membuatmu bahagia hari ini?',
        voiceDuration: 5,
      }),
    );
    const jpeg = () =>
      new Blob([new Uint8Array([255, 216, 255, ...Array(100).fill(0)])], {type: 'image/jpeg'});
    f.append('idPhoto', jpeg(), 'id.jpg');
    f.append(
      'voice',
      new Blob([new Uint8Array([26, 69, 223, 163, ...Array(100).fill(0)])], {type: 'audio/webm'}),
      'voice.webm',
    );
    if (includePhoto) f.append('portrait', jpeg(), 'photo.jpg');
    return call('profile', f, cookie);
  };
  assert.equal((await confirm(owner.cookie, pre, false)).status, 400);
  await pass(confirm(owner.cookie, pre));
  assert.equal(
    (await call('me', null, owner.cookie)).body.member.onboarding.confirmationRequired,
    false,
  );
  assert.equal((await call('onboarding/admin', null, owner.cookie)).body.rows.length, 23);
  await pass(call('onboarding/invite', {employee: pilot[0]}, owner.cookie));
  assert.equal(mail.action, 'employee-test');
  assert.equal(
    (await call('login', {employee: pilot[0], password: 'Private-owner-123'}, '', 'owner-retest'))
      .status,
    200,
  );
  await pass(call('onboarding/invite', {employee: updated[6].employee}, owner.cookie));
  assert.equal(mail.email, 'employee6@example.test');
  await pass(call('onboarding/invite', {employee: pilot[1]}, owner.cookie));
  assert.equal(mail.email, 'employee1@example.test');
  assert.equal(mail.action, 'employee-invitation');
  assert.match(mail.password, /^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{8}$/);
  const invite = {
    employee: pilot[1],
    password: mail.password,
    token: mail.verifyUrl.split('#verify=')[1],
  };
  const direct = await pass(
    call('login', {employee: pilot[1].toLowerCase(), password: invite.password}, '', 'direct'),
  );
  assert.equal(direct.body.member.onboarding.passwordRequired, true);
  assert.equal((await call('employees', null, direct.cookie)).status, 403);
  assert.equal(
    (await call('onboarding/first-login', {...invite, token: 'invalid'}, '', 'pilot')).status,
    401,
  );
  let staff = await pass(call('onboarding/first-login', invite, '', 'pilot'));
  assert.equal((await call('reports/config', null, staff.cookie, 'pilot')).status, 403);
  assert.equal(
    (
      await call(
        'password/change',
        {currentPassword: invite.password, password: invite.password},
        staff.cookie,
        'pilot',
      )
    ).status,
    400,
  );
  await pass(
    call(
      'password/change',
      {currentPassword: invite.password, password: 'Private-staff-123'},
      staff.cookie,
      'pilot',
    ),
  );
  assert.equal((await call('onboarding/first-login', invite, '', 'pilot')).status, 401);
  staff = await pass(
    call('login', {employee: pilot[1], password: 'Private-staff-123'}, '', 'pilot'),
  );
  assert.equal((await call('team', null, staff.cookie, 'pilot')).status, 403);
  pre = await pass(call('onboarding/profile', null, staff.cookie, 'pilot'));
  await pass(confirm(staff.cookie, pre));
  assert.equal((await call('onboarding/admin', null, staff.cookie)).status, 403);
  assert.equal((await call('profile/view', null, staff.cookie)).status, 403); // DOB lock re-applies after confirmation.
  await pass(call('onboarding/invite', {employee: pilot[2]}, owner.cookie));
  const femaleInvite = {
    employee: pilot[2],
    password: mail.password,
    token: mail.verifyUrl.split('#verify=')[1],
  };
  const female = await pass(call('onboarding/first-login', femaleInvite, '', 'female'));
  await pass(
    call(
      'password/change',
      {currentPassword: femaleInvite.password, password: 'Private-female-123'},
      female.cookie,
      'female',
    ),
  );
  const femaleLogin = await pass(
    call('login', {employee: pilot[2], password: 'Private-female-123'}, '', 'female'),
  );
  const femaleProfile = await pass(call('onboarding/profile', null, femaleLogin.cookie, 'female'));
  await pass(confirm(femaleLogin.cookie, femaleProfile, false));

  const directory = await pass(call('employees', null, owner.cookie));
  assert.equal(directory.body.members.length, 23);
  assert.equal(directory.body.canManage, true);
  assert(!JSON.stringify(directory.body).includes('nationalId'));
  assert.equal((await pass(call('employees', null, staff.cookie))).body.canManage, true); // U01003 is Nandar regardless of nickname.
  const staffId = staff.body.member.id;
  await db
    .prepare('UPDATE employee_onboarding SET source=? WHERE member=?')
    .bind(JSON.stringify({...roster[1], nickname: 'Deany'}), staffId)
    .run();
  assert.equal((await pass(call('employees', null, staff.cookie))).body.canManage, true); // Name changes do not alter identity-based permission.
  assert.equal(
    (
      await call(
        'employees/access',
        {id: 'owner', active: false, version: 0, reason: 'Mengundurkan diri'},
        staff.cookie,
      )
    ).status,
    403,
  );
  await db
    .prepare('UPDATE employee_onboarding SET source=? WHERE member=?')
    .bind(JSON.stringify({...roster[1], nickname: 'Aprilinandar'}), staffId)
    .run();
  assert.equal((await pass(call('employees', null, staff.cookie))).body.canManage, true);
  assert.equal(
    (
      await call(
        'employees/access',
        {id: 'owner', active: false, version: 0, reason: 'Mengundurkan diri'},
        staff.cookie,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        'employees/access',
        {id: staffId, active: false, version: 0, reason: 'Mengundurkan diri'},
        staff.cookie,
      )
    ).status,
    403,
  );
  await pass(
    call(
      'employees/access',
      {id: staffId, active: false, version: 0, reason: 'Mengundurkan diri'},
      owner.cookie,
    ),
  );
  assert.equal((await call('employees', null, staff.cookie)).status, 401);
  assert.equal(
    (await db.prepare('SELECT status FROM members WHERE id=?').bind(staffId).first()).status,
    'disabled',
  );
  assert.equal(
    (
      await call(
        'employees/access',
        {id: staffId, active: true, version: 0, note: 'Kembali bekerja'},
        owner.cookie,
      )
    ).status,
    409,
  );
  await pass(
    call(
      'employees/access',
      {id: staffId, active: true, version: 1, note: 'Kembali bekerja'},
      owner.cookie,
    ),
  );
  console.log(
    'PASS directory access, Nandar identity-based management independent of nickname, protected owner/self, session revocation, stale updates and reactivation',
  );
  const logs = (await db.prepare('SELECT * FROM audit').all()).results;
  assert(!JSON.stringify(logs).includes(invite.password));
  assert(!JSON.stringify(logs).includes(invite.token));
  console.log(
    'PASS roster refresh atomic validation, repeatability, IDs, reject nickname/old ID, temporary ID login and office import/idempotency, preserve existing identity/password, private roster, mandatory change + distinct password, session revocation, prefilled confirmation + KTP/portrait, all-employee invitations, signed invitation, token invalidation and DOB profile lock',
  );
} finally {
  await mf.dispose();
}
