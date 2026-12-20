import {createRequire} from 'node:module';
const req = createRequire(import.meta.url);
const {build} = createRequire(req.resolve('vite/package.json'))('esbuild');
const {Miniflare} = createRequire(req.resolve('wrangler/package.json'))('miniflare');
import fs from 'node:fs';
import {pbkdf2Sync} from 'node:crypto';
import assert from 'node:assert/strict';
await build({
  entryPoints: ['tests/api-entry.ts'],
  outfile: '.sites-runtime/api-test.mjs',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  external: ['cloudflare:workers'],
});
const mf = new Miniflare({
  modules: true,
  scriptPath: '.sites-runtime/api-test.mjs',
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
      .map(s => s.trim())
      .filter(Boolean))
      await db.prepare(sql).run();
  const call = async (path, data, cookie = '', extra = {}) => {
    let body = data ? JSON.stringify(data) : undefined;
    let content = {'Content-Type': 'application/json'};
    if (data && ['register', 'media'].includes(path)) {
      const f = new FormData();
      f.append(
        'data',
        JSON.stringify({
          ...data,
          voiceQuestion: 'Apa hal yang membuatmu bahagia hari ini?',
          voiceDuration: 5,
        }),
      );
      f.append(
        'photo',
        new Blob([new Uint8Array([255, 216, 255, ...Array(100).fill(0)])], {type: 'image/jpeg'}),
        'photo.jpg',
      );
      f.append(
        'voice',
        new Blob([new Uint8Array([26, 69, 223, 163, ...Array(100).fill(0)])], {type: 'audio/webm'}),
        'voice.webm',
      );
      if (path === 'register')
        f.append(
          'idPhoto',
          new Blob([new Uint8Array([255, 216, 255, ...Array(100).fill(0)])], {type: 'image/jpeg'}),
          'ktp.jpg',
        );
      const encoded = new Request('https://ubu.test', {method: 'POST', body: f});
      body = new Uint8Array(await encoded.arrayBuffer());
      content = {'Content-Type': encoded.headers.get('content-type')};
    }
    const r = await mf.dispatchFetch('https://ubu.test/api/' + path, {
      method: data ? 'POST' : 'GET',
      headers: {
        Origin: 'https://ubu.test',
        ...content,
        Cookie: cookie,
        'cf-connecting-ip': '1.2.3.4',
        ...extra,
      },
      ...(data ? {body} : {}),
    });
    return {
      status: r.status,
      body: await r.json(),
      cookie: r.headers.get('set-cookie')?.split(';')[0],
    };
  };
  const profile = {
    nickname: 'Kunto',
    birthPlace: 'Test',
    mobile: '+62000',
    nationalId: '1234567890123456',
    fullName: 'Kunto Test',
    employee: 'TEST-1',
    email: 'kunto2010@gmail.com',
    phone: '081234567890',
    birthDate: '1977-01-01',
    address: 'Test address',
    gender: 'male',
    marital: 'married',
    spouse: 'Test spouse',
    children: [{name: 'Test child', birthDate: '2012-01-01'}],
    jobTitle: 'Management',
    password: 'Testing-password-123',
  };
  assert.equal((await call('team')).status, 401);
  assert.equal((await call('automation/status')).status, 401);
  assert.equal((await call('password/forgot', {email: 'kunto2010@gmail.com'})).status, 503);
  assert.equal((await call('register', profile)).status, 403);
  const seed = async (id, nickname, email, role, status, jobTitle) => {
    const bucket = await mf.getR2Bucket('BUCKET'),
      key = 'test/' + id + '/photo';
    await bucket.put(key, new Uint8Array([255, 216, 255, ...Array(100).fill(0)]));
    const p = {
      ...profile,
      nickname,
      fullName: nickname,
      jobTitle,
      media: {uploadedAt: '2026-01-01', photo: {key, type: 'image/jpeg'}},
    };
    delete p.password;
    const hash =
      'test-salt:' +
      pbkdf2Sync(profile.password, 'test-salt', 100000, 32, 'sha256').toString('hex');
    await db
      .prepare('INSERT INTO members VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(id, nickname, id, email, JSON.stringify(p), hash, role, status, 1)
      .run();
  };
  const ownerHeaders = {
    'oai-authenticated-user-id': 'verified-owner',
    'oai-authenticated-user-email': 'kunto2010@gmail.com',
  };
  assert.equal((await call('register', profile, '', ownerHeaders)).status, 403);
  await seed('owner', 'Kunto', profile.email, 'super_admin', 'active', 'Management');
  const owner = await call('login', {employee: 'owner', password: profile.password});
  assert.equal(owner.status, 200);
  assert.equal(owner.body.member.role, 'super_admin');
  assert.ok(owner.cookie);
  const beforeForgedReset = await db
    .prepare('SELECT password FROM members WHERE id=?')
    .bind('owner')
    .first();
  const forgedReset = await call(
    'owner/reset',
    {password: 'Forged-password-123'},
    '',
    ownerHeaders,
  );
  assert.equal(forgedReset.status, 403);
  assert.deepEqual(
    await db.prepare('SELECT password FROM members WHERE id=?').bind('owner').first(),
    beforeForgedReset,
  );
  assert.equal((await call('me', null, owner.cookie, ownerHeaders)).body.ownerVerified, false);
  assert.equal((await call('automation/status', null, owner.cookie)).body.configured, false);
  await seed('nandar', 'Nandar', 'nandar@example.test', 'supervisor', 'pending', 'Supervisor');
  assert.equal((await call('login', {employee: 'nandar', password: profile.password})).status, 401);
  const team = await call('team', null, owner.cookie);
  const nandar = team.body.members.find(m => m.id === 'nandar');
  assert.equal(nandar.role, 'supervisor');
  assert.equal(nandar.status, 'pending');
  assert.equal(
    (await call('team/update', {id: nandar.id, role: 'admin', status: 'active'}, owner.cookie))
      .status,
    409,
  );
  // Activation is managed through the HR workflow, independently of role updates.
  await db.prepare("UPDATE members SET status='active' WHERE id=?").bind(nandar.id).run();
  assert.equal(
    (await call('team/update', {id: nandar.id, role: 'admin', status: 'active'}, owner.cookie))
      .status,
    200,
  );
  const admin = await call('login', {employee: 'nandar', password: profile.password});
  assert.equal(admin.status, 200);
  assert.equal(
    (
      await call(
        'team/update',
        {id: owner.body.member.id, role: 'user', status: 'disabled'},
        admin.cookie,
      )
    ).status,
    403,
  );
  await seed('intern', 'intern', 'intern@example.test', 'user', 'active', 'Internship');
  const t2 = await call('team', null, owner.cookie);
  const intern = t2.body.members.find(m => m.id === 'intern');
  assert.equal(intern.role, 'user');
  await call('team/update', {id: intern.id, role: 'user', status: 'active'}, owner.cookie);
  const ordinary = await call('login', {employee: 'intern', password: profile.password});
  assert.equal((await call('team', null, ordinary.cookie)).status, 403);
  assert.equal(
    (await call('catalog', {id: 'nara', status: 'inactive'}, ordinary.cookie)).status,
    403,
  );
  for (const gender of ['male', 'female']) {
    await call('profile/unlock', {code: '010177'}, ordinary.cookie);
    const view = await call('profile/view', null, ordinary.cookie);
    const updated = await call(
      'profile',
      {...profile, gender, marital: 'formerly_married', spouse: '', version: view.body.version},
      ordinary.cookie,
    );
    assert.equal(updated.status, 200, JSON.stringify(updated.body));
    const data = JSON.parse(
      (await db.prepare('SELECT profile FROM members WHERE id=?').bind(intern.id).first()).profile,
    );
    assert.equal(data.marital, 'formerly_married');
    assert.equal(data.spouse, null);
  }
  const stored = JSON.parse(
    (await db.prepare('SELECT profile FROM members WHERE id=?').bind(intern.id).first()).profile,
  );
  assert(stored.media.uploadedAt);
  assert(!stored.media.consentAt);
  const mediaGet = async (id, cookie = '') =>
    mf.dispatchFetch('https://ubu.test/api/media/' + id + '/photo', {headers: {Cookie: cookie}});
  assert.equal((await mediaGet(owner.body.member.id)).status, 401);
  assert.equal((await mediaGet(owner.body.member.id, ordinary.cookie)).status, 403);
  assert.equal((await mediaGet(intern.id, admin.cookie)).status, 403);
  assert.equal((await mediaGet(intern.id, ordinary.cookie)).status, 403);
  await call('profile/unlock', {code: '010177'}, ordinary.cookie);
  assert.equal((await mediaGet(intern.id, ordinary.cookie)).status, 200);
  assert.deepEqual(owner.body.member.profile, {});
  assert.ok(!JSON.stringify(team.body).includes('hr/'));
  const mediaVersion = (await call('profile/view', null, ordinary.cookie)).body.version;
  assert.equal((await call('media', {version: mediaVersion}, ordinary.cookie)).status, 200);
  await call('profile/unlock', {code: '010177'}, ordinary.cookie);
  const invalid = new FormData();
  invalid.append(
    'data',
    JSON.stringify({voiceQuestion: 'Apa hal yang membuatmu bahagia hari ini?', voiceDuration: 5}),
  );
  invalid.append('photo', new Blob(['<html>' + 'x'.repeat(100)], {type: 'image/jpeg'}), 'bad.jpg');
  invalid.append('voice', new Blob(['x'.repeat(100)], {type: 'audio/webm'}), 'bad.webm');
  const invalidReq = new Request('https://ubu.test/api/media', {method: 'POST', body: invalid});
  assert.equal(
    (
      await mf.dispatchFetch(invalidReq.url, {
        method: 'POST',
        headers: {
          Origin: 'https://ubu.test',
          Cookie: ordinary.cookie,
          'Content-Type': invalidReq.headers.get('content-type'),
        },
        body: new Uint8Array(await invalidReq.arrayBuffer()),
      })
    ).status,
    400,
  );
  const reset = await call('team/reset', {id: intern.id}, admin.cookie);
  assert.equal(reset.status, 503);
  assert.equal(reset.body.token, undefined);
  reset.body.token = 'test-recovery-token';
  const tokenHash = (await import('node:crypto'))
    .createHash('sha256')
    .update(reset.body.token)
    .digest('hex');
  await db
    .prepare('INSERT INTO resets VALUES (?,?,?)')
    .bind(tokenHash, intern.id, 4102444800)
    .run();
  assert.equal(
    (await call('reset', {token: reset.body.token, password: 'Changed-password-123'})).status,
    200,
  );
  assert.equal((await call('me', null, ordinary.cookie)).body.member, null);
  assert.equal(
    (await call('reset', {token: reset.body.token, password: 'Another-password-123'})).status,
    400,
  );
  assert.equal((await call('catalog', {id: 'nara', status: 'inactive'}, owner.cookie)).status, 200);
  assert.equal((await call('catalog')).body.reviews[0].status, 'inactive');
  assert.equal((await call('logout', {}, owner.cookie, {Origin: 'https://evil.test'})).status, 403);
  assert.equal((await call('chat', {message: 'hello'})).status, 503);
  assert.equal(
    (
      await call(
        'password/change',
        {currentPassword: 'wrong', password: 'New-secure-password-123'},
        admin.cookie,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        'password/change',
        {currentPassword: profile.password, password: 'New-secure-password-123'},
        admin.cookie,
      )
    ).status,
    200,
  );
  assert.equal((await call('me', null, admin.cookie)).body.member, null);
  assert.equal(
    (await call('login', {employee: 'nandar', password: 'New-secure-password-123'})).status,
    200,
  );
  console.log(
    'PASS: closed public registration, pending approval, role authorization, HR isolation, reset token expiry/use, session revocation, catalog permissions, CSRF, missing AI credential',
  );
} finally {
  await mf.dispose();
}
