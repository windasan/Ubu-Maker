import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {loadMakerModules} from './helpers/maker-runtime.mjs';

const content = {innerHTML: ''};
const status = {};
const location = new URL('https://ubu.test/ubu-maker');
const entries = [location.href];
let position = 0;
const handlers = new Map();
const history = {
  pushState(_, __, url) {
    location.href = new URL(url, location).href;
    entries.splice(++position, entries.length, location.href);
  },
  replaceState(_, __, url) {
    location.href = new URL(url, location).href;
    entries[position] = location.href;
  },
  async back() {
    if (position) location.href = entries[--position];
    await handlers.get('hashchange')?.();
  },
  async forward() {
    if (position < entries.length - 1) location.href = entries[++position];
    await handlers.get('hashchange')?.();
  },
};
const requests = [];
const context = vm.createContext({
  URLSearchParams,
  FormData,
  location,
  history,
  navigator: {onLine: true},
  window: {
    addEventListener: (name, handler) => handlers.set(name, handler),
    removeEventListener: name => handlers.delete(name),
  },
  document: {querySelector: selector => (selector === '#content' ? content : status)},
  fetch: async (url, options) => {
    requests.push({url, options});
    return {ok: true, json: async () => ({member: null, questions: []})};
  },
});
const {core} = await loadMakerModules(['core'], context);
core.session.me = {id: 'staff', role: 'user'};
const rendered = [];
core.registerView('dashboard', () => rendered.push('dashboard'));
core.registerView('daily', segments => rendered.push('daily:' + segments.join('/')));
core.registerView(
  'team',
  () => rendered.push('team'),
  member => member.role === 'super_admin',
);
assert(core.getView('daily'));
await core.startRouter();
assert.equal(rendered.at(-1), 'dashboard');
await core.navigate('daily', 'mine');
assert.equal(location.hash, '#/daily/mine');
assert.equal(rendered.at(-1), 'daily:mine');
await core.navigate('dashboard');
await history.back();
assert.equal(rendered.at(-1), 'daily:mine');
await history.forward();
assert.equal(rendered.at(-1), 'dashboard');
await core.navigate('team');
assert(content.innerHTML.includes('Akses terbatas'));
assert(!rendered.includes('team'));
core.session.me.role = 'super_admin';
await core.renderRoute();
assert.equal(rendered.at(-1), 'team');
core.setNavigationGuard(() => false);
const before = location.href;
await core.navigate('daily');
assert.equal(location.href, before, 'unsaved form blocks button navigation');
location.hash = '#/daily';
await core.renderRoute();
assert.equal(location.href, before, 'unsaved form blocks Back/Forward rendering');
core.setNavigationGuard(() => true);
await core.navigate('missing');
assert(content.innerHTML.includes('Halaman tidak ditemukan'));
location.hash = '#/%E0%A4';
await core.renderRoute();
assert(content.innerHTML.includes('Halaman tidak ditemukan'), 'bad URL encoding stays contained');
core.session.me = null;
await core.navigate('daily');
assert(content.innerHTML.includes('Silakan masuk kembali'));

// All feature requests, including modules, share preview and demo handling.
core.session.previewKind = 'staff';
await core.api('reports/config');
assert.equal(requests.at(-1).url, '/api/preview/staff/reports/config');
const count = requests.length;
await assert.rejects(core.api('profile', {nickname: 'test'}), /hanya untuk melihat/);
assert.equal(requests.length, count, 'preview cannot issue writes');
await core.api('quiz/lock', {});
await core.api('quiz/submit', {});
const quiz = await core.api('quiz/start');
assert.equal(quiz.locked, true);
assert.equal(quiz.submitted, true);
core.session.previewKind = '';
core.session.me = {id: 'demo', demo: true};
core.setDemoSimulator(() => ({reports: []}));
const demoCount = requests.length;
await core.api('reports/list?month=2026-12');
assert.equal(requests.length, demoCount);

for (const kind of ['reset', 'verify', 'activate']) {
  core.stopRouter();
  location.hash = '#' + kind + '=synthetic-test-token';
  assert.equal(core.resolveRoute(location.hash), null);
  const recovery = core.consumeRecoveryToken();
  assert.equal(recovery.kind, kind);
  assert.equal(recovery.token, 'synthetic-test-token');
  assert.equal(location.hash, '');
  assert(!entries[position].includes('synthetic-test-token'));
  assert(!handlers.has('hashchange'));
}
let handledRecovery;
core.setRecoveryHandler(recovery => {
  handledRecovery = recovery;
});
await core.startRouter();
location.hash = '#reset=synthetic-test-token';
await handlers.get('hashchange')();
assert.equal(handledRecovery.kind, 'reset', 'same-page recovery also takes priority');
assert.equal(location.hash, '');
assert(!handlers.has('hashchange'), 'routing stops while completing recovery');
const shell = fs.readFileSync('components/maker/maker.js', 'utf8');
const startup = shell.slice(shell.lastIndexOf('(async () => {'));
assert(startup.indexOf('consumeRecoveryToken()') < startup.indexOf("api('me')"));

// Every native module import resolves to a versioned root asset, with one entry point.
const html = fs.readFileSync('public/maker.html', 'utf8');
const imports = JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/s)[1]).imports;
assert.equal([...html.matchAll(/<script type="module"/g)].length, 1);
for (const file of fs.readdirSync('components/maker')) {
  if (!file.endsWith('.js')) continue;
  const source = fs.readFileSync('components/maker/' + file, 'utf8');
  if (!/^(import|export)\s/m.test(source)) continue;
  assert(imports['/' + file]?.includes('?v='), file + ' must be versioned');
  for (const [, relative] of source.matchAll(/(?:from\s+|import\s*)['"](\.\/.+?\.js)['"]/g)) {
    const target = '/' + path.posix.basename(relative);
    assert(imports[target]?.includes('?v='), file + ' imports ' + target);
  }
}
console.log(
  'PASS Maker ESM imports, history, permissions, unsaved forms, preview/demo, recovery isolation',
);
