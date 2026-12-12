import {createRequire} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
const req = createRequire(import.meta.url);
const {build} = createRequire(req.resolve('vite/package.json'))('esbuild');
const {Miniflare} = createRequire(req.resolve('wrangler/package.json'))('miniflare');
await build({
  entryPoints: ['tests/api-entry.ts'],
  outfile: '.sites-runtime/creative-test.mjs',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  external: ['cloudflare:workers'],
});
const mf = new Miniflare({
  modules: true,
  scriptPath: '.sites-runtime/creative-test.mjs',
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
  for (const [id, role, division, level] of [
    ['owner', 'super_admin', 'Management', 'chief'],
    ['alice', 'user', 'Operations', 'staff'],
    ['bob', 'user', 'Operations', 'staff'],
    ['other', 'user', 'Finance & Accounting', 'staff'],
    ['spv', 'user', 'Operations', 'spv'],
    ['hr', 'user', 'HR & GA', 'hr'],
    ['manager', 'user', 'Management', 'manager'],
    ['unassigned', 'user', '', 'staff'],
  ]) {
    await db
      .prepare('INSERT INTO members VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(id, id, id, id + '@example.test', '{}', 'unused', role, 'active', 1)
      .run();
    await db
      .prepare('INSERT INTO report_people VALUES (?,?,?,?,?)')
      .bind(id, division, level, null, 1)
      .run();
    const hash = Buffer.from(
      await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(id)),
    ).toString('hex');
    await db.prepare('INSERT INTO sessions VALUES (?,?,?)').bind(hash, id, 4102444800).run();
  }
  const call = async (path, data, id = 'alice') => {
    const multipart = data instanceof FormData;
    let body = data ? (multipart ? data : JSON.stringify(data)) : undefined,
      headers = {Cookie: 'ubu_session=' + id, Origin: 'https://ubu.test', 'cf-connecting-ip': id};
    if (data && !multipart) headers['Content-Type'] = 'application/json';
    if (multipart) {
      const req = new Request('https://ubu.test', {method: 'POST', body});
      headers['Content-Type'] = req.headers.get('content-type');
      body = new Uint8Array(await req.arrayBuffer());
    }
    const r = await mf.dispatchFetch('https://ubu.test/api/' + path, {
      method: data ? 'POST' : 'GET',
      headers,
      body,
    });
    const type = r.headers.get('content-type');
    return {
      status: r.status,
      body: type?.includes('json') ? await r.json() : await r.arrayBuffer(),
      cache: r.headers.get('cache-control'),
    };
  };
  await db
    .prepare(
      "UPDATE report_people SET division='Creative & Content' WHERE member IN ('alice','bob','spv')",
    )
    .run();
  const card = {
    id: 'c1',
    campaign: 'Liburan',
    title: 'Reels',
    channel: 'IG',
    creator: 'alice',
    publisher: 'bob',
    due: '2026-12-01',
    target: '2026-12-02',
    brief: 'Villa tour',
  };
  async function check(path, data, id, status) {
    const result = await call('creative/' + path, data, id);
    assert.equal(result.status, status, JSON.stringify(result.body));
    return result.body;
  }
  await check('board', null, 'bad', 401);
  await check('board', null, 'other', 403);
  await check('create', card, 'spv', 200);
  await check('create', card, 'spv', 200);
  assert.equal((await check('board', null, 'alice', 200)).cards.length, 1);
  const update = (version, action, value, id, status) =>
    check('update', {id: 'c1', version, action, value}, id, status);
  await update(0, 'next', 'https://example.test/draft', 'bob', 403);
  await update(0, 'next', 'https://example.test/draft', 'alice', 200);
  await update(0, 'next', '', 'spv', 409);
  await update(1, 'revise', 'Ganti judul', 'spv', 200);
  await update(2, 'next', 'https://example.test/draft2', 'alice', 200);
  await update(3, 'next', '', 'spv', 200);
  await update(4, 'next', '2026-12-02T18:00', 'bob', 200);
  await update(5, 'next', 'https://example.test/reels', 'bob', 200);
  assert.equal((await check('board', null, 'alice', 200)).cards[0].stage, 4);
  await check('create', {...card, id: 'web'}, 'spv', 200);
  const details = {
    id: 'web',
    version: 0,
    villa: 'nara',
    photo: 'nara.jpg',
    caption: 'Villa Nara',
    pillar: 'Tur villa',
  };
  await check('details', details, 'alice', 200);
  await check('details', details, 'alice', 409);
  await check('update', {id: 'web', version: 0, action: 'next', value: ''}, 'alice', 200);
  await check('details', {...details, version: 1}, 'spv', 409);
  let web = (await check('board', null, 'alice', 200)).cards.find(c => c.id === 'web');
  assert.equal(web.draft, 'https://ubu.team/ubu-maker?studio=1&card=web');
  assert.equal(web.villa, 'nara');
  await check('update', {id: 'web', version: 1, action: 'next'}, 'spv', 200);
  await check(
    'update',
    {id: 'web', version: 2, action: 'next', value: '2026-12-02T10:00'},
    'bob',
    200,
  );
  await check('update', {id: 'web', version: 3, action: 'next', value: ''}, 'bob', 200);
  const entry = {
    id: 'web',
    kind: 'budget',
    entry: 'b1',
    title: 'Produksi',
    person: 'alice',
    day: '2026-12-02',
    detail: {planned: 30000, spent: 25000},
    version: 0,
  };
  await check('entry', entry, 'alice', 403);
  await check('entry', entry, 'spv', 200);
  await check('entry', entry, 'spv', 200);
  assert.equal((await check('board', null, 'alice', 200)).entries.length, 0);
  assert.equal((await check('board', null, 'spv', 200)).entries[0].detail.spent, 25000);
  await db.prepare("UPDATE report_people SET division='Sales & CRM' WHERE member='manager'").run();
  assert.equal((await check('board', null, 'manager', 200)).cards.length, 0);
  await check('entry', {...entry, entry: 'bad', kind: 'comment'}, 'manager', 404);
  for (const [kind, detail] of Object.entries({
    task: {},
    issue: {priority: 'Tinggi'},
    meeting: {},
    comment: {},
    asset: {url: 'https://ubu.team/ubuvilla/nara'},
    social: {reach: 10, views: 11, clicks: 2, engagement: 3},
    event: {goal: 20, actual: 15, enquiries: 2},
    kol: {fee: 100000, views: 250, clicks: 5},
  })) {
    const data = {...entry, kind, entry: kind, detail};
    await check('entry', data, 'spv', 200);
    await check('entry', {...data, version: 1, title: 'Diperbarui'}, 'spv', 200);
    await check('entry', {...data, version: 1}, 'spv', 409);
  }
  await check('close', {id: 'web', kind: 'issue', entry: 'issue', version: 2}, 'alice', 200);
  await build({
    entryPoints: ['lib/creative-studio.ts'],
    outfile: '.sites-runtime/studio-job.mjs',
    bundle: true,
    format: 'esm',
    platform: 'node',
  });
  const {studioReminders} = await import('../.sites-runtime/studio-job.mjs');
  const clock = new Date('2026-12-03T04:00:00Z');
  await studioReminders(db, clock);
  await studioReminders(db, clock);
  const alerts = (
    await db.prepare("SELECT * FROM maker_notifications WHERE kind='studio-due'").all()
  ).results;
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].recipient, 'alice');
  assert.equal(alerts[0].target, 'web');
  console.log(
    'PASS internal links, optional social URL, sales scope, financial access, reports, stale edits and reminder deduplication',
  );
  console.log('PASS creative access, retry, revision, review, schedule and publication');
} finally {
  await mf.dispose();
}
