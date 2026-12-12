const fs = require('fs'),
  vm = require('vm'),
  assert = require('assert');
const els = {};
function el(id) {
  return (els[id] ??= {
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
}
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
    querySelectorAll: () => [],
    documentElement: {},
    createElement: () => ({click() {}}),
  },
  localStorage: store(),
  sessionStorage: store(),
  location: {hash: '#/'},
  history: {replaceState() {}},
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
vm.runInContext(fs.readFileSync('dist/catalog.js', 'utf8'), ctx);
vm.runInContext(fs.readFileSync('dist/app.js', 'utf8'), ctx);
vm.runInContext(fs.readFileSync('dist/portal.js', 'utf8'), ctx);
const routes = [
  'search/hotel',
  'stay/city-hotel',
  'booking/city-hotel',
  'booking/city-hotel/pay',
  'booking/city-hotel/status',
  '',
  'about',
  'about/story',
  'about/brands',
  'about/standards',
  'brand/ubu-villa',
  'brand/buruj-villa',
  'search',
  'search/buruj',
  'stay/nara',
  'stay/donolayan',
  'stay/lemme',
  'stay/gito-gati',
  'offers',
  'offers/new',
  'offers/stay',
  'experience',
  'experience/extras',
  'experience/events',
  'experience/local',
  'blog',
  'blog/family',
  'blog/slow',
  'blog/pool',
  'partnership',
  'partnership/models',
  'partnership/portfolio',
  'partnership/faq',
  'partnership/apply',
  'help',
  'help/contact',
  'help/changes',
  'legal/privacy',
  'legal/cookies',
  'legal/terms',
  'sitemap',
  'review',
  'cms',
  'cms/properties',
  'cms/leads',
  'cms/scope',
  'booking/nara',
  'booking/nara/pay',
  'booking/nara/status',
];
for (const l of ['id', 'en', 'ar'])
  for (const r of routes) {
    ctx.location.hash = '#/' + r;
    vm.runInContext(`lang='${l}';render()`, ctx);
    assert(el('app').innerHTML.length > 3000, r);
    assert(!el('app').innerHTML.includes('undefined'), r);
    assert.equal(ctx.document.documentElement.dir, l === 'ar' ? 'rtl' : 'ltr');
    for (const match of el('app').innerHTML.matchAll(/(?:src|href)="(assets\/[^"?#]+)"/g))
      assert(fs.existsSync('dist/' + match[1]), match[1]);
  }
vm.runInContext(
  "filters.brand='all';filters.guests='8';filters.rooms='1';filters.theme='all';filters.price='all';filters.pool='all';filters.location='all'",
  ctx,
);
assert.equal(vm.runInContext('filtered().length', ctx), 2);
vm.runInContext(
  "filters.guests='2';filters.in='2026-10-10';filters.out='2026-10-12';promo='UBUFIRST'",
  ctx,
);
assert.equal(vm.runInContext('discount(properties[0])', ctx), 100000);
vm.runInContext("promo='UBUSTAY';filters.out='2026-10-11'", ctx);
assert.equal(vm.runInContext('discount(properties[0])', ctx), 0);
vm.runInContext("filters.out='2026-10-09'", ctx);
assert(vm.runInContext("booking('nara').includes('تحقق من البحث')", ctx));
vm.runInContext("hidden=['nara'];filters.out='2026-10-11'", ctx);
assert(!vm.runInContext("filtered().some(p=>p.id==='nara')", ctx));
console.log(
  `PASS: ${routes.length * 3} route/language renders, RTL, local assets, capacity filters, coupon rules, invalid dates, CMS visibility`,
);

vm.runInContext(
  "selectedRoom='deluxe';filters.rooms='2';filters.guests='4';filters.in='2026-10-10';filters.out='2026-10-12';breakfast=true",
  ctx,
);
assert.equal(vm.runInContext('hotelTotal()', ctx), 3200000);
vm.runInContext("lang='en';filters.guests='6'", ctx);
assert(vm.runInContext("booking('city-hotel').includes('Check dates and room capacity')", ctx));
vm.runInContext("selectedRoom='family'", ctx);
assert(vm.runInContext("booking('city-hotel').includes('Continue to demo payment')", ctx));
console.log('PASS hotel room quantity, nightly breakfast, capacity validation and checkout');
