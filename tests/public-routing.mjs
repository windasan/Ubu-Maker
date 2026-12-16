import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// The public app runs as a plain script in the browser, so the same globals it
// expects are stubbed here and the real sources are evaluated in a vm.
const els = {};
const el = id =>
  (els[id] ??= {
    innerHTML: '',
    textContent: '',
    value: '',
    dataset: {},
    classList: {
      toggle() {
        return true;
      },
    },
    setAttribute() {},
    addEventListener() {},
    showModal() {},
    close() {},
  });
const store = () => ({
  getItem() {
    return null;
  },
  setItem() {},
  removeItem() {},
});
const ctx = {
  document: {
    getElementById: el,
    querySelector: () => null,
    querySelectorAll: () => [],
    documentElement: {},
    createElement: () => ({click() {}}),
    addEventListener() {},
  },
  localStorage: store(),
  sessionStorage: store(),
  location: {hash: '', pathname: '/'},
  history: {replaceState() {}, pushState() {}},
  window: {scrollTo() {}, addEventListener() {}},
  scrollY: 0,
  navigator: {},
  Intl,
  Date,
  console,
  URL,
  Blob,
  setTimeout,
};
vm.createContext(ctx);
for (const name of ['catalog', 'app', 'portal', 'upgrade', 'compact'])
  vm.runInContext(fs.readFileSync(`components/public/${name}.js`, 'utf8'), ctx);
const run = expr => vm.runInContext(expr, ctx);
// Values crossing the vm boundary keep their realm, so copies are made here.
const parts = () => [...run('route()')];
const at = (pathname, hash = '') => {
  ctx.location.pathname = pathname;
  ctx.location.hash = hash;
};

// The path names the page.
for (const [path, expected] of [
  ['/', []],
  ['/about', ['about']],
  ['/about/story', ['about', 'story']],
  ['/about/brands', ['about', 'brands']],
  ['/about/standards', ['about', 'standards']],
  ['/help', ['help']],
  ['/help/contact', ['help', 'contact']],
  ['/villas', ['search']],
  ['/search/ubu', ['search', 'ubu']],
  ['/search/buruj', ['search', 'buruj']],
  ['/experience', ['experience']],
  ['/experience/extras', ['experience', 'extras']],
  ['/blog', ['blog']],
  ['/blog/family', ['blog', 'family']],
  ['/offers', ['offers']],
  ['/offers/new', ['offers', 'new']],
  ['/partnership', ['partnership']],
  ['/partnership/apply', ['partnership', 'apply']],
  ['/legal/privacy', ['legal', 'privacy']],
  ['/sitemap', ['sitemap']],
  ['/brand/ubu-villa', ['brand', 'ubu-villa']],
  ['/ubuvilla/nara', ['stay', 'nara']],
  ['/burujvilla/wirokerten', ['stay', 'buruj-wirokerten']],
  ['/blog/libur-oktober-2026-januari-2027', ['blog', 'libur-oktober-2026-januari-2027']],
]) {
  at(path);
  assert.deepEqual(parts(), expected, path + ' must resolve to its own page');
}

// Links that already existed keep working, and in-page anchors are not routes.
at('/', '#/about/story');
assert.deepEqual(parts(), ['about', 'story'], 'legacy #/ links must still resolve');
at('/about', '#main');
assert.deepEqual(parts(), ['about'], 'in-page anchors must not change the page');

// The canonical of a page is its own path, never the home page.
for (const [path, canonical] of [
  ['/about', '/about'],
  ['/about/story', '/about/story'],
  ['/villas', '/villas'],
  ['/ubuvilla/nara', '/ubuvilla/nara'],
  ['/blog/family', '/blog/family'],
  ['/partnership/apply', '/partnership/apply'],
]) {
  at(path);
  assert.equal(run('canonicalFor(route())'), canonical, path + ' must declare its own canonical');
}
at('/');
assert.equal(run('canonicalFor(route())'), '/', 'the home page keeps its own canonical');

// Internal links use the path scheme; flows that need a reload keep the hash.
assert.match(run("link('about', 'x')"), /href="\/about"/);
assert.match(run("link('search', 'x')"), /href="\/villas"/);
assert.match(run("link('legal/privacy', 'x')"), /href="\/legal\/privacy"/);
assert.match(run("link('booking/nara', 'x')"), /href="\/#\/booking\/nara"/);
assert.match(run("link('stay/nara', 'x')"), /href="\/ubuvilla\/nara"/);

// Only pages the app can render are handled without a reload.
assert.equal(run("clientRoute('/about')"), true);
assert.equal(run("clientRoute('/villas')"), true);
assert.equal(run("clientRoute('/ubuvilla/nara')"), true);
assert.equal(run("clientRoute('/blog/family')"), true);
assert.equal(run("clientRoute('/ubu-maker')"), false);
assert.equal(run("clientRoute('/assets/ubu-logo-official.jpg')"), false);
assert.equal(run("clientRoute('/api/login')"), false);
assert.equal(run("clientRoute('https://ubu.team/about')"), false);
assert.equal(run("clientRoute('#/about')"), false);

console.log('PASS public routing resolves paths, keeps legacy links and separates flows');
