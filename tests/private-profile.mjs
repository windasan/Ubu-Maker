import {createRequire} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
const req = createRequire(import.meta.url),
  {build} = createRequire(req.resolve('vite/package.json'))('esbuild'),
  {Miniflare} = createRequire(req.resolve('wrangler/package.json'))('miniflare');
await build({
  entryPoints: ['tests/api-entry.ts'],
  outfile: '.sites-runtime/private-test.mjs',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  external: ['cloudflare:workers'],
});
const mf = new Miniflare({
  modules: true,
  scriptPath: '.sites-runtime/private-test.mjs',
  compatibilityDate: '2026-05-15',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: ['DB'],
  r2Buckets: ['BUCKET'],
});
try {
  const db = await mf.getD1Database('DB'),
    bucket = await mf.getR2Bucket('BUCKET');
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
  const profile = {
    fullName: 'Private Name',
    nickname: 'alice',
    birthPlace: 'Jogja',
    birthDate: '1990-01-09',
    nationalId: '1234567890123456',
    mobile: '081234567890',
    phone: '081234567890',
    address: 'PRIVATE ADDRESS',
    gender: 'female',
    marital: 'single',
    spouse: null,
    children: [],
    jobTitle: 'Operations',
  };
  for (const [id, role, level] of [
    ['owner', 'super_admin', 'chief'],
    ['hr', 'user', 'hr'],
    ['admin', 'admin', 'staff'],
    ['alice', 'user', 'staff'],
    ['bob', 'user', 'staff'],
  ]) {
    await db
      .prepare('INSERT INTO members VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(id, id, id, id + '@test.example', JSON.stringify(profile), 'unused', role, 'active', 1)
      .run();
    await db
      .prepare('INSERT INTO report_people VALUES (?,?,?,?,?)')
      .bind(id, 'Operations', level, null, 1)
      .run();
    const token = Buffer.from(
      await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(id)),
    ).toString('hex');
    await db.prepare('INSERT INTO sessions VALUES (?,?,?)').bind(token, id, 4102444800).run();
  }
  const call = async (path, data, id = 'alice') => {
    const multi = data instanceof FormData;
    let body = data ? JSON.stringify(data) : undefined,
      headers = data ? {'Content-Type': 'application/json'} : {};
    if (multi) {
      const request = new Request('https://ubu.test', {method: 'POST', body: data});
      body = new Uint8Array(await request.arrayBuffer());
      headers = {'Content-Type': request.headers.get('content-type')};
    }
    const r = await mf.dispatchFetch('https://ubu.test/api/' + path, {
      method: data ? 'POST' : 'GET',
      headers: {
        Origin: 'https://ubu.test',
        Cookie: 'ubu_session=' + id,
        'cf-connecting-ip': id,
        ...headers,
      },
      ...(data ? {body} : {}),
    });
    const isJson = r.headers.get('content-type')?.includes('json');
    return {
      status: r.status,
      body: isJson ? await r.json() : await r.arrayBuffer(),
      headers: r.headers,
    };
  };
  assert.equal((await call('profile/view', null, 'bad')).status, 401);
  assert.equal((await call('profile/view')).status, 403);
  assert.equal((await call('profile/id')).status, 403);
  const me = await call('me');
  assert(!JSON.stringify(me.body).includes('PRIVATE'));
  assert(!JSON.stringify(me.body).includes('1990'));
  assert(!JSON.stringify((await call('team', null, 'admin')).body).includes('PRIVATE'));
  assert.equal((await call('profile/unlock', {code: 'wrong'})).status, 403);
  assert.equal((await call('profile/unlock', {code: '090190'})).status, 200);
  let view = await call('profile/view');
  assert.equal(view.status, 200);
  assert.equal(view.body.member.profile.address, 'PRIVATE ADDRESS');
  assert.equal((await call('profile/view?member=bob')).status, 403);
  assert.equal((await call('profile/view?member=alice', null, 'admin')).status, 403);
  assert.equal((await call('profile/view?member=alice', null, 'hr')).status, 403);
  assert.equal((await call('profile/unlock', {code: '090190'}, 'hr')).status, 200);
  assert.equal((await call('profile/view?member=alice', null, 'hr')).status, 200);
  assert.equal(
    (await call('profile/verify', {member: 'alice', version: view.body.version}, 'hr')).status,
    409,
  );
  const jpeg = () =>
    new Blob([new Uint8Array([255, 216, 255, ...Array(100).fill(0)])], {type: 'image/jpeg'});
  const update = new FormData();
  update.append('data', JSON.stringify({...profile, version: view.body.version, member: 'alice'}));
  update.append('idPhoto', jpeg(), 'id.jpg');
  const updateResult = await call('profile', update);
  assert.equal(updateResult.status, 200, JSON.stringify(updateResult.body));
  assert.equal((await call('profile/view')).status, 403);
  assert.equal((await call('profile/unlock', {code: '090190'})).status, 200);
  view = await call('profile/view');
  assert.equal(view.body.member.profile.idDocument, true);
  assert(!JSON.stringify(view.body).includes('hr/alice'));
  assert.equal((await call('profile/id')).status, 200);
  assert.equal((await call('profile/id', null, 'bob')).status, 403);
  assert.equal(
    (await call('profile/verify', {member: 'alice', version: view.body.version}, 'admin')).status,
    403,
  );
  await db
    .prepare(
      'INSERT INTO employee_onboarding(employee,member,source,password_changed,confirmed) VALUES (?,?,?,?,?)',
    )
    .bind('alice', 'alice', '{}', 1, 1)
    .run();
  assert.equal(
    (await call('profile/verify', {member: 'alice', version: view.body.version}, 'hr')).status,
    200,
  );
  assert.equal((await call('profile', {...profile, version: view.body.version})).status, 403);
  assert.equal((await call('profile/request', {note: 'Pindah alamat ke Bantul'})).status, 200);
  assert.equal((await call('profile/request', {note: 'duplikat'})).status, 400);
  assert.equal((await call('profile/requests', null, 'bob')).body.rows.length, 0);
  let requests = await call('profile/requests', null, 'hr');
  assert.equal(requests.body.rows.length, 1);
  assert.equal(
    (
      await call(
        'profile/resolve',
        {id: requests.body.rows[0].id, status: 'done', response: 'Updated'},
        'admin',
      )
    ).status,
    403,
  );
  view = await call('profile/view?member=alice', null, 'hr');
  assert.equal(
    (
      await call(
        'profile',
        {...profile, member: 'alice', version: view.body.version, address: 'Bantul'},
        'hr',
      )
    ).status,
    200,
  );
  assert.equal(
    (await call('profile', {...profile, member: 'alice', version: view.body.version}, 'hr')).status,
    409,
  );
  assert.equal(
    (
      await call(
        'profile/resolve',
        {id: requests.body.rows[0].id, status: 'done', response: 'Alamat diperbarui'},
        'hr',
      )
    ).status,
    200,
  );
  // Public sign-ups are closed; first-verification portrait rules are covered by employee-onboarding.mjs.
  assert.equal((await call('register', {})).status, 403);
  const directory = (await call('reports/people')).body.people;
  for (const person of directory) {
    for (const key of ['profile', 'nationalId', 'birthDate', 'address', 'password', 'media']) {
      assert(!(key in person), `${key} must stay out of the report directory`);
    }
  }
  console.log(
    'PASS private profile: server DOB gate, redacted session/team data, HR authorization, verification lock, optimistic editing, requests, private ID access, closed public registration and KTP verification requirement.',
  );
} finally {
  await mf.dispose();
}
