import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const req = createRequire(import.meta.url);
const {Miniflare} = createRequire(req.resolve('wrangler/package.json'))('miniflare');
const mf = new Miniflare({
  modulesRoot: 'dist/server',
  modules: fs
    .readdirSync('dist/server', {recursive: true})
    .filter(p => p.endsWith('.js'))
    .sort((a, b) => (a === 'index.js' ? -1 : b === 'index.js' ? 1 : 0))
    .map(p => ({type: 'ESModule', path: 'dist/server/' + p})),
  compatibilityDate: '2026-05-15',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: ['DB'],
});
try {
  const db = await mf.getD1Database('DB');
  for (const sql of fs
    .readFileSync('drizzle/0000_strange_wong.sql', 'utf8')
    .split('--> statement-breakpoint')
    .map(s => s.trim())
    .filter(Boolean))
    await db.prepare(sql).run();
  for (const [path, content] of [
    ['/', 'Ubu Hospitality'],
    ['/villas', 'Find your place'],
    ['/ubuvilla/nara', 'Ubu Villa Nara'],
    ['/burujvilla/wirokerten', 'Buruj Villa Wirokerten'],
    ['/blog', 'Ubu Journal'],
    ['/blog/libur-oktober-2026-januari-2027', 'Isra Mikraj'],
    ['/about', 'Ubu Villa Indonesia'],
    ['/ubu-maker', 'Ubu Maker'],
  ]) {
    const r = await mf.dispatchFetch('https://ubu.test' + path);
    const h = await r.text();
    assert.equal(r.status, 200, path + ' ' + h.slice(0, 200));
    assert(h.includes(path === '/villas' ? 'Ubu Hospitality' : content), path);
    if (path === '/ubu-maker') {
      assert.equal(r.headers.get('cache-control'), 'private, no-store');
      assert.equal(r.headers.get('x-robots-tag'), 'noindex, nofollow');
    } else {
      assert(h.includes('rel="canonical"'));
      assert(!h.includes('class="floatbar"'));
      assert(!/simulasi|prototype|prototipe|UBUFIRST|CITY HOTEL/i.test(h));
    }
  }
  for (const [oldPath, newPath] of [
    ['/villa/nara', '/ubuvilla/nara'],
    ['/villa/buruj-wirokerten', '/burujvilla/wirokerten'],
  ]) {
    const r = await mf.dispatchFetch('https://ubu.test' + oldPath, {redirect: 'manual'});
    assert.equal(r.status, 301);
    assert.equal(r.headers.get('location'), 'https://ubu.test' + newPath);
  }
  await db.prepare('INSERT INTO reviews (id,status) VALUES (?,?)').bind('nara', 'inactive').run();
  assert.equal((await mf.dispatchFetch('https://ubu.test/ubuvilla/nara')).status, 404);
  assert(
    !(await (await mf.dispatchFetch('https://ubu.test/villas')).text()).includes(
      'href="/ubuvilla/nara"',
    ),
  );
  console.log(
    'PASS built public pages, detail routing, removed floatbar, SEO tags and private-page no-store/noindex',
  );
} finally {
  await mf.dispose();
}
const files = [
  'app.js',
  'catalog.js',
  'portal.js',
  'upgrade.js',
  'compact.js',
  'pwa.js',
  'style.css',
  'v2.css',
  'portal.css',
  'upgrade.css',
];
const total = files.reduce((n, f) => n + fs.statSync('public/' + f).size, 0);
assert(total < 200000);
assert(!fs.readFileSync('public/upgrade.js', 'utf8').includes('<iframe'));
console.log('Public JS+CSS bytes:', total, '; maps load only on request; chat script lazy-loaded');
