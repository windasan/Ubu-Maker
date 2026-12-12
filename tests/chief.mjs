import {createRequire} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const req = createRequire(import.meta.url),
  {build} = createRequire(req.resolve('vite/package.json'))('esbuild'),
  {Miniflare} = createRequire(req.resolve('wrangler/package.json'))('miniflare');
await build({
  entryPoints: ['tests/api-entry.ts'],
  outfile: '.sites-runtime/chief-test.mjs',
  bundle: true,
  format: 'esm',
  external: ['cloudflare:workers'],
});
const mf = new Miniflare({
  modules: true,
  scriptPath: '.sites-runtime/chief-test.mjs',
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
      .map(x => x.trim())
      .filter(Boolean))
      await db.prepare(sql).run();
  for (const id of ['U01001', 'U01002', 'U01003', 'U01009', 'U01019', 'U01034', 'outsider']) {
    await db
      .prepare('INSERT INTO members VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(
        id,
        id,
        id,
        id + '@example.test',
        '{}',
        'unused',
        id === 'outsider' ? 'super_admin' : 'user',
        'active',
        1,
      )
      .run();
    await db
      .prepare('INSERT INTO sessions VALUES (?,?,?)')
      .bind(createHash('sha256').update(id).digest('hex'), id, 4102444800)
      .run();
  }
  const call = async (id, path, data) => {
    const r = await mf.dispatchFetch('https://ubu.test/api/' + path, {
      method: data ? 'POST' : 'GET',
      headers: {
        Cookie: 'ubu_session=' + id,
        Origin: 'https://ubu.test',
        'Content-Type': 'application/json',
      },
      body: data ? JSON.stringify(data) : undefined,
    });
    return {status: r.status, cache: r.headers.get('cache-control'), data: await r.json()};
  };
  assert.equal((await call('unknown', 'chief/list')).status, 401);
  for (const id of ['U01009', 'U01019', 'U01034', 'outsider']) {
    assert.equal((await call(id, 'chief/list')).status, 403);
    assert.equal((await call(id, 'chief/save', {})).status, 403);
    assert.equal((await call(id, 'me')).data.member.chief, false);
  }
  for (const id of ['U01001', 'U01002', 'U01003']) {
    const r = await call(id, 'chief/list');
    assert.equal(r.status, 200);
    assert.equal(r.data.rows.length, 10);
    assert.match(r.cache, /no-store/);
    assert.equal((await call(id, 'me')).data.member.chief, true);
  }
  let rows = (await call('U01002', 'chief/list')).data.rows;
  assert.equal(rows.find(x => x.id === 'transisi-gm').pic, 'Vestika (PIC transisi sementara)');
  assert(rows.every(x => x.due <= '2026-11-30'));
  assert.equal(rows[0].id, 'investasi');
  let r = rows[0],
    payload = {...r, note: 'Alur keputusan disepakati Direksi.', status: 'Selesai'};
  assert.equal((await call('U01003', 'chief/save', {...payload, due: '2026-02-30'})).status, 400);
  assert.equal((await call('U01003', 'chief/save', {...payload, note: ''})).status, 400);
  assert.equal((await call('U01003', 'chief/save', payload)).status, 200);
  assert.equal((await call('U01001', 'chief/save', payload)).status, 409);
  r = (await call('U01001', 'chief/list')).data.rows.find(x => x.id === r.id);
  assert.equal(r.status, 'Selesai');
  assert.equal(r.version, 2);
  assert.equal(r.note, payload.note);
  assert.equal(
    (await db.prepare("SELECT count(*) count FROM audit WHERE action='chief.update'").first())
      .count,
    1,
  );
  await db
    .prepare(
      'INSERT INTO employee_onboarding(employee,member,source,password_changed,confirmed) VALUES (?,?,?,?,?)',
    )
    .bind('U01003', 'U01003', '{}', 0, 0)
    .run();
  assert.equal((await call('U01003', 'chief/list')).status, 403);
  await db.prepare("UPDATE members SET status='inactive' WHERE id='U01001'").run();
  assert.equal((await call('U01001', 'chief/list')).status, 401);
  console.log(
    'PASS Chief: exact three accounts; deny HR, staff, GM, other super admin and unauthenticated; onboarding/active gates; ten persistent seeds; date validation, shared updates, conflict protection, audit.',
  );
} finally {
  await mf.dispose();
}
