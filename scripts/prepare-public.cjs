const fs = require('fs'),
  vm = require('vm');
const {catalogSource} = require('./catalog-source.cjs');
const catalog = JSON.parse(fs.readFileSync('lib/catalog.json', 'utf8'));
fs.writeFileSync('components/public/catalog.js', catalogSource(catalog));
// A fixed clock, a fixed time zone and a seeded generator keep the rendered
// pages byte-identical between runs and between machines.
process.env.TZ = 'Asia/Jakarta';
const FIXED_MS = Date.parse('2026-12-15T02:00:00.000Z');
const RealDate = Date;
class ScriptDate extends RealDate {
  constructor(...args) {
    super(...(args.length ? args : [FIXED_MS]));
  }
  static now() {
    return FIXED_MS;
  }
}
const base = 'https://ubu.team';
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
  Date: ScriptDate,
  console,
  URL,
  Blob,
  setTimeout,
};
vm.createContext(ctx);
vm.runInContext(
  'var __seed = 20261215; Math.random = function () { __seed = (__seed * 1664525 + 1013904223) % 4294967296; return __seed / 4294967296; };',
  ctx,
);
for (const name of ['catalog', 'app', 'portal', 'upgrade', 'compact'])
  vm.runInContext(fs.readFileSync(`components/public/${name}.js`, 'utf8'), ctx);
const posts = JSON.parse(fs.readFileSync('lib/blog-posts.json', 'utf8'));
// The public app owns the URL scheme, so the prerender asks it which pages
// exist instead of keeping a second list here.
const pagePaths = JSON.parse(JSON.stringify(vm.runInContext('Object.entries(PAGE_PATHS)', ctx)));
const routes = [['/', '']];
for (const [name, path] of pagePaths) if (path !== '/') routes.push([path, name]);
for (const p of catalog) routes.push([p.path, 'stay/' + p.id]);
for (const p of posts) routes.push(['/blog/' + p.id, 'blog/' + p.id]);
const pages = {};
for (const [url, route] of routes) {
  ctx.location.pathname = url;
  ctx.location.hash = '';
  vm.runInContext('render()', ctx);
  const title = vm.runInContext('pageTitle(' + JSON.stringify(route) + ')', ctx);
  const content = el('app')
    .innerHTML.replaceAll('src="assets/', 'src="/assets/')
    .replaceAll('href="assets/', 'href="/assets/');
  const desc = /^\/(ubuvilla|burujvilla)\//.test(url)
    ? 'Informasi ' +
      title.split(' | ')[0] +
      ', konfigurasi villa dan kontak reservasi resmi Ubu Hospitality.'
    : 'Jelajahi villa Ubu dan Buruj di Yogyakarta. Informasi villa, bantuan reservasi dan inspirasi perjalanan Jogja.';
  pages[url] =
    `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#087765"><meta name="description" content="${desc}"><meta name="robots" content="index,follow"><link rel="canonical" href="${base + url}"><meta property="og:title" content="${title}"><meta property="og:description" content="${desc}"><meta property="og:type" content="website"><meta property="og:url" content="${base + url}"><meta property="og:image" content="${base}/icons/icon-512.png"><title>${title}</title><link rel="manifest" href="/manifest.webmanifest"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Ubu Hospitality"><meta name="apple-mobile-web-app-status-bar-style" content="default"><link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png"><link rel="icon" href="/icons/icon-192.png">${['style', 'v2', 'portal', 'upgrade', 'compact'].map(n => `<link rel="stylesheet" href="/${n}.css">`).join('')}<script type="application/ld+json">${JSON.stringify({'@context': 'https://schema.org', '@type': 'Organization', name: 'Ubu Hospitality', url: base, logo: base + '/icons/icon-512.png', sameAs: ['https://www.instagram.com/ubuvilla/', 'https://www.instagram.com/burujvilla/'], contactPoint: {'@type': 'ContactPoint', telephone: '+6282320003297', contactType: 'reservations', availableLanguage: ['Indonesian', 'English']}})}</script></head><body><a class="skip" href="#main">Skip to content</a><div id="app">${content}</div><dialog class="dialog" id="modal"><div class="dialoginner"><button class="close" id="closeModal" aria-label="Close">×</button><div id="modalContent"></div></div></dialog>${['catalog', 'app', 'portal', 'upgrade', 'compact', 'pwa'].map(n => `<script src="/${n}.js" defer></script>`).join('')}</body></html>`;
}
fs.writeFileSync('lib/public-pages.json', JSON.stringify(pages));
fs.writeFileSync(
  'public/sitemap.xml',
  '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    routes.map(([p]) => `<url><loc>${base + p}</loc></url>`).join('') +
    '</urlset>',
);
fs.writeFileSync(
  'public/robots.txt',
  `User-agent: *\nAllow: /\nDisallow: /ubu-maker\nDisallow: /api/\nDisallow: /maker.html\nDisallow: /offline.html\nSitemap: ${base}/sitemap.xml\n`,
);
console.log('Rendered ' + routes.length + ' crawlable pages');
