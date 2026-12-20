import {createRequire} from 'node:module';
import {pbkdf2Sync} from 'node:crypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';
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
  await db
    .prepare('INSERT INTO members VALUES(?,?,?,?,?,?,?,?,?)')
    .bind(
      'owner',
      'Kunto',
      'U01002',
      'owner@example.test',
      '{}',
      salt + ':' + pbkdf2Sync(initial, salt, 100000, 32, 'sha256').toString('hex'),
      'super_admin',
      'active',
      1,
    )
    .run();
  const owner = await call('login', {employee: 'U01002', password: initial});
  assert.equal(owner.status, 200);
  assert.equal(owner.body.member.role, 'super_admin');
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
