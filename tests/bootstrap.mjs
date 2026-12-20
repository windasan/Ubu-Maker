import {createRequire} from 'node:module';
import {pbkdf2Sync} from 'node:crypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {firstAdminBatch, validateFirstAdmin} from '../scripts/first-admin-data.mjs';
import {capabilityDefaults} from '../lib/capability-definitions.ts';
const req = createRequire(import.meta.url);
const {build} = createRequire(req.resolve('vite/package.json'))('esbuild');
await build({
  entryPoints: ['tests/api-entry.ts'],
  outfile: '.sites-runtime/bootstrap-test.mjs',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  external: ['cloudflare:workers'],
});
const {Miniflare} = createRequire(req.resolve('wrangler/package.json'))('miniflare');
const initial = 'Test-initial-password';
const salt = 'test-salt';
const mf = new Miniflare({
  modules: true,
  scriptPath: '.sites-runtime/bootstrap-test.mjs',
  compatibilityDate: '2026-05-15',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: ['DB'],
  bindings: {
    KUNTO_INITIAL_HASH:
      salt + ':' + pbkdf2Sync(initial, salt, 100000, 32, 'sha256').toString('hex'),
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
  const call = async (path, data, cookie = '') => {
    const r = await mf.dispatchFetch('https://ubu.test/api/' + path, {
      method: 'POST',
      headers: {Origin: 'https://ubu.test', Cookie: cookie, 'Content-Type': 'application/json'},
      body: JSON.stringify(data),
    });
    return {
      status: r.status,
      body: await r.json(),
      cookie: r.headers.get('set-cookie')?.split(';')[0],
    };
  };
  assert.equal((await call('login', {nickname: 'Kunto', password: 'incorrect'})).status, 401);
  // Initial-hash configuration no longer creates an account through login.
  assert.equal((await call('login', {employee: 'U01002', password: initial})).status, 401);
  assert.equal((await db.prepare('SELECT count(*) n FROM members').first()).n, 0);
  const identity = {name: 'Kunto', employee: 'U01002', email: 'owner@example.test'};
  assert.throws(() => validateFirstAdmin({...identity, employee: 'bad'}));
  assert.throws(() => validateFirstAdmin({...identity, email: 'bad'}));
  assert.throws(() => validateFirstAdmin(identity, 'short'));
  validateFirstAdmin(identity, 'Long-test-password-123');
  const hashValue =
    'a'.repeat(32) +
    ':' +
    pbkdf2Sync(initial, 'a'.repeat(32), 100000, 32, 'sha256').toString('hex');
  const queries = firstAdminBatch(identity, hashValue, 'owner', 'bootstrap-audit', 1);
  const execute = batch => db.batch(batch.map(q => db.prepare(q.sql).bind(...q.params)));
  // A failing permission write must roll back the new privileged account too.
  const broken = [...queries];
  broken[2] = {sql: 'INSERT INTO missing_bootstrap_table VALUES (?)', params: ['test']};
  await assert.rejects(execute(broken));
  assert.equal((await db.prepare('SELECT count(*) n FROM members').first()).n, 0);
  assert.equal((await db.prepare('SELECT count(*) n FROM capabilities').first()).n, 0);
  await execute(queries);
  assert.equal(
    (
      await db
        .prepare('SELECT count(*) n FROM capabilities WHERE member=? AND granted=1')
        .bind('owner')
        .first()
    ).n,
    Object.keys(capabilityDefaults).length,
  );
  assert.equal(
    (await db.prepare("SELECT count(*) n FROM audit WHERE action='bootstrap.super_admin'").first())
      .n,
    1,
  );
  // A second run cannot create another administrator or replace the first account/password.
  const again = await execute(
    firstAdminBatch(
      {...identity, employee: 'U05000', email: 'another@example.test'},
      hashValue,
      'other-admin',
      'other-audit',
      2,
    ),
  );
  assert.equal(again.at(-1).results.length, 0);
  assert.equal((await db.prepare('SELECT count(*) n FROM members').first()).n, 1);
  const owner = await call('login', {employee: 'U01002', password: initial});
  assert.equal(owner.status, 200);
  assert.equal(owner.body.member.role, 'super_admin');
  assert(owner.body.member.caps.includes('owner'));
  assert(owner.body.member.caps.includes('chief'));
  assert.equal(
    (
      await call(
        'password/change',
        {currentPassword: initial, password: 'Replacement-password-123'},
        owner.cookie,
      )
    ).status,
    200,
  );
  assert.equal((await call('login', {employee: 'U01002', password: initial})).status, 401);
  assert.equal(
    (await call('login', {employee: 'U01002', password: 'Replacement-password-123'})).status,
    200,
  );
  console.log(
    'PASS: initial Kunto login, optional password change, initial password cannot restore access after change',
  );
} finally {
  await mf.dispose();
}
