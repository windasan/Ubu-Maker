import {createRequire} from 'node:module';
import {readFileSync, readdirSync} from 'node:fs';
import {createHash, pbkdf2Sync} from 'node:crypto';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const {build} = createRequire(require.resolve('vite/package.json'))('esbuild');
const {Miniflare} = createRequire(require.resolve('wrangler/package.json'))('miniflare');
await build({
  stdin: {
    contents: `import {api, ROUTES, EARLY_ROUTES} from './lib/api/_router';
      export default {fetch(req) {
        Date.now = () => Date.parse('2026-12-16T02:00:00Z');
        if (new URL(req.url).pathname === '/test-policy') return Response.json([...EARLY_ROUTES, ...ROUTES].map(({path,prefix,method,auth}) => ({path,prefix,method,auth})));
        return api(req, new URL(req.url).pathname.slice(5));
      }};`,
    resolveDir: process.cwd(),
  },
  outfile: '.sites-runtime/api-security.mjs',
  bundle: true,
  format: 'esm',
  external: ['cloudflare:workers'],
});
const mf = new Miniflare({
  modules: true,
  scriptPath: '.sites-runtime/api-security.mjs',
  compatibilityDate: '2026-05-15',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: ['DB'],
  r2Buckets: ['BUCKET'],
});
try {
  const db = await mf.getD1Database('DB');
  for (const file of readdirSync('drizzle')
    .filter(f => f.endsWith('.sql'))
    .sort()) {
    for (const sql of readFileSync('drizzle/' + file, 'utf8')
      .split('--> statement-breakpoint')
      .map(s => s.trim())
      .filter(Boolean))
      await db.prepare(sql).run();
  }
  const call = (path, {method = 'GET', body, cookie = '', origin = 'https://ubu.test'} = {}) =>
    mf.dispatchFetch('https://ubu.test/api/' + path, {
      method,
      headers: {Origin: origin, Cookie: cookie, 'Content-Type': 'application/json'},
      ...(method === 'POST' ? {body: body ?? '{}'} : {}),
    });
  const policy = await (await mf.dispatchFetch('https://ubu.test/test-policy')).json();
  const privateRoutes = policy.filter(r => r.auth === 'member' || typeof r.auth === 'object');
  for (const route of privateRoutes) {
    const method = Array.isArray(route.method) ? route.method[0] : route.method || 'GET';
    const path = route.path ?? route.prefix + '__probe';
    const response = await call(path, {method});
    assert.equal(response.status, 401, `${method} ${path} requires a session`);
    assert.match(response.headers.get('x-request-id'), /^[a-f\d-]{36}$/);
  }
  for (const body of ['null', '[]', '1', '"text"', '{']) {
    assert.equal((await call('login', {method: 'POST', body})).status, 400);
  }
  assert.equal((await call('login', {method: 'POST', origin: 'https://evil.test'})).status, 403);
  assert.equal((await call('owner/reset', {method: 'POST'})).status, 403);
  // Preserve legacy method statuses until a separately reviewed 405 migration.
  for (const [path, method] of [
    ['login', 'GET'],
    ['catalog', 'PUT'],
    ['preview/hr/me', 'POST'],
  ]) {
    assert.equal((await call(path, {method})).status, 404, `${method} ${path}`);
  }
  await db
    .prepare('INSERT INTO members VALUES(?,?,?,?,?,?,?,?,?)')
    .bind('staff', 'Staff', 'U09999', 'staff@example.test', '{}', 'unused', 'user', 'active', 1)
    .run();
  await db
    .prepare('INSERT INTO sessions VALUES(?,?,?)')
    .bind(createHash('sha256').update('staff').digest('hex'), 'staff', 4102444800)
    .run();
  assert.equal((await call('preview/hr/me', {cookie: 'ubu_session=staff'})).status, 403);
  assert.equal(
    (
      await call('quiz/start', {
        method: 'POST',
        cookie: 'ubu_session=staff',
        body: '{"mobileApp":true}',
      })
    ).status,
    409,
  );
  // A demo session must be handled before normal member authentication and
  // must never be allowed to write staff data.
  const salt = 'demo-test',
    password = 'Demo-test-123';
  await db
    .prepare('INSERT INTO maker_demo_accounts(employee,password) VALUES(?,?)')
    .bind(
      'DEMO-OFFICE',
      salt + ':' + pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex'),
    )
    .run();
  const demoLogin = await call('login', {
    method: 'POST',
    body: JSON.stringify({employee: 'DEMO-OFFICE', password}),
  });
  assert.equal(demoLogin.status, 200);
  const cookie = demoLogin.headers.get('set-cookie').split(';')[0];
  assert.equal((await (await call('me', {cookie})).json()).member.demo, true);
  assert.equal((await call('reports/config', {cookie})).status, 200);
  assert.equal((await call('team/update', {method: 'POST', cookie})).status, 403);
  assert.equal((await db.prepare('SELECT count(*) n FROM members').first()).n, 1);
  console.log(
    `PASS ${privateRoutes.length} protected routes, body/CSRF boundaries, preview and demo isolation`,
  );
} finally {
  await mf.dispose();
}
