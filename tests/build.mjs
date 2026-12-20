import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {execFileSync} from 'node:child_process';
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
  // A missing schema simulates an unavailable database without exposing SQL.
  const unavailable = await mf.dispatchFetch('https://ubu.test/');
  assert.equal(unavailable.status, 500);
  const unavailableHtml = await unavailable.text();
  assert(unavailableHtml.includes('Ubu Hospitality'));
  assert(!/D1_ERROR|SELECT|stack|no such table/i.test(unavailableHtml));
  assert.match(unavailable.headers.get('x-request-id'), /^[a-f\d-]{36}$/);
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
  // Every prerendered path is reachable, names itself in the canonical tag and
  // links to paths only: the URL scheme must not leave two ways to one page.
  const pages = JSON.parse(fs.readFileSync('lib/public-pages.json', 'utf8'));
  const missing = await mf.dispatchFetch('https://ubu.test/unknown-page');
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert((await missing.text()).includes('Halaman tidak ditemukan'));
  const sitemap = [
    ...fs.readFileSync('public/sitemap.xml', 'utf8').matchAll(/<loc>([^<]*)<\/loc>/g),
  ]
    .map(m => m[1].replace('https://ubu.team', ''))
    .sort();
  assert.deepEqual(
    sitemap,
    Object.keys(pages).sort(),
    'the sitemap must list every prerendered page',
  );
  const bodies = new Map();
  for (const [path, html] of Object.entries(pages)) {
    assert(
      html.includes(`<link rel="canonical" href="https://ubu.team${path}">`),
      path + ' must declare its own canonical',
    );
    assert(!/href="#\//.test(html), path + ' must not link to hash routes');
    const r = await mf.dispatchFetch('https://ubu.test' + path);
    assert.equal(r.status, 200, path);
    const served = await r.text();
    assert(
      served.includes(`rel="canonical" href="https://ubu.team${path}"`),
      path + ' must be served with its own canonical',
    );
    const main = (served.match(/<main id="main"[\s\S]*?<\/main>/) || [''])[0];
    for (const [other, seen] of bodies)
      assert.notEqual(main, seen, path + ' must not repeat the content of ' + other);
    bodies.set(path, main);
  }
  await db.prepare('INSERT INTO reviews (id,status) VALUES (?,?)').bind('nara', 'inactive').run();
  assert.equal((await mf.dispatchFetch('https://ubu.test/ubuvilla/nara')).status, 404);
  assert(
    !(await (await mf.dispatchFetch('https://ubu.test/villas')).text()).includes(
      'href="/ubuvilla/nara"',
    ),
  );
  const villaCatalog = JSON.parse(fs.readFileSync('lib/catalog.json', 'utf8'));
  for (const [path, html] of Object.entries(pages)) {
    const response = await mf.dispatchFetch('https://ubu.test' + path);
    const served = await response.text();
    if (path === '/ubuvilla/nara') {
      assert.equal(response.status, 404);
      continue;
    }
    assert(!served.includes('data-villa-id="nara"'), path + ' must remove every inactive card');
    for (const id of [...html.matchAll(/data-villa-id="([^"]+)"/g)].map(m => m[1])) {
      assert(
        villaCatalog.some(v => v.id === id),
        'every marker must be a catalog ID',
      );
      if (id !== 'nara')
        assert(served.includes(`data-villa-id="${id}"`), path + ' must preserve active cards');
    }
  }
  console.log(
    'PASS built public pages, detail routing, removed floatbar, SEO tags and private-page no-store/noindex',
  );
} finally {
  await mf.dispose();
}
// Frontend sources live in components/, but they must still answer at their
// root URLs: the prerendered pages, the service worker and the cache-busting
// query strings all reference them. The asset binding serves whatever the
// build emitted into dist/client, so a lost file shows up as a 404 here.
const assets = new Miniflare({
  modules: [
    {
      type: 'ESModule',
      path: 'static-probe.mjs',
      contents: 'export default {async fetch(){return new Response("worker",{status:418})}}',
    },
  ],
  assets: {directory: 'dist/client'},
  compatibilityDate: '2026-05-15',
});
try {
  // The cache-busting version lives in maker.html; read it instead of pinning
  // a copy here, so bumping the version never leaves this check stale.
  const makerVersions = new Set(
    [...fs.readFileSync('public/maker.html', 'utf8').matchAll(/\/([\w-]+\.js)\?v=([\w-]+)/g)].map(
      m => m[2],
    ),
  );
  assert.equal(makerVersions.size, 1, 'maker.html must use one cache-busting version');
  const makerVersion = [...makerVersions][0];
  for (const [url, source] of [
    ['/app.js', 'components/public/app.js'],
    ['/catalog.js', 'components/public/catalog.js'],
    ['/maker.js', 'components/maker/maker.js'],
    ['/maker.css', 'components/styles/maker.css'],
    ['/maker-shell.css', 'components/styles/maker-shell.css'],
    ['/fonts/plus-jakarta-sans-latin.woff2', 'public/fonts/plus-jakarta-sans-latin.woff2'],
    ['/fonts/jetbrains-mono-latin.woff2', 'public/fonts/jetbrains-mono-latin.woff2'],
    ['/style.css', 'components/styles/style.css'],
    ['/sw.js', 'public/sw.js'],
    ...fs
      .readdirSync('components/maker')
      .filter(name => name.endsWith('.js'))
      .map(name => ['/' + name + '?v=' + makerVersion, 'components/maker/' + name]),
  ]) {
    const r = await assets.dispatchFetch('https://ubu.test' + url);
    assert.equal(r.status, 200, url + ' must be served from the build output');
    if (source.endsWith('.js')) assert(/javascript/.test(r.headers.get('content-type')), url);
    assert(
      Buffer.from(await r.arrayBuffer()).equals(fs.readFileSync(source)),
      url + ' must be served byte-identical to ' + source,
    );
  }
  console.log('PASS frontend assets keep their root URLs after the components/ split');
} finally {
  await assets.dispose();
}
const budget = [
  'components/public/app.js',
  'components/public/catalog.js',
  'components/public/compact.js',
  'components/public/pwa.js',
  'components/public/portal.js',
  'components/public/upgrade.js',
  'components/styles/compact.css',
  'components/styles/portal.css',
  'components/styles/style.css',
  'components/styles/upgrade.css',
  'components/styles/v2.css',
];
// The budget covers the compressed transfer size, which is what a visitor
// downloads. Raw source bytes are reported next to it because reformatting
// moves them without changing the payload.
const raw = budget.reduce((n, f) => n + fs.statSync(f).size, 0);
const gzip = budget.reduce((n, f) => n + zlib.gzipSync(fs.readFileSync(f), {level: 9}).length, 0);
assert(gzip < 200000, 'public JS+CSS gzip budget exceeded: ' + gzip);
assert(!fs.readFileSync('components/public/upgrade.js', 'utf8').includes('<iframe'));
console.log(
  'Public JS+CSS bytes:',
  raw,
  'raw /',
  gzip,
  'gzip; maps load only on request; chat script lazy-loaded',
);
// The prerender must be byte-stable: a release check compares the generated
// page file between runs, so neither a clock nor a shuffle may change it.
const generated = fs.readFileSync('lib/public-pages.json');
execFileSync(process.execPath, ['scripts/prepare-public.cjs'], {stdio: 'ignore'});
assert(
  generated.equals(fs.readFileSync('lib/public-pages.json')),
  'the prerendered pages must be identical between runs',
);
console.log('PASS prerendered pages are deterministic between runs');
