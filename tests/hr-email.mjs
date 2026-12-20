import {createRequire} from 'node:module';
import fs from 'node:fs';
import {createHash, createHmac} from 'node:crypto';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const {build} = createRequire(require.resolve('vite/package.json'))('esbuild');
const {Miniflare} = createRequire(require.resolve('wrangler/package.json'))('miniflare');
await build({
  entryPoints: ['tests/api-entry.ts'],
  outfile: '.sites-runtime/hr-email-api.mjs',
  bundle: true,
  format: 'esm',
  external: ['cloudflare:workers'],
});
let outbound = 0;
let configured = false;
const hrSecret = 'test-hr-email-secret-12345678901234567890';
const options = {
  modules: true,
  scriptPath: '.sites-runtime/hr-email-api.mjs',
  compatibilityDate: '2026-05-15',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: ['DB'],
  r2Buckets: ['BUCKET'],
  outboundService: async request => {
    outbound++;
    if (!configured) throw Error('Unconfigured email must not call Google');
    assert.equal(request.url, 'https://script.google.com/macros/s/hr-email-test/exec');
    const body = await request.json();
    assert.equal(body.signature, createHmac('sha256', hrSecret).update(body.payload).digest('hex'));
    const data = JSON.parse(body.payload);
    assert.equal(data.email, 'target@example.test');
    assert.match(
      data.verifyUrl,
      /^https:\/\/ubu\.team\.cryed\.cloud\/ubu-maker#verify=[a-f0-9]{64}$/,
    );
    return Response.json({ok: true, sender: 'cyborged30s@gmail.com'});
  },
};
const mf = new Miniflare(options);
try {
  let db = await mf.getD1Database('DB');
  for (const name of fs
    .readdirSync('drizzle')
    .filter(f => f.endsWith('.sql'))
    .sort())
    for (const sql of fs
      .readFileSync('drizzle/' + name, 'utf8')
      .split('--> statement-breakpoint')
      .map(s => s.trim())
      .filter(Boolean))
      await db.prepare(sql).run();
  for (const [id, employee, role] of [
    ['owner', 'U01002', 'super_admin'],
    ['target', 'U05001', 'user'],
  ])
    await db
      .prepare('INSERT INTO members VALUES(?,?,?,?,?,?,?,?,?)')
      .bind(id, id, employee, id + '@example.test', '{}', 'unused', role, 'active', 1)
      .run();
  await db
    .prepare('INSERT INTO sessions VALUES(?,?,?)')
    .bind(createHash('sha256').update('test-owner').digest('hex'), 'owner', 4102444800)
    .run();
  await db
    .prepare('INSERT INTO hr_roster VALUES(?,?,?,?,?,?,?,?,?,?)')
    .bind(
      'test-roster',
      'Target',
      'U05001',
      'target',
      'Kantor',
      'Office',
      'target@example.test',
      '',
      1,
      'email-test',
    )
    .run();
  await db
    .prepare('INSERT INTO employee_onboarding(employee,member,source) VALUES(?,?,?)')
    .bind('U05001', 'target', '{}')
    .run();
  const call = (path, body) =>
    mf.dispatchFetch('https://ubu.test/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        Origin: 'https://ubu.test',
        Cookie: 'ubu_session=test-owner',
        'Content-Type': 'application/json',
      },
      ...(body ? {body: JSON.stringify(body)} : {}),
    });
  const state = await call('hr-work/state');
  assert.equal(state.status, 200);
  const data = await state.json();
  assert.equal(data.emailConfigured, false);
  const before = await db
    .prepare('SELECT * FROM employee_onboarding WHERE member=?')
    .bind('target')
    .first();
  const result = await call('hr-work/invite', {id: 'test-roster'});
  assert.equal(result.status, 503);
  const body = await result.json();
  assert.match(body.error, /Email verifikasi belum diaktifkan/);
  const after = await db
    .prepare('SELECT * FROM employee_onboarding WHERE member=?')
    .bind('target')
    .first();
  assert.deepEqual(after, before);
  assert.equal(outbound, 0);
  assert(!JSON.stringify(body).includes('invite_hash'));
  assert(!JSON.stringify(body).includes('invite_token'));
  configured = true;
  await mf.setOptions({
    ...options,
    bindings: {
      UBU_HR_EMAIL_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/hr-email-test/exec',
      UBU_HR_EMAIL_SECRET: hrSecret,
    },
  });
  db = await mf.getD1Database('DB');
  assert.equal((await (await call('hr-work/state')).json()).emailConfigured, true);
  const sent = await call('hr-work/invite', {id: 'test-roster'});
  assert.equal(sent.status, 200);
  assert.deepEqual(await sent.json(), {sent: true});
  const saved = await db
    .prepare('SELECT sent,expires FROM employee_onboarding WHERE member=?')
    .bind('target')
    .first();
  assert(saved.sent > 0);
  assert(saved.expires > saved.sent);
  assert.equal((await call('hr-work/invite', {id: 'test-roster'})).status, 409);
  assert.equal(outbound, 1, 'A still-valid invitation must not send a duplicate');
  console.log(
    'PASS HR email: unconfigured service returns explicit 503 before mutating onboarding or calling Apps Script.',
  );
} finally {
  await mf.dispose();
}
