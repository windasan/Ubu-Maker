import {createRequire} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const require = createRequire(import.meta.url);
const {build} = createRequire(require.resolve('vite/package.json'))('esbuild');
const {Miniflare} = createRequire(require.resolve('wrangler/package.json'))('miniflare');
await build({
  entryPoints: ['tests/api-entry.ts'],
  outfile: '.sites-runtime/hr-whatsapp-api.mjs',
  bundle: true,
  format: 'esm',
  external: ['cloudflare:workers'],
});
const mf = new Miniflare({
  modules: true,
  scriptPath: '.sites-runtime/hr-whatsapp-api.mjs',
  compatibilityDate: '2026-05-15',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: ['DB'],
  r2Buckets: ['BUCKET'],
  bindings: {UBU_MAKER_ORIGIN: 'https://ubu.team.cryed.cloud'},
  outboundService: () => {
    throw Error('Preparing a WhatsApp draft must not send a message or email');
  },
});
try {
  const db = await mf.getD1Database('DB');
  const run = (sql, ...values) =>
    db
      .prepare(sql)
      .bind(...values)
      .run();
  const one = (sql, ...values) =>
    db
      .prepare(sql)
      .bind(...values)
      .first();
  const digest = value => createHash('sha256').update(value).digest('hex');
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
  for (const [id, employee, role] of [
    ['owner', 'U01002', 'super_admin'],
    ['sender', 'U01009', 'user'],
    ['ordinary', 'U09001', 'user'],
  ]) {
    await run(
      'INSERT INTO members VALUES(?,?,?,?,?,?,?,?,?)',
      id,
      id,
      employee,
      id + '@example.test',
      '{}',
      'unused',
      role,
      'active',
      1,
    );
    await run('INSERT INTO sessions VALUES(?,?,?)', digest(id + '-session'), id, 4102444800);
  }
  await run(
    'INSERT INTO hr_roster VALUES(?,?,?,?,?,?,?,?,?,?)',
    'host-roster',
    'Test Tuan Rumah',
    'U02002',
    null,
    'Villa full-operate',
    'Villa Uji',
    '',
    '0812-3456-7890',
    1,
    'whatsapp-test',
  );
  const call = async (path, body, actor = 'owner') => {
    const response = await mf.dispatchFetch('https://ubu.test/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        Origin: 'https://ubu.test',
        ...(actor ? {Cookie: 'ubu_session=' + actor + '-session'} : {}),
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '192.0.2.20',
      },
      ...(body ? {body: JSON.stringify(body)} : {}),
    });
    return {status: response.status, body: await response.json()};
  };
  const missing = await call('hr-work/villa-draft', {id: 'host-roster'});
  assert.equal(missing.status, 409);
  assert.match(missing.body.error, /Siapkan akun pegawai terlebih dahulu/);
  assert.equal((await one('SELECT count(*) count FROM members')).count, 3);
  assert.equal(
    (await call('hr-work/complete-id', {id: 'host-roster', employee: 'U02002'}, 'sender')).status,
    403,
  );
  const created = await call('hr-work/complete-id', {id: 'host-roster', employee: 'U02002'});
  assert.equal(created.status, 200);
  const member = created.body.member;
  assert(member);
  assert.equal(
    (await one('SELECT member FROM hr_roster WHERE id=?', 'host-roster')).member,
    member,
  );
  const target = () => one('SELECT * FROM employee_onboarding WHERE member=?', member);
  const initial = await target();
  assert.equal((await call('hr-work/villa-draft', {id: 'host-roster'}, 'ordinary')).status, 403);
  await run('UPDATE hr_roster SET phone=? WHERE id=?', 'invalid', 'host-roster');
  assert.equal((await call('hr-work/villa-draft', {id: 'host-roster'})).status, 409);
  assert.deepEqual(await target(), initial);
  await run('UPDATE hr_roster SET phone=? WHERE id=?', '+62 (812) 3456-7890', 'host-roster');
  const draft = await call('hr-work/villa-draft', {id: 'host-roster'});
  assert.equal(draft.status, 200);
  assert(!draft.body.message.includes('Password sementara'));
  assert(!('password' in draft.body));
  const link = draft.body.message.match(
    /https:\/\/ubu\.team\.cryed\.cloud\/ubu-maker#activate=([a-f0-9]{64})/,
  );
  assert(link, 'The invitation must open the deployed app and its activation screen');
  const token = link[1];
  const wa = new URL(draft.body.url);
  assert.equal(wa.origin + wa.pathname, 'https://wa.me/6281234567890');
  assert.equal(wa.searchParams.get('text'), draft.body.message);
  assert.equal((await target()).invite_token, digest(token));
  assert.equal((await target()).invite_hash, 'whatsapp-activation');
  assert.equal((await target()).sent, 0);
  assert((await target()).expires < 0);
  const activation = {employee: 'U02002', token, password: 'Ramah777'};
  assert.equal((await call('onboarding/activate-wa', activation, '')).status, 401);
  assert.equal(
    (await call('hr-work/villa-confirm', {id: 'host-roster', version: 'stale'})).status,
    409,
  );
  assert.equal(
    (await call('hr-work/villa-confirm', {id: 'host-roster', version: draft.body.version})).status,
    200,
  );
  const active = await target();
  assert.equal(active.expires - active.sent, 172800);
  assert.equal((await call('hr-work/villa-draft', {id: 'host-roster'})).status, 409);
  const replacement = await call(
    'hr-work/villa-draft',
    {id: 'host-roster', replace: true},
    'sender',
  );
  assert.equal(replacement.status, 200);
  assert.equal(
    (await call('hr-work/villa-confirm', {id: 'host-roster', version: draft.body.version})).status,
    409,
  );
  assert.equal(
    (
      await call(
        'hr-work/villa-confirm',
        {id: 'host-roster', version: replacement.body.version},
        'sender',
      )
    ).status,
    200,
  );
  assert.equal((await call('onboarding/activate-wa', activation, '')).status, 401);
  activation.token = replacement.body.message.match(/#activate=([a-f0-9]{64})/)[1];
  assert.equal((await call('onboarding/activate-wa', activation, '')).status, 200);
  assert.equal((await call('onboarding/activate-wa', activation, '')).status, 401);
  const consumed = await target();
  assert.equal(consumed.password_changed, 1);
  assert.equal(consumed.invite_token, null);
  assert.equal(consumed.invite_hash, null);
  const login = await call(
    'login',
    {employee: activation.employee, password: activation.password},
    '',
  );
  assert.equal(login.status, 200);
  assert.equal(login.body.member.onboarding.confirmationRequired, true);
  assert.equal((await call('hr-work/villa-draft', {id: 'host-roster'})).status, 409);
  console.log(
    'PASS host WhatsApp: account preparation, permissions, phone normalization, live app link, confirmed 48-hour invitation, replacement and one-time U02 activation without a temporary password.',
  );
} finally {
  await mf.dispose();
}
