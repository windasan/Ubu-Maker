import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {loadMakerModules} from './helpers/maker-runtime.mjs';
const element = () => ({
  children: [],
  attributes: {},
  classList: {toggle() {}},
  replaceChildren() {
    this.children = [];
  },
  remove() {},
  append(...nodes) {
    this.children.push(...nodes);
  },
  setAttribute(k, v) {
    this.attributes[k] = v;
  },
  addEventListener(event, callback) {
    this[event] = callback;
  },
});
const notice = element();
const host = {
  innerHTML: '',
  insertAdjacentHTML(_, html) {
    this.innerHTML += html;
  },
  querySelectorAll() {
    return [];
  },
  querySelector(selector) {
    return selector === '#hr-notice' ? notice : null;
  },
};
const context = vm.createContext({
  Intl,
  Date,
  setTimeout,
  clearTimeout,
  URLSearchParams,
  FormData,
  AbortController,
  navigator: {onLine: true},
  window: {addEventListener() {}, removeEventListener() {}},
  MutationObserver: class {
    observe() {}
  },
  document: {querySelector: () => host, createElement: element, addEventListener() {}},
});
const modules = await loadMakerModules(['core', 'directory-tools', 'hr-work'], context);
const directory = modules['directory-tools'];
assert.equal(
  modules['hr-work'].isUncertainHrAction({status: 503, message: 'Email belum diaktifkan'}),
  false,
);
assert.equal(modules['hr-work'].isUncertainHrAction({kind: 'network'}), true);
assert.equal(modules['hr-work'].isUncertainHrAction({kind: 'response', status: 503}), true);
for (const [input, expected] of [
  ['Kantor', 'Office'],
  ['Office', 'Office'],
  ['Villa full-operate', 'Tuan rumah'],
  ['Villa semi-operate', 'Tuan rumah'],
  ['Villa full dan semi-operate', 'Tuan rumah'],
  ['Tuan rumah', 'Tuan rumah'],
  ['Internship', 'Internship'],
  [null, 'Lainnya'],
])
  assert.equal(directory.staffGroup(input), expected);
const rows = ['Office', 'Office', 'Tuan rumah', 'Internship'].map((group, i) => ({
  dataset: {staff: group},
  textContent: ['Ayu', 'Budi', 'Cici', 'Deni'][i],
}));
let bar, count;
const search = element();
search.value = '';
directory.mountStaffFilters(
  {
    querySelectorAll: () => rows,
    parentElement: {
      before(b, c) {
        bar = b;
        count = c;
      },
    },
  },
  search,
);
assert.equal(bar.children.map(b => b.textContent).join(','), 'Office,Tuan rumah,Internship');
assert.deepEqual(
  rows.map(r => r.hidden),
  [false, false, true, true],
);
bar.children[1].onclick();
assert.deepEqual(
  rows.map(r => r.hidden),
  [true, true, false, true],
);
bar.children[2].onclick();
assert.deepEqual(
  rows.map(r => r.hidden),
  [true, true, true, false],
);
search.value = 'missing';
search.input();
assert(rows.every(r => r.hidden));
assert.equal(count.textContent, '0 pegawai');
// Inject only the network boundary; the actual shared API and module imports run.
const openHrWork = async response => {
  context.fetch = async () => {
    const result = await response();
    return {ok: true, json: async () => result};
  };
  return modules['hr-work'].openHrWork();
};
const roster = ['Kantor', 'Villa full-operate', 'Internship'].map((category, i) => ({
  id: String(i),
  category,
  name: 'Person ' + i,
  active: 1,
  confirmed: 1,
}));
await openHrWork(async () => ({
  manager: true,
  villaSender: true,
  canEmployment: true,
  roster,
  people: [],
  assignments: [],
}));
assert(host.innerHTML.includes('Pegawai & audit platform'));
for (const group of ['Office', 'Tuan rumah'])
  assert(host.innerHTML.includes(`data-staff="${group}"`));
assert(host.innerHTML.includes('<option >Internship</option>'));
await openHrWork(async () => ({
  manager: true,
  villaSender: true,
  canEmployment: true,
  emailConfigured: false,
  roster,
  people: [],
  assignments: [],
}));
assert(host.innerHTML.includes('Email verifikasi belum diaktifkan oleh pengelola'));
assert(!/data-hr-section="[^"]+" open/.test(host.innerHTML));
assert(
  host.innerHTML.includes('data-ledger="staff"') && host.innerHTML.includes('data-ledger="villa"'),
);
let attempts = 0;
await openHrWork(async () => {
  if (attempts++ === 0) throw Object.assign(new Error('Failed to fetch'), {kind: 'network'});
  return {
    manager: true,
    villaSender: false,
    canEmployment: true,
    roster,
    people: [],
    assignments: [],
  };
});
assert.equal(attempts, 2);
assert(host.innerHTML.includes('Tugas audit platform'));
await openHrWork(async () => {
  throw Object.assign(new Error('Failed to fetch'), {kind: 'network'});
});
assert.equal(
  notice.children[0].textContent,
  'Koneksi ke UbuMaker belum stabil. Coba muat ulang daftar.',
);
assert.equal(notice.children[1].textContent, 'Muat ulang daftar');
assert(!host.innerHTML.includes('is not defined'));
assert(fs.readFileSync('components/maker/maker.js', 'utf8').includes('Kuis & Survei'));
console.log(
  'PASS shared employee categories, category switching, search, and audit roster rendering',
);
