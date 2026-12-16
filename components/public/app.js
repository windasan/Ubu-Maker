const $ = id => document.getElementById(id);
let lang = localStorage.getItem('ubu-language') || 'id';
if (!['id', 'en', 'ar'].includes(lang)) lang = 'id';
const T = (id, en, ar) => ({id, en, ar})[lang];
const esc = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c],
  );
const money = n =>
  new Intl.NumberFormat(lang === 'ar' ? 'ar-QA' : lang === 'en' ? 'en-US' : 'id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(n);
let filters = {
  location: 'all',
  brand: 'all',
  type: 'villa',
  theme: 'all',
  pool: 'all',
  price: 'all',
  guests: '2',
  rooms: '1',
  in: new Date().toISOString().slice(0, 10),
  out: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
};
try {
  Object.assign(filters, JSON.parse(sessionStorage.getItem('ubu-search') || '{}'));
} catch {}
let promo = '',
  payState = '';
let leads = [];
try {
  leads = JSON.parse(localStorage.getItem('ubu-demo-leads') || '[]');
} catch {}
let hidden = [];
try {
  hidden = JSON.parse(localStorage.getItem('ubu-hidden') || '[]');
} catch {}
const labels = {
  home: () => T('Beranda', 'Home', 'الرئيسية'),
  about: () => T('Tentang Ubu', 'About Ubu', 'عن أوبو'),
  stay: () => T('Menginap', 'Stay', 'الإقامة'),
  experience: () => T('Pengalaman', 'Experience', 'التجارب'),
  offer: () => T('Penawaran', 'Offers', 'العروض'),
  partnership: () => T('Kerja Sama', 'Partnership', 'الشراكات'),
  search: () => T('Cari villa', 'Find a villa', 'ابحث عن فيلا'),
  check: () => T('Cek Ketersediaan', 'Check availability', 'تحقق من التوفر'),
  detail: () => T('Lihat detail', 'View details', 'عرض التفاصيل'),
  all: () => T('Semua', 'All', 'الكل'),
  rooms: () => T('Kamar', 'Bedrooms', 'غرف النوم'),
  guests: () => T('Tamu', 'Guests', 'الضيوف'),
  pool: () => T('Kolam pribadi', 'Private pool', 'مسبح خاص'),
  demo: () => T('Simulasi', 'Demo', 'عرض تجريبي'),
  back: () => T('Kembali ke hasil', 'Back to results', 'العودة إلى النتائج'),
  brand: () => T('Brand', 'Brand', 'العلامة'),
  location: () => T('Lokasi', 'Location', 'الموقع'),
  booking: () => T('Pemesanan', 'Booking', 'الحجز'),
};
const L = k => labels[k]();
const villaPath = p =>
  p.path ||
  '/' + (p.brand === 'Buruj Villa' ? 'burujvilla' : 'ubuvilla') + '/' + p.id.replace(/^buruj-/, '');
// The URL path names the page. The hash stays reserved for flows that must
// survive a reload (booking), and legacy #/ links still resolve to their page.
const PAGE_PATHS = {
  '': '/',
  search: '/villas',
  'search/ubu': '/search/ubu',
  'search/buruj': '/search/buruj',
  about: '/about',
  'about/story': '/about/story',
  'about/brands': '/about/brands',
  'about/standards': '/about/standards',
  help: '/help',
  'help/contact': '/help/contact',
  experience: '/experience',
  'experience/extras': '/experience/extras',
  'experience/events': '/experience/events',
  'experience/local': '/experience/local',
  blog: '/blog',
  'blog/family': '/blog/family',
  'blog/slow': '/blog/slow',
  'blog/pool': '/blog/pool',
  offers: '/offers',
  'offers/new': '/offers/new',
  'offers/stay': '/offers/stay',
  partnership: '/partnership',
  'partnership/models': '/partnership/models',
  'partnership/portfolio': '/partnership/portfolio',
  'partnership/faq': '/partnership/faq',
  'partnership/apply': '/partnership/apply',
  'legal/privacy': '/legal/privacy',
  'legal/terms': '/legal/terms',
  'legal/cookies': '/legal/cookies',
  sitemap: '/sitemap',
  'brand/ubu-villa': '/brand/ubu-villa',
  'brand/buruj-villa': '/brand/buruj-villa',
};
const PATH_ROUTES = {};
for (const [name, path] of Object.entries(PAGE_PATHS)) PATH_ROUTES[path] = name;
const PAGE_TITLES = {
  '': 'Ubu Hospitality | Villa Ubu & Buruj di Yogyakarta',
  about: 'About Ubu | Ubu Hospitality',
  'about/story': 'Our Story | Ubu Hospitality',
  'about/brands': 'Our Brands | Ubu Hospitality',
  'about/standards': 'Hospitality Standards | Ubu Hospitality',
  help: 'Help | Ubu Hospitality',
  'help/contact': 'Contact | Ubu Hospitality',
  search: 'Pilihan Villa | Ubu Hospitality',
  'search/ubu': 'Ubu Villa | Ubu Hospitality',
  'search/buruj': 'Buruj Villa | Ubu Hospitality',
  experience: 'Experiences | Ubu Hospitality',
  'experience/extras': 'Stay Extras | Ubu Hospitality',
  'experience/events': 'Events & Gatherings | Ubu Hospitality',
  'experience/local': 'Local Experiences | Ubu Hospitality',
  blog: 'Ubu Journal | Ubu Hospitality',
  'blog/family': 'Choosing a Family Villa | Ubu Hospitality',
  'blog/slow': 'A Slower Stay in Yogyakarta | Ubu Hospitality',
  'blog/pool': 'Before Booking a Private Pool | Ubu Hospitality',
  offers: 'Offers | Ubu Hospitality',
  'offers/new': 'New Guest Offers | Ubu Hospitality',
  'offers/stay': 'Stay Offers | Ubu Hospitality',
  partnership: 'Partnership | Ubu Hospitality',
  'partnership/models': 'Partnership Models | Ubu Hospitality',
  'partnership/portfolio': 'Portfolio | Ubu Hospitality',
  'partnership/faq': 'Owner FAQ | Ubu Hospitality',
  'partnership/apply': 'Submit a Property | Ubu Hospitality',
  'legal/privacy': 'Privacy Policy | Ubu Hospitality',
  'legal/terms': 'Terms of Use | Ubu Hospitality',
  'legal/cookies': 'Cookie Policy | Ubu Hospitality',
  sitemap: 'Sitemap | Ubu Hospitality',
  'brand/ubu-villa': 'Ubu Villa | Ubu Hospitality',
  'brand/buruj-villa': 'Buruj Villa | Ubu Hospitality',
};
const link = (path, text, cls = '') => {
  const p = path.startsWith('stay/') ? properties.find(p => p.id === path.slice(5)) : null;
  const href = p ? villaPath(p) : PAGE_PATHS[path] !== undefined ? PAGE_PATHS[path] : '/#/' + path;
  return `<a class="${cls}" href="${href}">${text}</a>`;
};
const btn = (path, text) => link(path, text, 'btn');
const title = (eyebrow, heading, desc = '') =>
  `<div class="sectionhead wrap"><div class="breadcrumb">${link('', L('home'))} / ${eyebrow}</div><span class="eyebrow">${eyebrow}</span><h1>${heading}</h1>${desc ? `<p class="muted">${desc}</p>` : ''}</div>`;
const note = () =>
  T(
    'Harga dan ketersediaan dikonfirmasi oleh tim reservasi atau platform pilihan.',
    'Confirm prices and availability with reservations or your selected platform.',
    'أكد الأسعار والتوفر مع فريق الحجز أو المنصة المختارة.',
  );
const cap = p => `${p.rooms} ${L('rooms')} · ${p.guests} ${L('guests')}`;
const villaImageUrl = name =>
  name?.startsWith('https://ubuvilla.com/uploaded/') ? name : `/assets/${name}`;
const image = p => villaImageUrl(p.image);
const propName = p => p.name;
function story(p) {
  const texts = {
    nara: [
      'Unit satu kamar bernuansa Bohemian modern, dengan kolam pribadi dan bathtub untuk jeda yang lebih personal.',
      'A one-bedroom villa with modern Bohemian styling, a private pool and a bathtub for a more personal escape.',
      'فيلا بغرفة نوم واحدة بطابع بوهيمي عصري، مع مسبح خاص وحوض استحمام لإقامة هادئة.',
    ],
    donolayan: [
      'Empat kamar dengan sentuhan rumah Jawa, menghadap kolam dan suasana perkebunan di utara Jogja.',
      'Four bedrooms with Javanese character, overlooking a pool and the greenery of northern Yogyakarta.',
      'أربع غرف نوم بطابع جاوي، تطل على مسبح ومساحات خضراء في شمال يوجياكارتا.',
    ],
    lemme: [
      'Villa satu kamar bergaya rustic Mediterranean di Banguntapan, dengan kolam pribadi dan suasana pedesaan.',
      'A one-bedroom villa with rustic Mediterranean styling, a private pool and a countryside atmosphere in Banguntapan.',
      'فيلا بغرفة نوم واحدة بطابع متوسطي ريفي، مع مسبح خاص وأجواء ريفية في بانغونتابان.',
    ],
    'gito-gati': [
      'Villa empat kamar bertema Santorini, dengan kolam pribadi dan rooftop untuk menikmati waktu bersama.',
      'A four-bedroom villa inspired by Santorini, with a private pool and a rooftop for time together.',
      'فيلا بأربع غرف نوم مستوحاة من سانتوريني، مع مسبح خاص وسطح للاستمتاع بالأوقات معاً.',
    ],
  };
  return texts[p.id] ? T(...texts[p.id]) : esc(p.story);
}
function header() {
  const menu = [
    [
      'about',
      [
        [T('Ubu Hospitality', 'Ubu Hospitality', 'أوبو هوسبيتاليتي'), 'about'],
        [T('Kisah Kami', 'Our story', 'قصتنا'), 'about/story'],
        [T('Brand Kami', 'Our brands', 'علاماتنا'), 'about/brands'],
        [T('Standar Hospitality', 'Hospitality standards', 'معايير الضيافة'), 'about/standards'],
        [T('Kontak', 'Contact', 'اتصل بنا'), 'help/contact'],
      ],
    ],
    [
      'stay',
      [
        ['Ubu Villa', 'search/ubu'],
        ['Buruj Villa', 'search/buruj'],
      ],
    ],
    [
      'experience',
      [
        [T('Pengalaman Tambahan', 'Stay extras', 'إضافات الإقامة'), 'experience/extras'],
        [T('Acara & Pertemuan', 'Events & gatherings', 'الفعاليات واللقاءات'), 'experience/events'],
        [T('Pengalaman Lokal', 'Local experiences', 'تجارب محلية'), 'experience/local'],
        [T('Panduan Perjalanan', 'Travel guides', 'أدلة السفر'), 'blog'],
      ],
    ],
    [
      'offer',
      [
        [T('Pengguna Baru', 'New guests', 'الضيوف الجدد'), 'offers/new'],
        [T('Semua Promo', 'All offers', 'جميع العروض'), 'offers'],
      ],
    ],
    [
      'partnership',
      [
        [T('Pengelolaan Properti', 'Property management', 'إدارة العقارات'), 'partnership'],
        [T('Model Kerja Sama', 'Partnership models', 'نماذج الشراكة'), 'partnership/models'],
        [T('Portofolio', 'Portfolio', 'معرض العقارات'), 'partnership/portfolio'],
        [T('FAQ Pemilik', 'Owner FAQ', 'أسئلة المالكين'), 'partnership/faq'],
        [T('Ajukan Properti', 'Submit a property', 'قدّم عقارك'), 'partnership/apply'],
      ],
    ],
  ];
  return `<header><div class="wrap nav"><a class="identity" href="/"><img src="/assets/ubu-hospitality-logo.png" alt="Ubu Hospitality"><span>Ubu Hospitality<small>${T('YOGYAKARTA, INDONESIA', 'YOGYAKARTA, INDONESIA', 'يوجياكارتا، إندونيسيا')}</small></span></a><button class="menu" id="menuButton" aria-expanded="false" aria-label="${T('Buka menu', 'Open menu', 'فتح القائمة')}">☰</button><nav id="nav" class="navlinks" aria-label="${T('Menu utama', 'Main navigation', 'القائمة الرئيسية')}">${menu.map(([key, items]) => `<details><summary>${L(key)}</summary><div>${items.map(([text, path]) => link(path, text)).join('')}</div></details>`).join('')}</nav><select class="language" id="language" aria-label="${T('Bahasa', 'Language', 'اللغة')}"><option value="id" ${lang === 'id' ? 'selected' : ''}>ID</option><option value="en" ${lang === 'en' ? 'selected' : ''}>EN</option><option value="ar" ${lang === 'ar' ? 'selected' : ''}>العربية</option></select>${btn('search', L('check'))}</div></header>`;
}
function footer() {
  const cols = [
    [
      L('stay'),
      [
        ['Ubu Villa', 'search/ubu'],
        ['Buruj Villa', 'search/buruj'],
        [T('Destinasi', 'Destinations', 'الوجهات'), 'search'],
        [L('offer'), 'offers'],
      ],
    ],
    [
      T('Perusahaan', 'Company', 'الشركة'),
      [
        [L('about'), 'about'],
        [T('Brand Kami', 'Our brands', 'علاماتنا'), 'about/brands'],
        [T('Standar', 'Standards', 'المعايير'), 'about/standards'],
        ['Blog', 'blog'],
        [T('Kontak', 'Contact', 'اتصل بنا'), 'help/contact'],
      ],
    ],
    [
      L('partnership'),
      [
        [T('Pengelolaan', 'Management', 'الإدارة'), 'partnership'],
        [T('Model kerja sama', 'Partnership models', 'نماذج الشراكة'), 'partnership/models'],
        [T('Portofolio', 'Portfolio', 'العقارات'), 'partnership/portfolio'],
        [T('FAQ pemilik', 'Owner FAQ', 'أسئلة المالكين'), 'partnership/faq'],
        [T('Ajukan properti', 'Submit property', 'قدّم عقارك'), 'partnership/apply'],
      ],
    ],
    [
      T('Bantuan', 'Help', 'المساعدة'),
      [
        [T('Bantuan reservasi', 'Booking help', 'مساعدة الحجز'), 'help'],
        ['FAQ', 'help/faq'],
        [T('Pembatalan / perubahan', 'Cancellation / changes', 'الإلغاء والتعديل'), 'help/changes'],
        ['WhatsApp', 'help/contact'],
        ['stay@ubuvilla.com', 'help/contact'],
      ],
    ],
  ];
  return `<footer><div class="wrap"><div class="footgrid"><div><div class="identity"><img src="/assets/ubu-hospitality-logo.png" alt="Ubu Hospitality"><span>Ubu Hospitality</span></div><p class="note">${T('Tempat singgah. Ruang untuk merasa pulang.', 'A little closer to home.', 'مكان للإقامة… وشعور بالانتماء.')}<br>Yogyakarta, Indonesia.</p><a href="https://www.instagram.com/ubuvilla/" target="_blank" rel="noopener">@ubuvilla</a><a href="https://www.instagram.com/burujvilla/" target="_blank" rel="noopener">@burujvilla</a></div>${cols.map(([name, items]) => `<div><h4>${name}</h4>${items.map(([text, path]) => link(path, text)).join('')}</div>`).join('')}</div><div class="legalnav">${link('legal/privacy', T('Kebijakan Privasi', 'Privacy policy', 'سياسة الخصوصية'))}${link('legal/terms', T('Syarat & Ketentuan', 'Terms & conditions', 'الشروط والأحكام'))}${link('legal/cookies', T('Kebijakan Cookie', 'Cookie policy', 'سياسة ملفات الارتباط'))}${link('sitemap', 'Sitemap')}</div><div class="legal">PT UBU VILLA INDONESIA · © 2026 · Ubu Hospitality<br>${note()}</div></div></footer><div class="floatbar">${btn('search', L('check'))}${link('help/contact', 'WhatsApp', 'btn outline')}</div>`;
}
function searchForm() {
  return `<form class="searchbox" id="searchForm"><div class="tabs"><button class="tab ${filters.brand === 'all' ? 'active' : ''}" type="button" data-brand="all">${T('Semua Villa', 'All villas', 'جميع الفلل')}</button><button class="tab ${filters.brand === 'Ubu Villa' ? 'active' : ''}" type="button" data-brand="Ubu Villa">Ubu Villa</button><button class="tab ${filters.brand === 'Buruj Villa' ? 'active' : ''}" type="button" data-brand="Buruj Villa">Buruj Villa</button><span class="note">${T('Produk: Villa', 'Product: Villa', 'نوع الإقامة: فيلا')}</span></div><div class="searchgrid"><label>${L('location')}<select name="location"><option value="all">${T('Semua Yogyakarta', 'All Yogyakarta', 'كل يوجياكارتا')}</option><option ${filters.location === 'Sleman' ? 'selected' : ''}>Sleman</option><option ${filters.location === 'Bantul' ? 'selected' : ''}>Bantul</option></select></label><label>${T('Check-in', 'Check-in', 'الوصول')}<input type="date" name="in" required value="${esc(filters.in)}"></label><label>${T('Check-out', 'Check-out', 'المغادرة')}<input type="date" name="out" required value="${esc(filters.out)}"></label><label>${L('guests')}<select name="guests">${[1, 2, 4, 6, 8, 10, 12, 16, 18].map(n => `<option ${+filters.guests === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>${L('rooms')}<select name="rooms">${[1, 2, 3, 4].map(n => `<option ${+filters.rooms === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label><button class="btn">${L('search')}</button></div><p class="note" id="searchNote" aria-live="polite">${T('Konfirmasikan tanggal dan ketersediaan dengan tim reservasi.', 'Confirm dates and availability with our reservations team.', 'أكد التواريخ والتوفر مع فريق الحجز.')}</p></form>`;
}
function card(p) {
  return `<article class="card"><a href="${villaPath(p)}"><img src="${image(p)}" alt="${esc(p.name)}" loading="lazy"></a><div class="cardbody"><div class="cardtop"><span>${p.brand}</span><span>${p.location}</span></div><h3>${link('stay/' + p.id, p.name)}</h3><p>${cap(p)} · ${L('pool')}</p><div class="cardbottom"><span><strong>${money(p.price)}</strong><br><small class="note">${T('/ malam · harga simulasi', '/ night · simulated rate', '/ ليلة · سعر تجريبي')}</small></span>${link('stay/' + p.id, L('detail') + '')}</div></div></article>`;
}
function brandCards() {
  return `<div class="brandgrid"><article class="brand"><img class="brandlogo" src="/assets/ubu-logo-official.jpg" alt="Ubu Villa"><h3>Ubu Villa</h3><p>${T('Villa tematik untuk menikmati Jogja bersama orang tersayang.', 'Thematic villas for enjoying Yogyakarta with the people you love.', 'فلل ذات طابع مميز للاستمتاع بيوجياكارتا مع أحبائكم.')}</p>${link('brand/ubu-villa', T('Kenali brand', 'Discover the brand', 'تعرّف على العلامة'), 'btn outline')}</article><article class="brand"><span class="eyebrow">${T('Villa berkonsep syariah', 'Sharia-oriented villas', 'فلل بمفهوم متوافق مع الشريعة')}</span><h3>Buruj Villa</h3><p>${T('Tempat berkumpul dengan kenyamanan dan nilai yang Anda jaga.', 'A place to gather, with comfort and the values you cherish.', 'مكان يجمع الراحة والقيم التي تعتزّون بها.')}</p>${link('brand/buruj-villa', T('Kenali brand', 'Discover the brand', 'تعرّف على العلامة'), 'btn outline')}</article></div>`;
}
const articleData = () => [
  {
    id: 'family',
    image: 'donolayan.jpg',
    title: T('Memilih villa untuk keluarga', 'Choosing a family villa', 'كيف تختار فيلا للعائلة'),
    desc: T(
      'Mulai dari jumlah tamu, kamar dan ruang bersama.',
      'Start with guest numbers, bedrooms and shared spaces.',
      'ابدأ بعدد الضيوف وغرف النوم والمساحات المشتركة.',
    ),
  },
  {
    id: 'slow',
    image: 'lemme.jpg',
    title: T(
      'Menikmati Jogja lebih pelan',
      'A slower stay in Yogyakarta',
      'إقامة هادئة في يوجياكارتا',
    ),
    desc: T(
      'Beri ruang untuk istirahat dalam rencana perjalanan.',
      'Leave room to rest in your travel plans.',
      'اترك وقتاً للراحة ضمن برنامج رحلتك.',
    ),
  },
  {
    id: 'pool',
    image: 'nara.jpg',
    title: T(
      'Sebelum memesan private pool',
      'Before booking a private pool',
      'قبل حجز فيلا بمسبح خاص',
    ),
    desc: T(
      'Hal praktis yang perlu dikonfirmasi sebelum menginap.',
      'Practical details to confirm before your stay.',
      'تفاصيل عملية يجب تأكيدها قبل الإقامة.',
    ),
  },
];
function articles() {
  return `<div class="articlegrid">${articleData()
    .map(
      a =>
        `<article class="article"><a href="/blog/${a.id}"><img src="/assets/${a.image}" alt="${esc(a.title)}" loading="lazy"></a><span class="note">${T('Panduan menginap · Editorial konsep', 'Stay guide · Concept editorial', 'دليل الإقامة · محتوى مقترح')}</span><h3>${link('blog/' + a.id, a.title)}</h3><p>${a.desc}</p>${link('blog/' + a.id, T('Baca cerita', 'Read the story', 'اقرأ المزيد'))}</article>`,
    )
    .join('')}</div>`;
}
function home() {
  return `<div class="hero"><div class="wrap" style="width:100%"><div class="herotext"><span class="eyebrow">Yogyakarta · Indonesia</span><h1>${T('Tempat singgah.<br>Ruang untuk<br><i>merasa pulang.</i>', 'A place to stay.<br>A little closer<br><i>to home.</i>', 'مكان للإقامة.<br>ولحظات تشعرك<br><i>أنك في بيتك.</i>')}</h1><p>${T('Pilih tempat untuk melambat, berkumpul, dan membuat cerita baru bersama orang tersayang.', 'Find your place to slow down, come together and make new memories with the people you love.', 'اختر مكاناً للراحة واللقاء وصنع ذكريات جديدة مع أحبائك.')}</p>${link('search', T('Jelajahi villa', 'Explore our villas', 'استكشف الفلل'), 'btn light')}</div></div><span class="caption">Ubu Villa Donolayan · ubuvilla.com</span></div><div class="wrap">${searchForm()}</div><section><div class="wrap intro"><div><span class="eyebrow">Ubu Hospitality</span><h2>${T('Beragam tempat.<br>Satu rasa hangat.', 'Different places.<br>The same warm welcome.', 'أماكن متنوعة.<br>وترحيب دافئ واحد.')}</h2></div><div><p class="muted">${T('Ubu Hospitality menyatukan pilihan tempat menginap dan layanan pengelolaan hospitality. Temukan karakter Ubu Villa dan Buruj Villa.', 'Ubu Hospitality brings together places to stay and hospitality management. Discover the distinct character of Ubu Villa and Buruj Villa.', 'تجمع أوبو هوسبيتاليتي بين أماكن الإقامة وخدمات إدارة الضيافة. اكتشف الطابع المميز لأوبو فيلا وبروج فيلا.')}</p>${link('about', T('Tentang kami', 'About us', 'عن الشركة'))}</div></div></section><section class="subtle"><div class="wrap"><div class="row"><div><span class="eyebrow">${L('offer')}</span><h2>${T('Rencanakan jeda berikutnya.', 'Plan your next escape.', 'خطط لإجازتك القادمة.')}</h2></div>${link('offers', T('Lihat penawaran', 'Explore offers', 'استكشف العروض'))}</div>${coupon('new', true)}</div></section><section><div class="wrap"><span class="eyebrow">${T('Temukan suasana Anda', 'Find your kind of stay', 'اعثر على أجوائك المفضلة')}</span><h2>${T('Untuk setiap cerita.', 'For every kind of memory.', 'لكل ذكرى جميلة.')}</h2><div class="chips">${[
    ['all', L('all')],
    ['Keluarga', T('Bersama keluarga', 'Family time', 'وقت العائلة')],
    ['Honeymoon', T('Berdua', 'For two', 'لشخصين')],
    ['Private pool', L('pool')],
  ]
    .map(([v, n]) => `<button class="chip" data-theme="${v}">${n}</button>`)
    .join('')}</div><div class="grid">${properties
    .filter(p => !hidden.includes(p.id))
    .slice(0, 3)
    .map(card)
    .join(
      '',
    )}</div><p class="note">${note()}</p></div></section><section class="subtle"><div class="wrap"><span class="eyebrow">${T('Keluarga brand kami', 'Our brand family', 'عائلة علاماتنا')}</span><h2>${T('Pilih yang terasa dekat.', 'Find what feels like you.', 'اختر ما يناسبك.')}</h2>${brandCards()}</div></section><section><div class="wrap"><div class="row"><h2>${T('Cerita dari Jogja.', 'Stories from Yogyakarta.', 'حكايات من يوجياكارتا.')}</h2>${link('blog', T('Semua cerita', 'All stories', 'كل الحكايات'))}</div>${articles()}</div></section><section class="partner"><div class="wrap intro"><div><span class="eyebrow">${L('partnership')}</span><h2>${T('Properti Anda.<br>Potensi yang lebih besar.', 'Your property.<br>More possibilities.', 'عقارك.<br>وآفاق أوسع.')}</h2></div><div><p>${T('Diskusikan pengelolaan, pemasaran dan pengalaman tamu bersama tim Ubu.', 'Discuss property management, marketing and guest experience with the Ubu team.', 'ناقش إدارة العقار وتسويقه وتجربة الضيوف مع فريق أوبو.')}</p>${link('partnership/apply', T('Ajukan Properti', 'Submit your property', 'قدّم عقارك'), 'btn light')}</div></div></section>`;
}
function filtered() {
  return properties.filter(
    p =>
      !hidden.includes(p.id) &&
      (filters.brand === 'all' || p.brand === filters.brand) &&
      (filters.location === 'all' || p.location === filters.location) &&
      p.guests >= +filters.guests &&
      p.rooms >= +filters.rooms &&
      (filters.theme === 'all' ||
        p.theme === filters.theme ||
        (filters.theme === 'Private pool' && p.pool)) &&
      (filters.price === 'all' || p.price <= +filters.price) &&
      (filters.pool === 'all' || p.pool),
  );
}
function results() {
  return (
    title(
      L('stay'),
      T('Temukan tempat Anda.', 'Find your place.', 'اعثر على مكانك.'),
      T(
        'Persempit pilihan berdasarkan kebutuhan perjalanan Anda.',
        'Narrow your choices around the way you travel.',
        'اختر ما يناسب احتياجات رحلتك.',
      ),
    ) +
    `<div class="wrap"><div style="margin-top:75px">${searchForm()}</div><div class="filtergrid"><label>${L('brand')}<select id="brandFilter">${['all', 'Ubu Villa', 'Buruj Villa'].map(v => `<option value="${v}" ${filters.brand === v ? 'selected' : ''}>${v === 'all' ? L('all') : v}</option>`).join('')}</select></label><label>${T('Tema', 'Theme', 'الطابع')}<select id="themeFilter">${[
      ['all', L('all')],
      ['Keluarga', T('Keluarga', 'Family', 'العائلة')],
      ['Honeymoon', T('Berdua', 'For two', 'لشخصين')],
      ['Private pool', L('pool')],
    ]
      .map(
        ([v, n]) => `<option value="${v}" ${filters.theme === v ? 'selected' : ''}>${n}</option>`,
      )
      .join(
        '',
      )}</select></label><label>${T('Harga simulasi / malam', 'Simulated price / night', 'السعر التجريبي / ليلة')}<select id="priceFilter">${[
      ['all', L('all')],
      ['1000000', money(1000000)],
      ['1500000', money(1500000)],
      ['2500000', money(2500000)],
    ]
      .map(
        ([v, n]) => `<option value="${v}" ${filters.price === v ? 'selected' : ''}>${n}</option>`,
      )
      .join(
        '',
      )}</select></label><label>${T('Fasilitas', 'Facilities', 'المرافق')}<select id="poolFilter"><option value="all">${L('all')}</option><option value="pool" ${filters.pool === 'pool' ? 'selected' : ''}>${L('pool')}</option></select></label></div><div class="row"><p id="resultCount" aria-live="polite">${filtered().length} ${T('villa sesuai filter', 'villas match your filters', 'فلل تطابق اختياراتك')}</p><button class="chip" id="resetFilters">${T('Reset filter', 'Reset filters', 'إعادة ضبط المرشحات')}</button></div><div class="grid" id="cards">${filtered().length ? filtered().map(card).join('') : `<div class="empty"><h3>${T('Belum ada hasil.', 'No results yet.', 'لا توجد نتائج حالياً.')}</h3><p>${filters.brand === 'Buruj Villa' ? T('Brand Buruj tersedia; katalog dan foto menunggu verifikasi.', 'The Buruj brand is included; its catalog and photos await verification.', 'علامة بروج موجودة؛ الكتالوج والصور بانتظار التحقق.') : T('Coba ubah lokasi, tamu, kamar atau filter.', 'Try changing location, guests, bedrooms or filters.', 'جرّب تغيير الموقع أو عدد الضيوف أو الغرف أو المرشحات.')}</p>${link('brand/buruj-villa', T('Tentang Buruj Villa', 'About Buruj Villa', 'عن بروج فيلا'))}</div>`}</div><p class="note">${note()} ${T('Tanggal tidak menyaring inventori langsung.', 'Dates do not check live inventory.', 'التواريخ لا تتحقق من المخزون المباشر.')}</p></div><section></section>`
  );
}
function detail(id) {
  const p = properties.find(p => p.id === id);
  if (!p) return missing();
  const hasExtra = ['nara', 'lemme', 'donolayan'].includes(id);
  return (
    title(L('stay'), p.name, `${p.location}, Yogyakarta · ${cap(p)}`) +
    `<div class="wrap">${link('search', L('back'), 'back')}<div class="gallery ${hasExtra ? '' : 'single'}"><button data-photo="${image(p)}" aria-label="${T('Perbesar foto', 'Enlarge photo', 'تكبير الصورة')}"><img src="${image(p)}" alt="${p.name}"></button>${hasExtra ? `<button data-photo="assets/${id}-2.jpg" aria-label="${T('Lihat foto kedua', 'View second photo', 'عرض الصورة الثانية')}"><img src="/assets/${id}-2.jpg" alt="${p.name} · 2"></button>` : ''}</div><p class="gallerycredit">${T('Foto dan spesifikasi:', 'Photos and specifications:', 'الصور والمواصفات:')} <a href="${p.source}" target="_blank" rel="noopener">ubuvilla.com</a></p><div class="contentcols"><div><div class="block"><span class="eyebrow">${p.brand}</span><h2>${T('Ruang untuk menikmati waktu.', 'Make room for good moments.', 'مساحة للحظات جميلة.')}</h2><p>${story(p)}</p><span class="tag">${L('pool')}</span><span class="tag">${p.rooms} ${L('rooms')}</span><span class="tag">${p.guests} ${L('guests')}</span></div><div class="block"><h3>${T('Tipe unit & fasilitas', 'Unit type & facilities', 'نوع الوحدة والمرافق')}</h3><p>${T('Villa dengan kolam pribadi. Kapasitas sesuai katalog; extra bed dan ketentuan anak perlu dikonfirmasi.', 'Villa with private pool. Capacity follows the catalog; confirm extra beds and child policies.', 'فيلا بمسبح خاص. السعة وفق الكتالوج؛ يجب تأكيد الأسرّة الإضافية وسياسة الأطفال.')}</p><p>${id === 'nara' ? T('1 kamar mandi · Bathtub', '1 bathroom · Bathtub', 'حمام واحد · حوض استحمام') : id === 'lemme' ? T('1 kamar mandi · Area makan luar ruang', '1 bathroom · Outdoor dining', 'حمام واحد · منطقة طعام خارجية') : T('5 kamar mandi · Dapur · Wi-Fi', '5 bathrooms · Kitchen · Wi-Fi', '5 حمامات · مطبخ · واي فاي')}</p></div><div class="block"><h3>${T('Lokasi & sekitar', 'Location & surroundings', 'الموقع والمناطق المحيطة')}</h3><p>${p.location}, Yogyakarta.</p><a class="btn outline" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name + ' Yogyakarta')}">${T('Cari di Google Maps', 'Find on Google Maps', 'ابحث في خرائط جوجل')}</a><p class="note">${T('Tautan pencarian nama properti; pin final perlu dikonfirmasi.', 'Property-name search link; confirm the final map pin.', 'رابط بحث باسم العقار؛ يجب تأكيد الموقع الدقيق.')}</p></div><div class="block"><h3>${T('Aturan & kebijakan', 'House rules & policies', 'القواعد والسياسات')}</h3>${faq(T('Check-in, pembatalan & perubahan', 'Check-in, cancellation & changes', 'الوصول والإلغاء والتعديل'), T('Ketentuan final mengikuti properti dan tarif pada booking engine. Demo belum menetapkan waktu check-in, biaya pembatalan atau kebijakan refund.', 'Final rules depend on the property and rate in the booking engine. This demo does not set check-in times, cancellation fees or refund policies.', 'تعتمد القواعد النهائية على العقار والسعر في محرك الحجز. لا يحدد النموذج أوقات الوصول أو رسوم الإلغاء أو سياسات الاسترداد.'))}</div><div class="block"><h3>${T('Ulasan tamu', 'Guest reviews', 'آراء الضيوف')}</h3><div class="reviewbox"><p>${T('Area ulasan pilihan dari Google', 'Selected Google reviews', 'آراء مختارة من جوجل')}</p><p class="note">${T('Integrasi belum tersambung. Tidak ada rating atau ulasan rekaan. Produksi: tampilkan sumber, tanggal, dan label ulasan pilihan untuk filter bintang 5.', 'Integration is not connected. No invented ratings or reviews. In production, show the source, date and a selected-reviews label for the five-star filter.', 'لم يتم الربط بعد. لا توجد تقييمات أو آراء مختلقة. في النسخة النهائية يُعرض المصدر والتاريخ وتوضيح أن الآراء المختارة حاصلة على خمس نجوم.')}</p></div></div></div><aside class="bookingpanel"><span class="eyebrow">${T('Rencana menginap', 'Your stay', 'إقامتك')}</span><h3>${money(p.price)}</h3><p class="note">${T('/ malam · simulasi', '/ night · simulated', '/ ليلة · تجريبي')}</p><p><bdi>${esc(filters.in)} → ${esc(filters.out)}</bdi><br>${filters.guests} ${L('guests')} · ${filters.rooms} ${L('rooms')}</p>${link('search', T('Ubah pencarian', 'Change search', 'تعديل البحث'), 'back')}${btn('booking/' + p.id, T('Coba booking', 'Try booking', 'جرّب الحجز'))}<p class="note">${note()}</p>${link('offers', T('Lihat kupon', 'View coupons', 'عرض القسائم'))}</aside></div><section><h2>${T('Pilihan lainnya', 'More places to stay', 'أماكن إقامة أخرى')}</h2><div class="grid">${properties
      .filter(x => x.id !== p.id && !hidden.includes(x.id))
      .slice(0, 3)
      .map(card)
      .join('')}</div></section></div>`
  );
}
function faq(q, a) {
  return `<details class="faq"><summary>${q}</summary><p>${a}</p></details>`;
}
function brandPage(which) {
  const buruj = which === 'buruj-villa';
  return (
    title(
      T('Profil brand', 'Brand profile', 'ملف العلامة'),
      buruj ? 'Buruj Villa' : 'Ubu Villa',
      buruj
        ? T(
            'Kenyamanan menginap dengan konsep syariah.',
            'Comfortable stays with a sharia-oriented concept.',
            'إقامة مريحة بمفهوم متوافق مع الشريعة.',
          )
        : T(
            'Villa tematik, cerita yang personal.',
            'Thematic villas, personal memories.',
            'فلل مميزة وذكريات شخصية.',
          ),
    ) +
    `<section style="padding-top:0"><div class="wrap intro"><div>${buruj ? `<div class="brand"><h2>Buruj Villa</h2><p>${T('Brand villa syariah di bawah Ubu Hospitality.', 'A sharia-oriented villa brand under Ubu Hospitality.', 'علامة فلل بمفهوم متوافق مع الشريعة ضمن أوبو هوسبيتاليتي.')}</p><a href="https://www.instagram.com/burujvilla/" target="_blank" rel="noopener">@burujvilla</a></div>` : `<img class="smallhero" src="/assets/nara.jpg" alt="Ubu Villa Nara">`}</div><div>${!buruj ? '<img class="brandlogo" src="/assets/ubu-logo-official.jpg" alt="Ubu Villa">' : ''}<h3>${T('Karakter & pengalaman', 'Character & experience', 'الطابع والتجربة')}</h3><p>${buruj ? T('Pilihan untuk tamu yang mencari konsep syariah. Kebijakan spesifik setiap properti harus terlihat jelas sebelum booking.', 'For guests seeking a sharia-oriented stay. Each property’s specific policies should be clear before booking.', 'للضيوف الباحثين عن إقامة بمفهوم متوافق مع الشريعة. يجب توضيح سياسات كل عقار قبل الحجز.') : T('Pilihan villa dengan tema berbeda, mulai dari Bohemian hingga sentuhan Jawa. Pilih sesuai suasana dan kebutuhan perjalanan.', 'A range of villa themes, from Bohemian styling to Javanese character. Choose what suits your mood and travel needs.', 'مجموعة من الفلل بطابع بوهيمي أو جاوي وغيرها. اختر ما يناسب أجواء رحلتك واحتياجاتك.')}</p>${link('about/standards', T('Standar hospitality', 'Hospitality standards', 'معايير الضيافة'))}</div></div></section><section class="subtle"><div class="wrap"><h2>${T('Tempat menginap dari brand ini', 'Stays by this brand', 'إقامات هذه العلامة')}</h2>${
      buruj
        ? `<div class="empty">${T('Katalog Buruj akan ditambahkan setelah foto dan spesifikasi resmi terverifikasi.', 'The Buruj catalog will be added after official photos and specifications are verified.', 'سيُضاف كتالوج بروج بعد التحقق من الصور والمواصفات الرسمية.')}</div>`
        : `<div class="grid">${properties
            .filter(p => !hidden.includes(p.id))
            .slice(0, 3)
            .map(card)
            .join('')}</div>`
    }</div></section>`
  );
}
function about(sub) {
  if (sub === 'brands')
    return (
      title(L('about'), T('Keluarga brand Ubu.', 'The Ubu brand family.', 'عائلة علامات أوبو.')) +
      `<section style="padding-top:0"><div class="wrap">${brandCards()}</div></section>`
    );
  const standards = sub === 'standards';
  return (
    title(
      L('about'),
      standards
        ? T('Hospitality yang terasa.', 'Hospitality you can feel.', 'ضيافة تشعر بها.')
        : sub === 'story'
          ? T('Berawal dari rasa pulang.', 'A story of feeling at home.', 'حكاية الشعور بالانتماء.')
          : T('Mengenal Ubu Hospitality.', 'Meet Ubu Hospitality.', 'تعرّف على أوبو هوسبيتاليتي.'),
    ) +
    `<section style="padding-top:0"><div class="wrap intro"><img class="smallhero" src="/assets/donolayan.jpg" alt="Ubu Villa Donolayan"><div><p>${T('Ubu Villa Indonesia bergerak dalam pengelolaan aset hospitality. Ubu Hospitality dirancang sebagai payung Ubu Villa dan Buruj Villa, dengan ruang berkembang untuk lini usaha berikutnya.', 'Ubu Villa Indonesia manages hospitality assets. Ubu Hospitality is designed as the umbrella for Ubu Villa and Buruj Villa, with room for future business lines.', 'تعمل Ubu Villa Indonesia في إدارة أصول الضيافة. وتُصمّم أوبو هوسبيتاليتي كمظلة لأوبو فيلا وبروج فيلا مع إمكانية إضافة أعمال جديدة.')}</p><p>${T('Fokusnya adalah pengalaman tamu, perawatan properti, pemasaran, serta hubungan yang transparan dengan pemilik.', 'The focus is guest experience, property care, marketing and transparent relationships with owners.', 'ينصب التركيز على تجربة الضيوف والعناية بالعقارات والتسويق والعلاقات الشفافة مع المالكين.')}</p></div></div></section><section class="subtle"><div class="wrap"><h2>${T('Prinsip yang ingin dijaga', 'Principles to uphold', 'مبادئ نسعى للحفاظ عليها')}</h2><div class="flowgrid">${[
      [
        T('Informasi jelas', 'Clear information', 'معلومات واضحة'),
        T(
          'Foto, kapasitas, fasilitas dan kebijakan mudah ditemukan sebelum memesan.',
          'Photos, capacity, facilities and policies are easy to find before booking.',
          'سهولة العثور على الصور والسعة والمرافق والسياسات قبل الحجز.',
        ),
      ],
      [
        T('Properti terawat', 'Property care', 'العناية بالعقار'),
        T(
          'Kebersihan dan perawatan menjadi bagian dari operasi hospitality.',
          'Cleanliness and maintenance are part of hospitality operations.',
          'النظافة والصيانة جزء من عمليات الضيافة.',
        ),
      ],
      [
        T('Pendampingan tamu', 'Guest support', 'دعم الضيوف'),
        T(
          'Jalur bantuan mudah diakses saat merencanakan dan menjalani perjalanan.',
          'Support is easy to reach when planning and enjoying a stay.',
          'سهولة الوصول إلى الدعم عند التخطيط للإقامة وأثناءها.',
        ),
      ],
    ]
      .map(([h, p]) => `<div class="flowcard"><h3>${h}</h3><p>${p}</p></div>`)
      .join(
        '',
      )}</div><p class="note">${T('Narasi konsep untuk review tim Ubu; rincian standar operasional ditetapkan saat implementasi.', 'Concept copy for Ubu review; operating standards are finalized during implementation.', 'صياغة مقترحة لمراجعة فريق أوبو؛ تُعتمد معايير التشغيل خلال التنفيذ.')}</p></div></section>`
  );
}
function coupon(kind, compact = false) {
  const isNew = kind === 'new';
  return `<div class="coupon"><span class="badge">${L('demo')} · ${isNew ? T('Pengguna baru', 'New guests', 'ضيوف جدد') : T('Promo menginap', 'Stay offer', 'عرض إقامة')}</span><h3>${isNew ? T('Sambutan untuk cerita pertama.', 'A welcome for your first stay.', 'ترحيب بإقامتك الأولى.') : T('Lebih lama, lebih santai.', 'Stay longer, slow down.', 'إقامة أطول وراحة أكثر.')}</h3><p>${isNew ? T('Contoh diskon 10%, maksimal Rp 100.000.', 'Example: 10% off, capped at IDR 100,000.', 'مثال: خصم ١٠٪ بحد أقصى ١٠٠٬٠٠٠ روبية.') : T('Contoh potongan Rp 150.000 untuk minimal 2 malam.', 'Example: IDR 150,000 off stays of at least 2 nights.', 'مثال: خصم ١٥٠٬٠٠٠ روبية لإقامة ليلتين على الأقل.')}</p><div class="code" dir="ltr">${isNew ? 'UBUFIRST' : 'UBUSTAY'}</div>${compact ? '' : `<p>${T('Periode booking & menginap: 1–31 Oktober 2026. Berlaku untuk contoh properti Ubu Villa. Satu kode per booking; tidak digabungkan.', 'Booking & stay period: 1–31 October 2026. Applies to the sample Ubu Villa properties. One code per booking; cannot be combined.', 'فترة الحجز والإقامة: ١–٣١ أكتوبر ٢٠٢٦. يسري على عقارات أوبو فيلا المعروضة. رمز واحد لكل حجز ولا يُجمع مع عروض أخرى.')}</p><p class="note">${T('Ini syarat simulasi untuk menguji alur, bukan promo yang ditawarkan kepada tamu.', 'These are simulated terms for testing, not a guest-facing offer.', 'هذه شروط تجريبية لاختبار المسار، وليست عرضاً فعلياً للضيوف.')}</p>`}<button class="btn outline" data-copy="${isNew ? 'UBUFIRST' : 'UBUSTAY'}">${T('Salin kode demo', 'Copy demo code', 'انسخ الرمز التجريبي')}</button> ${link('offers/' + (isNew ? 'new' : 'stay'), T('Syarat lengkap', 'Full terms', 'الشروط الكاملة'))}<span class="note copyStatus" aria-live="polite"></span></div>`;
}
function offers(sub) {
  return (
    title(
      L('offer'),
      T('Sedikit lebih istimewa.', 'A little more special.', 'لمسة إضافية مميزة.'),
      note(),
    ) +
    `<section style="padding-top:0"><div class="wrap"><div class="chips">${link('offers', L('all'), 'chip ' + (!sub ? 'active' : ''))}${link('offers/new', T('Pengguna baru', 'New guests', 'ضيوف جدد'), 'chip ' + (sub === 'new' ? 'active' : ''))}${link('offers/stay', T('Promo menginap', 'Stay offers', 'عروض الإقامة'), 'chip ' + (sub === 'stay' ? 'active' : ''))}</div><div class="brandgrid">${sub === 'new' ? coupon('new') : sub === 'stay' ? coupon('stay') : coupon('new') + coupon('stay')}</div></div></section>`
  );
}
function experience(sub) {
  const items = [
    [
      'extras',
      T('Pengalaman tambahan', 'Stay extras', 'إضافات الإقامة'),
      T(
        'Diskusikan kebutuhan seperti BBQ atau pengalaman makan di villa. Ketersediaan, harga dan paket perlu dikonfirmasi per properti.',
        'Discuss extras such as a barbecue or dining at the villa. Availability, rates and packages must be confirmed per property.',
        'ناقش الإضافات مثل الشواء أو تناول الطعام في الفيلا. يجب تأكيد التوفر والأسعار والباقات لكل عقار.',
      ),
      'nara.jpg',
    ],
    [
      'events',
      T('Acara & pertemuan', 'Events & gatherings', 'الفعاليات واللقاءات'),
      T(
        'Ceritakan jumlah peserta, tanggal dan jenis acara. Tim perlu menilai kapasitas, aturan kebisingan dan kesesuaian properti sebelum menawarkan paket.',
        'Share your group size, dates and event type. Capacity, noise rules and property suitability must be checked before offering a package.',
        'أخبرنا بعدد المشاركين والتواريخ ونوع الفعالية. يجب التحقق من السعة وقواعد الضوضاء وملاءمة العقار قبل تقديم باقة.',
      ),
      'donolayan.jpg',
    ],
    [
      'local',
      T('Pengalaman lokal', 'Local experiences', 'تجارب محلية'),
      T(
        'Rencanakan waktu untuk kuliner dan suasana Jogja. Pilihan aktivitas terkurasi dan penyedia layanan akan ditambahkan setelah diverifikasi.',
        'Make time for Yogyakarta’s food and atmosphere. Curated activities and providers will be added after verification.',
        'خصص وقتاً لمأكولات يوجياكارتا وأجوائها. ستُضاف الأنشطة ومقدمو الخدمات بعد التحقق.',
      ),
      'lemme.jpg',
    ],
  ];
  const active = items.find(x => x[0] === sub);
  return (
    title(
      L('experience'),
      active
        ? active[1]
        : T('Lebih dari tempat menginap.', 'More than a place to stay.', 'أكثر من مجرد إقامة.'),
    ) +
    `<section style="padding-top:0"><div class="wrap"><div class="articlegrid">${(active ? [active] : items).map(([id, h, p, img]) => `<article class="article"><img src="/assets/${img}" alt="${h}"><h3>${h}</h3><p>${p}</p>${link('help/contact', T('Tanyakan ke tim Ubu', 'Ask the Ubu team', 'اسأل فريق أوبو'), 'btn outline')}</article>`).join('')}</div><p class="note">${T('Bagian ini memperlihatkan struktur penawaran; belum ada paket atau harga yang dijual.', 'This section demonstrates the offer structure; no packages or rates are on sale.', 'يعرض هذا القسم هيكل الخدمات؛ لا توجد باقات أو أسعار للبيع حالياً.')}</p>${link('blog', T('Baca panduan perjalanan', 'Read travel guides', 'اقرأ أدلة السفر'))}</div></section>`
  );
}
function blog(sub) {
  const a = articleData().find(x => x.id === sub);
  if (!a)
    return (
      title(
        'Blog',
        T(
          'Cerita, inspirasi, dan Jogja.',
          'Stories, inspiration and Yogyakarta.',
          'حكايات وإلهام ويوجياكارتا.',
        ),
      ) + `<section style="padding-top:0"><div class="wrap">${articles()}</div></section>`
    );
  const body = {
    family: [
      [
        'Tentukan kebutuhan sebelum memilih',
        'Know your needs before choosing',
        'حدد احتياجاتك قبل الاختيار',
      ],
      [
        'Hitung jumlah tamu yang menginap, termasuk anak. Cocokkan dengan kapasitas, jumlah kamar dan pengaturan tempat tidur. Jangan menganggap semua ruang bersama bisa menjadi kamar tambahan.',
        'Count every overnight guest, including children. Check capacity, bedrooms and sleeping arrangements. Do not assume shared spaces can be used as extra bedrooms.',
        'احسب جميع الضيوف بمن فيهم الأطفال. تحقق من السعة وعدد الغرف وترتيبات النوم. لا تفترض أن المساحات المشتركة تصلح غرفاً إضافية.',
      ],
      [
        'Lihat foto ruang bersama dan akses antararea. Tanyakan fasilitas yang paling penting bagi keluarga, lalu baca ketentuan pembatalan sebelum membayar.',
        'Look at shared-space photos and access between areas. Ask about the facilities that matter to your family, then read cancellation terms before paying.',
        'راجع صور المساحات المشتركة وسهولة التنقل بينها. اسأل عن المرافق المهمة لعائلتك واقرأ شروط الإلغاء قبل الدفع.',
      ],
    ],
    slow: [
      ['Sisakan waktu tanpa agenda', 'Leave some time unplanned', 'اترك وقتاً بلا برنامج'],
      [
        'Pilih satu atau dua kegiatan utama setiap hari. Sisakan waktu untuk sarapan, menikmati villa dan menyesuaikan ritme perjalanan dengan seluruh anggota keluarga.',
        'Choose one or two main activities each day. Leave time for breakfast, enjoying the villa and adapting the pace to everyone in your group.',
        'اختر نشاطاً أو نشاطين رئيسيين يومياً. خصص وقتاً للفطور والاستمتاع بالفيلا وتعديل إيقاع الرحلة بما يناسب الجميع.',
      ],
      [
        'Kelompokkan tujuan yang berdekatan dan konfirmasi waktu tempuh pada hari perjalanan. Rencana yang ringan memberi ruang untuk pengalaman yang tidak terburu-buru.',
        'Group nearby destinations and check travel times on the day. A lighter plan makes room for an unhurried experience.',
        'اجمع الوجهات المتقاربة وتحقق من مدة الطريق يوم الرحلة. يتيح البرنامج الخفيف تجربة أكثر هدوءاً.',
      ],
    ],
    pool: [
      ['Konfirmasi hal-hal praktis', 'Confirm the practical details', 'أكد التفاصيل العملية'],
      [
        'Tanyakan kedalaman kolam, akses dari kamar, dan aturan penggunaan. Jika membawa anak, pertimbangkan kebutuhan pengawasan dan pembatas akses kolam.',
        'Ask about pool depth, access from bedrooms and usage rules. With children, consider supervision needs and barriers around the pool.',
        'اسأل عن عمق المسبح والوصول إليه من الغرف وقواعد الاستخدام. عند اصطحاب الأطفال، راعِ الإشراف والحواجز حول المسبح.',
      ],
      [
        'Pastikan foto menggambarkan unit yang akan dipesan. Cocokkan kapasitas dengan jumlah tamu dan tanyakan fasilitas yang termasuk dalam tarif.',
        'Make sure photos show the unit you are booking. Match capacity to your group size and ask which facilities are included in the rate.',
        'تأكد أن الصور تخص الوحدة المراد حجزها. طابق السعة مع عدد الضيوف واسأل عن المرافق المشمولة في السعر.',
      ],
    ],
  };
  const b = body[sub];
  return (
    title('Blog', a.title) +
    `<section style="padding-top:0"><article class="wrap reading"><img class="smallhero" src="/assets/${a.image}" alt="${a.title}"><p class="note">${T('Editorial konsep · 6 Oktober 2026 · Untuk review tim Ubu', 'Concept editorial · 6 October 2026 · For Ubu review', 'محتوى مقترح · ٦ أكتوبر ٢٠٢٦ · لمراجعة فريق أوبو')}</p><h2>${T(...b[0])}</h2><p>${T(...b[1])}</p><p>${T(...b[2])}</p>${btn('search', L('search'))}</article></section>`
  );
}
function partnership(sub) {
  const apply = sub === 'apply';
  const headline = apply
    ? T('Mari kenali properti Anda.', 'Tell us about your property.', 'عرّفنا بعقارك.')
    : sub === 'models'
      ? T('Temukan model yang sesuai.', 'Find the right partnership.', 'اعثر على الشراكة المناسبة.')
      : sub === 'portfolio'
        ? T('Tempat yang kami tampilkan.', 'Properties in our collection.', 'عقارات ضمن مجموعتنا.')
        : sub === 'faq'
          ? T('Pertanyaan pemilik.', 'Questions from owners.', 'أسئلة المالكين.')
          : T('Tumbuh bersama Ubu.', 'Grow with Ubu.', 'انمُ مع أوبو.');
  const nav = `<div class="chips">${[
    ['', T('Layanan', 'Services', 'الخدمات')],
    ['models', T('Model kerja sama', 'Models', 'النماذج')],
    ['portfolio', T('Portofolio', 'Portfolio', 'العقارات')],
    ['faq', 'FAQ'],
    ['apply', T('Ajukan properti', 'Submit property', 'قدّم عقارك')],
  ]
    .map(([v, n]) =>
      link('partnership' + (v ? '/' + v : ''), n, 'chip ' + ((sub || '') === v ? 'active' : '')),
    )
    .join('')}</div>`;
  let content = '';
  if (apply) {
    content = `<div class="contentcols"><div><h3>${T('Mulai percakapan.', 'Start a conversation.', 'ابدأ الحوار.')}</h3><p>${T('Bagikan informasi dasar agar tim dapat menilai kebutuhan dan langkah berikutnya.', 'Share the basics so the team can assess your needs and the next steps.', 'شارك المعلومات الأساسية ليتمكن الفريق من تقييم الاحتياجات والخطوات التالية.')}</p><div class="notice">${T('Demo: isian disimpan hanya pada browser ini, bukan dikirim ke Ubu. Gunakan data contoh.', 'Demo: entries are saved only in this browser, not sent to Ubu. Use sample data.', 'عرض تجريبي: تُحفظ البيانات في هذا المتصفح فقط ولا تُرسل إلى أوبو. استخدم بيانات تجريبية.')}</div></div><form id="partnerForm" class="formgrid"><label>${T('Nama', 'Name', 'الاسم')}<input name="name" required maxlength="100"></label><label>Email<input type="email" name="email" required></label><label>WhatsApp<input type="tel" name="phone" required maxlength="30"></label><label>${T('Lokasi properti', 'Property location', 'موقع العقار')}<input name="location" required maxlength="150"></label><label>${T('Jenis properti', 'Property type', 'نوع العقار')}<select name="type">${[T('Villa', 'Villa', 'فيلا'), T('Glamping', 'Glamping', 'تخييم فاخر'), T('Hotel / Resort', 'Hotel / Resort', 'فندق / منتجع'), T('Lainnya', 'Other', 'أخرى')].map(x => `<option>${x}</option>`).join('')}</select></label><label>${T('Jumlah kamar', 'Bedrooms', 'عدد الغرف')}<input name="rooms" type="number" min="1" max="1000" required></label><label class="wide">${T('Cerita singkat', 'Tell us more', 'تفاصيل إضافية')}<textarea name="message" required maxlength="2000"></textarea></label><label class="wide check"><input type="checkbox" required><span>${T('Saya memahami ini simulasi dan data hanya disimpan pada browser ini.', 'I understand this is a simulation and data stays in this browser.', 'أفهم أن هذا عرض تجريبي وأن البيانات تُحفظ في هذا المتصفح فقط.')}</span></label><button class="btn wide">${T('Simpan pengajuan demo', 'Save demo enquiry', 'حفظ الطلب التجريبي')}</button><p class="wide" id="partnerStatus" aria-live="polite"></p></form></div>`;
  } else if (sub === 'portfolio') {
    content = `<div class="grid">${properties.map(card).join('')}</div>`;
  } else if (sub === 'faq') {
    content =
      faq(
        T('Bagaimana proses awalnya?', 'How do we get started?', 'كيف نبدأ؟'),
        T(
          'Ajukan informasi properti, diskusikan kebutuhan, lalu lakukan penilaian sebelum menyepakati proposal.',
          'Submit property details, discuss your needs, then assess the property before agreeing a proposal.',
          'قدّم تفاصيل العقار وناقش احتياجاتك ثم يُقيّم العقار قبل الاتفاق على المقترح.',
        ),
      ) +
      faq(
        T(
          'Berapa biaya dan pembagian pendapatan?',
          'What are the fees and revenue terms?',
          'ما الرسوم وشروط الإيرادات؟',
        ),
        T(
          'Bergantung pada lingkup layanan dan kesepakatan. Hubungi tim untuk rincian model kerja sama.',
          'These depend on service scope and agreement. Contact the team for partnership details.',
          'تعتمد على نطاق الخدمات والاتفاق. لا يحدد النموذج نسباً ولا يعد بعوائد.',
        ),
      ) +
      faq(
        T(
          'Siapa yang menangani perawatan dan laporan?',
          'Who handles maintenance and reporting?',
          'من يتولى الصيانة والتقارير؟',
        ),
        T(
          'Tanggung jawab, jadwal laporan, biaya perawatan dan mekanisme persetujuan ditetapkan dalam kontrak.',
          'Responsibilities, reporting schedules, maintenance costs and approvals are defined in the contract.',
          'تُحدد المسؤوليات ومواعيد التقارير وتكاليف الصيانة والموافقات في العقد.',
        ),
      );
  } else {
    const rows =
      sub === 'models'
        ? [
            [
              T('Pengelolaan menyeluruh', 'Full management', 'إدارة شاملة'),
              T(
                'Pembahasan operasi, pemasaran, pengalaman tamu, perawatan dan pelaporan sebagai satu lingkup kerja.',
                'Discuss operations, marketing, guest experience, maintenance and reporting as one service scope.',
                'مناقشة التشغيل والتسويق وتجربة الضيوف والصيانة والتقارير ضمن نطاق واحد.',
              ),
            ],
            [
              T('Lingkup sesuai kebutuhan', 'A tailored scope', 'نطاق يناسب الاحتياجات'),
              T(
                'Model alternatif dan pembagian tanggung jawab perlu dinilai oleh tim Ubu sebelum ditawarkan.',
                'Alternative models and responsibilities require Ubu assessment before they can be offered.',
                'تحتاج النماذج البديلة والمسؤوليات إلى تقييم فريق أوبو قبل عرضها.',
              ),
            ],
          ]
        : [
            [
              T(
                'Operasi & pengalaman tamu',
                'Operations & guest experience',
                'التشغيل وتجربة الضيوف',
              ),
              T(
                'Susun alur layanan dari persiapan properti hingga penanganan kebutuhan tamu.',
                'Plan service from property preparation to guest support.',
                'تنظيم الخدمة من تجهيز العقار إلى تلبية احتياجات الضيوف.',
              ),
            ],
            [
              T('Pemasaran & penjualan', 'Marketing & sales', 'التسويق والمبيعات'),
              T(
                'Bangun presentasi properti dan jalur pemesanan yang jelas.',
                'Build a clear property presentation and booking journey.',
                'تقديم العقار بوضوح وتسهيل رحلة الحجز.',
              ),
            ],
            [
              T('Perawatan & transparansi', 'Care & transparency', 'العناية والشفافية'),
              T(
                'Sepakati pemeliharaan, laporan dan komunikasi dengan pemilik.',
                'Agree on maintenance, reporting and owner communication.',
                'الاتفاق على الصيانة والتقارير والتواصل مع المالك.',
              ),
            ],
          ];
    content = `<div class="flowgrid">${rows.map(([h, p]) => `<div class="flowcard"><h3>${h}</h3><p>${p}</p></div>`).join('')}</div><p class="note">${T('Lingkup layanan di atas adalah usulan presentasi; ketentuan komersial perlu disetujui Ubu.', 'The service scope is proposed presentation copy; commercial terms require Ubu approval.', 'نطاق الخدمات أعلاه صياغة مقترحة؛ تحتاج الشروط التجارية إلى موافقة أوبو.')}</p><div class="banner"><h3>${T('Siap memulai diskusi?', 'Ready to talk?', 'مستعد للنقاش؟')}</h3>${btn('partnership/apply', T('Ajukan properti', 'Submit property', 'قدّم عقارك'))}</div>`;
  }
  return (
    title(L('partnership'), headline) +
    `<section style="padding-top:0"><div class="wrap">${nav}${content}</div></section>`
  );
}
function help(sub) {
  return (
    title(
      T('Bantuan', 'Help', 'المساعدة'),
      sub === 'contact'
        ? T('Kami siap mendengar.', 'We are here to listen.', 'يسعدنا التواصل معك.')
        : T('Perjalanan yang lebih mudah.', 'An easier journey.', 'رحلة أسهل.'),
    ) +
    `<section style="padding-top:0"><div class="wrap contentcols"><div>${faq(T('Bagaimana cara memesan?', 'How do I book?', 'كيف أحجز؟'), T('Pilih tanggal dan jumlah tamu, buka detail villa, lalu lanjutkan booking. Di prototipe, seluruh checkout adalah simulasi.', 'Choose dates and guest numbers, open a villa and continue to booking. All prototype checkout steps are simulated.', 'اختر التواريخ وعدد الضيوف وافتح تفاصيل الفيلا ثم تابع الحجز. جميع خطوات الدفع في النموذج تجريبية.'))}${faq(T('Bisakah mengubah atau membatalkan?', 'Can I change or cancel?', 'هل يمكن التعديل أو الإلغاء؟'), T('Syarat mengikuti tarif dan ketentuan reservasi. Hubungi tim dengan nomor booking. Demo tidak membuat atau membatalkan reservasi nyata.', 'Terms depend on your rate and reservation. Contact the team with your booking reference. The demo does not create or cancel real bookings.', 'تعتمد الشروط على السعر والحجز. تواصل مع الفريق مع رقم الحجز. لا ينشئ النموذج حجوزات فعلية ولا يلغيها.'))}${faq(T('Bagaimana status pembayaran?', 'How do I check payment status?', 'كيف أتحقق من حالة الدفع؟'), T('Produksi harus mengambil status dari integrasi pembayaran. Jangan menganggap booking berhasil hanya karena kembali ke website.', 'Production must confirm status through the payment integration. Returning to the website alone does not confirm a booking.', 'يجب تأكيد الحالة عبر تكامل الدفع في النسخة النهائية. العودة إلى الموقع وحدها لا تؤكد الحجز.'))}${sub === 'changes' ? `<div class="notice">${T('Untuk permintaan perubahan nyata, gunakan kontak resmi di samping. Tidak ada tindakan terhadap reservasi melalui demo ini.', 'For a real change request, use the official contact details. This demo cannot act on a reservation.', 'لطلب تعديل فعلي، استخدم بيانات التواصل الرسمية. لا يمكن لهذا النموذج تعديل الحجوزات.')}</div>` : ''}</div><aside class="summary contactlist"><h3>${T('Kontak Ubu Villa', 'Contact Ubu Villa', 'تواصل مع أوبو فيلا')}</h3><a href="https://wa.me/6282320003297?text=${encodeURIComponent(T('Halo Ubu Villa, saya ingin bertanya mengenai villa.', 'Hello Ubu Villa, I would like to ask about a villa.', 'مرحباً أوبو فيلا، أود الاستفسار عن فيلا.'))}" target="_blank" rel="noopener">WhatsApp · +62 823 2000 3297</a><a href="mailto:stay@ubuvilla.com">stay@ubuvilla.com</a><p>Jl. Pandhawa, Tegal Rejo, Sariharjo, Ngaglik, Sleman, Yogyakarta 55581</p><p class="note">${T('Kontak dari ubuvilla.com. Tombol membuka WhatsApp; pesan dikirim oleh Anda.', 'Contact details from ubuvilla.com. The button opens WhatsApp; you send the message.', 'بيانات التواصل من ubuvilla.com. يفتح الزر واتساب وأنت من يرسل الرسالة.')}</p></aside></div></section>`
  );
}
function nights() {
  return Math.round((Date.parse(filters.out) - Date.parse(filters.in)) / 86400000);
}
function discount(p) {
  const n = nights(),
    within = filters.in >= '2026-10-01' && filters.out <= '2026-11-01';
  if (!within) return 0;
  if (promo === 'UBUFIRST') return Math.min(p.price * n * 0.1, 100000);
  if (promo === 'UBUSTAY' && n >= 2) return 150000;
  return 0;
}
function booking(id, step) {
  const p = properties.find(p => p.id === id);
  if (!p) return missing();
  if (
    !Number.isFinite(nights()) ||
    nights() <= 0 ||
    +filters.guests > p.guests ||
    +filters.rooms > p.rooms
  )
    return (
      title(L('booking'), T('Periksa kembali pencarian.', 'Check your search.', 'تحقق من البحث.')) +
      `<section class="wrap"><p>${T('Pastikan check-out setelah check-in, dan tamu serta kamar sesuai kapasitas.', 'Check-out must follow check-in, and guests and bedrooms must fit the villa capacity.', 'يجب أن تكون المغادرة بعد الوصول وأن يتناسب عدد الضيوف والغرف مع سعة الفيلا.')}</p>${btn('search', T('Ubah pencarian', 'Change search', 'تعديل البحث'))}</section>`
    );
  const steps = `<div class="booksteps">${[T('01 Ringkasan', '01 Summary', '٠١ الملخص'), T('02 Pembayaran', '02 Payment', '٠٢ الدفع'), T('03 Status', '03 Status', '٠٣ الحالة')].map((x, i) => `<span class="${i === (step === 'status' ? 2 : step === 'pay' ? 1 : 0) ? 'active' : ''}">${x}</span>`).join('')}</div>`;
  let content;
  if (step === 'pay') {
    content = `<h2>${T('Pilih skenario pembayaran.', 'Choose a payment scenario.', 'اختر سيناريو الدفع.')}</h2><p>${T('Simulasi alur pembayaran DOKU. Tidak ada data kartu diminta atau uang ditagih.', 'Simulated DOKU payment flow. No card details are requested and no money is charged.', 'محاكاة لمسار دفع DOKU. لا تُطلب بيانات بطاقة ولا تُخصم أموال.')}</p><label>${T('Skenario', 'Scenario', 'السيناريو')}<select id="paymentState"><option value="success">${T('Sukses', 'Success', 'ناجح')}</option><option value="pending">${T('Pending', 'Pending', 'قيد الانتظار')}</option><option value="failed">${T('Gagal', 'Failed', 'فشل')}</option></select></label><p><button class="btn" id="simulatePay" data-id="${p.id}">${T('Tampilkan hasil', 'Show result', 'عرض النتيجة')}</button></p>`;
  } else if (step === 'status') {
    const state = payState || 'pending';
    content = `<h2>${state === 'success' ? T('Pembayaran berhasil — demo.', 'Payment successful — demo.', 'نجح الدفع — تجريبي.') : state === 'pending' ? T('Menunggu pembayaran — demo.', 'Awaiting payment — demo.', 'بانتظار الدفع — تجريبي.') : T('Pembayaran gagal — demo.', 'Payment failed — demo.', 'فشل الدفع — تجريبي.')}</h2><p>${T('Tidak ada reservasi nyata yang dibuat. Produksi: konfirmasi status server, perubahan inventori dan bukti booking melalui sistem yang disepakati.', 'No real reservation has been created. In production, server confirmation, inventory updates and booking documents follow the agreed integration.', 'لم يُنشأ حجز فعلي. في النسخة النهائية، تُؤكد الحالة على الخادم ويُحدّث المخزون وتصدر وثائق الحجز عبر التكامل المتفق عليه.')}</p>${btn('stay/' + p.id, L('detail'))} ${link('booking/' + p.id + '/pay', T('Uji skenario lain', 'Test another scenario', 'جرّب سيناريو آخر'), 'btn outline')}`;
  } else {
    content = `<h2>${T('Rencana menginap Anda.', 'Your stay at a glance.', 'ملخص إقامتك.')}</h2><h3>${p.name}</h3><p><bdi>${esc(filters.in)} → ${esc(filters.out)}</bdi> · ${nights()} ${T('malam', 'nights', 'ليالٍ')}<br>${filters.guests} ${L('guests')} · ${filters.rooms} ${L('rooms')}</p><label>${T('Kode promo', 'Promo code', 'رمز العرض')}<input id="promoInput" value="${esc(promo)}" dir="ltr" placeholder="UBUFIRST / UBUSTAY" maxlength="30"></label><button class="chip" id="applyPromo" data-id="${p.id}">${T('Terapkan', 'Apply', 'تطبيق')}</button><p id="promoMessage" aria-live="polite">${promo ? (discount(p) > 0 ? T('Kode demo diterapkan.', 'Demo code applied.', 'تم تطبيق الرمز التجريبي.') : T('Kode tidak berlaku untuk pilihan ini.', 'Code is not valid for this selection.', 'الرمز غير صالح لهذا الاختيار.')) : ''}</p><div class="summary"><p>${money(p.price)} × ${nights()} ${T('malam', 'nights', 'ليالٍ')}</p><p>${T('Diskon simulasi', 'Simulated discount', 'الخصم التجريبي')}: −${money(discount(p))}</p><h3>${money(p.price * nights() - discount(p))}</h3><p class="note">${T('Total simulasi; pajak dan biaya final belum ditetapkan.', 'Simulated total; final taxes and fees are not set.', 'إجمالي تجريبي؛ لم تُحدد الضرائب والرسوم النهائية.')}</p></div><p>${btn('booking/' + p.id + '/pay', T('Lanjut ke pembayaran demo', 'Continue to demo payment', 'المتابعة إلى الدفع التجريبي'))}</p>`;
  }
  return (
    title(
      L('booking'),
      T('Satu langkah menuju jeda.', 'A step closer to your escape.', 'خطوة أقرب إلى إجازتك.'),
      note(),
    ) +
    `<section style="padding-top:0"><div class="wrap reading">${steps}<div class="notice">${T('Produksi: SENTEC sebagai sumber booking, DOKU untuk pembayaran. Custom domain dan alur integrasi perlu dikonfirmasi.', 'Production: SENTEC is the booking source and DOKU handles payment. Custom domain and integration flow require confirmation.', 'في النسخة النهائية: SENTEC مصدر الحجز وDOKU للدفع. يجب تأكيد النطاق المخصص ومسار التكامل.')}</div>${content}</div></section>`
  );
}
function legal(sub) {
  const heading =
    sub === 'privacy'
      ? T('Kebijakan Privasi', 'Privacy policy', 'سياسة الخصوصية')
      : sub === 'cookies'
        ? T('Kebijakan Cookie', 'Cookie policy', 'سياسة ملفات الارتباط')
        : T('Syarat & Ketentuan', 'Terms & conditions', 'الشروط والأحكام');
  return (
    title(T('Informasi', 'Information', 'معلومات'), heading) +
    `<section style="padding-top:0"><div class="wrap reading"><div class="notice">${T('Halaman rancangan untuk prototipe; bukan kebijakan final Ubu.', 'Draft page for the prototype; not Ubu’s final policy.', 'صفحة مقترحة للنموذج؛ ليست سياسة أوبو النهائية.')}</div><p>${sub === 'privacy' ? T('Demo formulir menyimpan data hanya di local storage browser Anda. Data tidak dikirim ke Ubu. Anda dapat menghapus data contoh dari Demo CMS. Untuk produksi, tetapkan tujuan pemrosesan, data yang dikumpulkan, masa simpan, penerima data dan jalur permintaan pengguna.', 'The demo form stores data only in your browser’s local storage. Data is not sent to Ubu. You can delete sample entries in the CMS demo. Production needs defined processing purposes, collected data, retention, recipients and user-request channels.', 'يحفظ النموذج البيانات في التخزين المحلي لمتصفحك فقط ولا يرسلها إلى أوبو. يمكنك حذف البيانات التجريبية من عرض إدارة المحتوى. تحتاج النسخة النهائية إلى تحديد أغراض المعالجة والبيانات ومدة الاحتفاظ والجهات المستلمة ووسائل طلبات المستخدمين.') : sub === 'cookies' ? T('Prototipe menyimpan pilihan bahasa, filter sesi dan data demo di browser. Tidak ada analytics atau iklan yang dipasang oleh prototipe ini. Kebijakan produksi harus disesuaikan dengan pelacakan dan integrasi yang benar-benar dipakai.', 'The prototype stores language, session filters and demo data in the browser. No analytics or advertising is added by this prototype. The production policy must reflect the tracking and integrations actually used.', 'يحفظ النموذج اللغة ومرشحات الجلسة والبيانات التجريبية في المتصفح. لم نضف تحليلات أو إعلانات إلى هذا النموذج. يجب أن تعكس سياسة النسخة النهائية أدوات التتبع والتكامل المستخدمة فعلياً.') : T('Seluruh harga, kupon, booking dan pembayaran dalam prototipe adalah simulasi. Ketentuan penjualan, pembayaran, pembatalan, pengembalian dana dan penggunaan website akan ditetapkan oleh Ubu sebelum layanan produksi ditayangkan.', 'All prototype prices, coupons, bookings and payments are simulated. Ubu must finalize sales, payment, cancellation, refund and website-use terms before production launch.', 'جميع الأسعار والقسائم والحجوزات والمدفوعات في النموذج تجريبية. يجب أن تعتمد أوبو شروط البيع والدفع والإلغاء والاسترداد واستخدام الموقع قبل الإطلاق الفعلي.')}</p>${link('help/contact', T('Hubungi Ubu', 'Contact Ubu', 'تواصل مع أوبو'), 'btn outline')}</div></section>`
  );
}
function sitemap() {
  const paths = [
    ['', L('home')],
    ['about', L('about')],
    ['about/story', T('Kisah Kami', 'Our story', 'قصتنا')],
    ['about/standards', T('Standar', 'Standards', 'المعايير')],
    ['brand/ubu-villa', 'Ubu Villa'],
    ['brand/buruj-villa', 'Buruj Villa'],
    ['search', L('search')],
    ...properties.map(p => ['stay/' + p.id, p.name]),
    ['offers', L('offer')],
    ['experience', L('experience')],
    ['blog', 'Blog'],
    ['partnership', L('partnership')],
    ['partnership/apply', T('Ajukan properti', 'Submit property', 'قدّم عقارك')],
    ['help', T('Bantuan', 'Help', 'المساعدة')],
    ['legal/privacy', T('Privasi', 'Privacy', 'الخصوصية')],
    ['legal/terms', T('Ketentuan', 'Terms', 'الشروط')],
    ['legal/cookies', 'Cookies'],
  ];
  return (
    title('Sitemap', T('Jelajahi halaman.', 'Explore the pages.', 'استكشف الصفحات.')) +
    `<section style="padding-top:0"><div class="wrap flowgrid">${paths.map(([p, n]) => link(p, n, 'flowcard')).join('')}</div></section>`
  );
}
function review() {
  const rows = [
    ['Header, submenu, footer', 'Header, submenus, footer', 'الرأس والقوائم والتذييل'],
    [
      'Indonesia, English, Arab + RTL',
      'Indonesian, English, Arabic + RTL',
      'الإندونيسية والإنجليزية والعربية',
    ],
    [
      'Pencarian, filter & detail properti',
      'Search, filters & property details',
      'البحث والمرشحات وتفاصيل العقار',
    ],
    [
      'Brand, promo, experience, blog, partnership, bantuan',
      'Brands, offers, experiences, blog, partnership, help',
      'العلامات والعروض والتجارب والمدونة والشراكات والمساعدة',
    ],
  ];
  return (
    title(
      T('Review meeting', 'Meeting review', 'مراجعة الاجتماع'),
      T('Cakupan PDF → prototipe v2.', 'PDF scope → prototype v2.', 'نطاق الملف ← النموذج v2.'),
    ) +
    `<section style="padding-top:0"><div class="wrap"><div class="tablewrap"><table><thead><tr><th>${T('Kebutuhan', 'Requirement', 'المتطلب')}</th><th>${T('Status', 'Status', 'الحالة')}</th></tr></thead><tbody>${rows.map(r => `<tr><td>${T(...r)}</td><td>${T('Interaktif di prototipe', 'Interactive in prototype', 'تفاعلي في النموذج')}</td></tr>`).join('')}<tr><td>SENTEC / DOKU</td><td>${T('Simulasi alur; API, custom domain, webhook dan rekonsiliasi belum terhubung', 'Flow simulation; API, custom domain, webhooks and reconciliation are not connected', 'محاكاة المسار؛ لم تُربط واجهات API والنطاق المخصص والإشعارات والتسوية')}</td></tr><tr><td>CMS</td><td>${T('Demo lokal: tayang/sembunyikan properti dan kelola prospek. Bukan CMS produksi.', 'Local demo: show/hide properties and manage leads. Not a production CMS.', 'عرض محلي: إظهار أو إخفاء العقارات وإدارة العملاء المحتملين. ليس نظاماً فعلياً.')}</td></tr><tr><td>${T('Media, promo terjadwal, menu, SEO, peran & approval', 'Media, scheduled offers, menus, SEO, roles & approval', 'الوسائط والعروض المجدولة والقوائم وSEO والأدوار والموافقات')}</td><td>${T('Spesifikasi implementasi; belum dibangun sebagai backend', 'Implementation scope; not built as a backend', 'ضمن نطاق التنفيذ؛ لم تُبنَ كواجهة خلفية')}</td></tr><tr><td>${T('Ulasan Google', 'Google reviews', 'آراء جوجل')}</td><td>${T('Area tersedia; integrasi belum terhubung', 'Section available; integration not connected', 'القسم متاح؛ لم يتم الربط')}</td></tr><tr><td>${T('Katalog Buruj', 'Buruj catalog', 'كتالوج بروج')}</td><td>${T('Profil brand tersedia; foto & data menunggu verifikasi', 'Brand profile available; photos and data await verification', 'ملف العلامة متاح؛ الصور والبيانات بانتظار التحقق')}</td></tr><tr><td>${T('Audit Laravel, migrasi 301/SEO, MFA, backup, UAT & serah terima', 'Laravel audit, 301/SEO migration, MFA, backups, UAT & handover', 'تدقيق Laravel ونقل 301/SEO والتحقق المتعدد والنسخ الاحتياطي والاختبارات والتسليم')}</td><td>${T('Tahap vendor/produksi; bukan fitur yang sudah selesai', 'Vendor/production stage; not completed features', 'مرحلة المورّد والإنتاج؛ لم تُنجز بعد')}</td></tr></tbody></table></div><div class="notice">${T('Struktur domain final mengikuti brief (/brand/…, /stay/…). Navigasi prototipe memakai hash agar semua halaman dapat dibuka tanpa backend. Glamping, resort dan brand yang belum siap tidak ditayangkan.', 'Final URL structure follows the brief (/brand/…, /stay/…). Prototype navigation uses hashes so all pages work without a backend. Unready glamping, resort and other brands are not displayed.', 'يتبع هيكل الروابط النهائي الملف (/brand/… و/stay/…). يستخدم النموذج روابط hash لتعمل الصفحات دون واجهة خلفية. لا تُعرض العلامات أو المنتجات غير الجاهزة.')}</div><p>${T('Rancangan teknis: konten di WordPress, template di Elementor; tarif, inventori dan reservasi mengikuti SENTEC; pembayaran melalui DOKU. Akses AI dan hosting produksi perlu disepakati serta diuji.', 'Technical direction: content in WordPress, templates in Elementor; SENTEC owns rates, inventory and reservations; DOKU handles payment. AI access and production hosting require agreement and testing.', 'التوجه التقني: المحتوى في WordPress والقوالب في Elementor؛ يدير SENTEC الأسعار والمخزون والحجوزات، وDOKU الدفع. يجب الاتفاق على وصول الذكاء الاصطناعي والاستضافة واختبارهما.')}</p><p><a class="btn outline" href="/assets/Ubu_Hospitality_Workflow.pdf" download>${T('Workflow PDF (Indonesia)', 'Workflow PDF (Indonesian)', 'ملف سير العمل (بالإندونيسية)')}</a> ${link('cms', T('Buka demo CMS', 'Open CMS demo', 'فتح عرض إدارة المحتوى'), 'btn')}</p></div></section>`
  );
}
function cms(sub) {
  const tabs = [
    ['', T('Ringkasan', 'Overview', 'نظرة عامة')],
    ['properties', T('Properti', 'Properties', 'العقارات')],
    ['leads', T('Prospek', 'Leads', 'العملاء المحتملون')],
    ['scope', T('Modul berikutnya', 'Next modules', 'الوحدات التالية')],
  ];
  let content;
  if (sub === 'properties') {
    content = `<div class="tablewrap"><table><thead><tr><th>${T('Properti', 'Property', 'العقار')}</th><th>${L('brand')}</th><th>${T('Tayang', 'Visible', 'ظاهر')}</th></tr></thead><tbody>${properties.map(p => `<tr><td>${p.name}</td><td>${p.brand}</td><td><button class="chip" data-toggle="${p.id}">${hidden.includes(p.id) ? T('Sembunyikan: ya · Tampilkan', 'Hidden: yes · Show', 'مخفي: نعم · إظهار') : T('Tayang: ya · Sembunyikan', 'Visible: yes · Hide', 'ظاهر: نعم · إخفاء')}</button></td></tr>`).join('')}</tbody></table></div>`;
  } else if (sub === 'leads') {
    content = `<p><button class="btn outline" id="exportLeads">${T('Ekspor CSV', 'Export CSV', 'تصدير CSV')}</button> <button class="chip" id="clearLeads">${T('Hapus data demo', 'Clear demo data', 'حذف البيانات التجريبية')}</button></p><div class="tablewrap"><table><thead><tr><th>${T('Nama / lokasi', 'Name / location', 'الاسم / الموقع')}</th><th>${T('Status', 'Status', 'الحالة')}</th><th>PIC</th><th>${T('Catatan', 'Notes', 'ملاحظات')}</th></tr></thead><tbody>${
      leads
        .map(
          (x, i) =>
            `<tr><td>${esc(x.name)}<br><small>${esc(x.location)}</small></td><td><select data-lead="${i}" data-field="status">${[
              ['new', T('Baru', 'New', 'جديد')],
              ['contacted', T('Dihubungi', 'Contacted', 'تم التواصل')],
              ['review', T('Ditinjau', 'Under review', 'قيد المراجعة')],
            ]
              .map(
                ([v, n]) =>
                  `<option value="${v}" ${x.status === v ? 'selected' : ''}>${n}</option>`,
              )
              .join(
                '',
              )}</select></td><td><input aria-label="PIC" data-lead="${i}" data-field="pic" value="${esc(x.pic)}"></td><td><input aria-label="${T('Catatan', 'Notes', 'ملاحظات')}" data-lead="${i}" data-field="notes" value="${esc(x.notes)}"></td></tr>`,
        )
        .join('') ||
      `<tr><td colspan="4">${T('Belum ada pengajuan demo.', 'No demo enquiries yet.', 'لا توجد طلبات تجريبية بعد.')}</td></tr>`
    }</tbody></table></div>`;
  } else if (sub === 'scope') {
    content = `<div class="flowgrid">${[
      [
        T('Brand, properti & media', 'Brands, properties & media', 'العلامات والعقارات والوسائط'),
        T(
          'Edit data, SENTEC ID, urutan, unggah/potong/optimalkan foto.',
          'Edit data, SENTEC ID, ordering, upload/crop/optimize photos.',
          'تعديل البيانات ومعرف SENTEC والترتيب ورفع الصور وقصها وتحسينها.',
        ),
      ],
      [
        T('Promo, halaman & blog', 'Offers, pages & blog', 'العروض والصفحات والمدونة'),
        T(
          'Periode booking/menginap, kode, cakupan, pop-up, menu, artikel tiga bahasa dan jadwal tayang.',
          'Booking/stay periods, codes, scope, pop-ups, menus, three-language articles and scheduling.',
          'فترات الحجز والإقامة والرموز والنطاق والنوافذ والقوائم والمقالات بثلاث لغات والجدولة.',
        ),
      ],
      [
        T('Pengguna, SEO & analitik', 'Users, SEO & analytics', 'المستخدمون وSEO والتحليلات'),
        T(
          'Peran, draf, approval, revisi, log, metadata, pengalihan URL, sitemap dan ringkasan data.',
          'Roles, drafts, approval, revisions, logs, metadata, redirects, sitemap and data summaries.',
          'الأدوار والمسودات والموافقات والمراجعات والسجلات والبيانات الوصفية والتحويلات وخريطة الموقع والملخصات.',
        ),
      ],
    ]
      .map(
        ([h, p]) =>
          `<div class="flowcard"><h3>${h}</h3><p>${p}</p><span class="badge">${T('Belum diimplementasikan', 'Not implemented', 'لم يُنفذ بعد')}</span></div>`,
      )
      .join('')}</div>`;
  } else {
    content = `<div class="flowgrid"><div class="flowcard"><h3>${properties.length - hidden.length}</h3><p>${T('Properti ditampilkan dalam demo', 'Properties visible in demo', 'عقارات ظاهرة في النموذج')}</p></div><div class="flowcard"><h3>${leads.length}</h3><p>${T('Pengajuan tersimpan pada browser ini', 'Enquiries stored in this browser', 'طلبات محفوظة في هذا المتصفح')}</p></div><div class="flowcard"><h3>ID · EN · AR</h3><p>${T('Bahasa prototipe', 'Prototype languages', 'لغات النموذج')}</p></div></div>`;
  }
  return (
    title(
      'CMS Demo',
      T(
        'Kelola konten & kerja sama.',
        'Manage content & partnerships.',
        'إدارة المحتوى والشراكات.',
      ),
    ) +
    `<section style="padding-top:0"><div class="wrap"><div class="notice">${T('Demo antarmuka, tanpa login atau keamanan admin. Perubahan hanya di browser ini dan tidak dibagikan ke pengguna lain.', 'Interface demo without admin login or security. Changes stay in this browser and are not shared with other users.', 'عرض للواجهة دون تسجيل دخول أو حماية إدارية. تبقى التغييرات في هذا المتصفح ولا تُشارك مع الآخرين.')}</div><nav class="adminnav">${tabs.map(([p, n]) => link('cms' + (p ? '/' + p : ''), n, (sub || '') === p ? 'active' : '')).join('')}</nav>${content}</div></section>`
  );
}
function missing() {
  return (
    title('404', T('Halaman tidak ditemukan.', 'Page not found.', 'الصفحة غير موجودة.')) +
    `<section class="wrap">${btn('', L('home'))}</section>`
  );
}
function route() {
  const hash = location.hash.startsWith('#/')
    ? location.hash.replace(/^#\/?/, '').split('/').filter(Boolean)
    : [];
  if (hash.length) return hash;
  return pathRoute(location.pathname);
}
function pathRoute(pathname) {
  const p = pathname.replace(/\/+$/, '') || '/';
  if (p === '/') return [];
  if (p.startsWith('/ubuvilla/') || p.startsWith('/burujvilla/')) {
    const v = properties.find(x => villaPath(x) === p);
    return ['stay', v ? v.id : p.split('/').pop()];
  }
  if (p.startsWith('/blog/')) return ['blog', p.slice('/blog/'.length)];
  const name = PATH_ROUTES[p];
  return name ? name.split('/').filter(Boolean) : [];
}
function canonicalFor(parts) {
  const name = parts.join('/');
  if (PAGE_PATHS[name] !== undefined) return PAGE_PATHS[name];
  if (parts[0] === 'stay' && parts[1]) {
    const v = properties.find(x => x.id === parts[1]);
    return v ? villaPath(v) : null;
  }
  if (parts[0] === 'blog' && parts[1]) return '/blog/' + parts[1];
  return null;
}
// True when the link names a page the app can render without a reload.
function clientRoute(href) {
  if (!href || !href.startsWith('/') || href.startsWith('//')) return false;
  const p = href.split('#')[0].replace(/\/+$/, '') || '/';
  if (PATH_ROUTES[p] !== undefined) return true;
  return /^\/(ubuvilla|burujvilla|blog)\/[^/]+$/.test(p);
}
function pageTitle(name) {
  if (name.startsWith('stay/')) {
    const v = properties.find(p => p.id === name.slice(5));
    return v ? v.name + ' | Ubu Hospitality' : 'Ubu Hospitality';
  }
  if (name.startsWith('booking')) return 'Booking | Ubu Hospitality';
  return PAGE_TITLES[name] || 'Ubu Hospitality | Villa Ubu & Buruj di Yogyakarta';
}
function saveFilters() {
  sessionStorage.setItem('ubu-search', JSON.stringify(filters));
}
function render(keepScroll = false) {
  const parts = route();
  const [page, sub, step] = parts;
  const canonical = canonicalFor(parts);
  if (canonical) {
    // A legacy #/ link keeps working but must not stay in the address bar.
    if (location.pathname !== canonical || location.hash) history.replaceState(null, '', canonical);
    const tag = document.querySelector('link[rel="canonical"]');
    if (tag) tag.setAttribute('href', 'https://ubu.team' + canonical);
    const og = document.querySelector('meta[property="og:url"]');
    if (og) og.setAttribute('content', 'https://ubu.team' + canonical);
  }
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = pageTitle(parts.join('/'));
  let body;
  switch (page) {
    case undefined:
      body = home();
      break;
    case 'search':
      if (sub === 'ubu') {
        filters.brand = 'Ubu Villa';
        filters.type = 'villa';
      }
      if (sub === 'buruj') {
        filters.brand = 'Buruj Villa';
        filters.type = 'villa';
      }
      if (sub === 'hotel') {
        filters.type = 'hotel';
        filters.brand = 'all';
      }
      body = results();
      break;
    case 'stay':
      body = detail(sub);
      break;
    case 'brand':
      body = brandPage(sub);
      break;
    case 'about':
      body = about(sub);
      break;
    case 'offers':
      body = offers(sub);
      break;
    case 'experience':
      body = experience(sub);
      break;
    case 'blog':
      body = blog(sub);
      break;
    case 'partnership':
      body = partnership(sub);
      break;
    case 'help':
      body = help(sub);
      break;
    case 'booking':
      body = booking(sub, step);
      break;
    case 'legal':
      body = legal(sub);
      break;
    case 'sitemap':
      body = sitemap();
      break;
    case 'review':
      body = review();
      break;
    case 'cms':
      body = cms(sub);
      break;
    default:
      body = missing();
  }
  const y = scrollY;
  $('app').innerHTML = header() + `<main id="main" tabindex="-1">${body}</main>` + footer();
  bind();
  if (keepScroll) window.scrollTo(0, y);
  else window.scrollTo(0, 0);
}
function readSearch() {
  const f = $('searchForm');
  if (!f) return;
  const d = new FormData(f);
  for (const k of ['in', 'out', 'guests', 'rooms', 'location']) filters[k] = d.get(k);
  saveFilters();
}
function goSearch() {
  saveFilters();
  if (location.pathname !== '/villas' || location.hash) history.pushState(null, '', '/villas');
  render();
}
function bind() {
  $('language').onchange = e => {
    readSearch();
    lang = e.target.value;
    localStorage.setItem('ubu-language', lang);
    render(true);
  };
  $('menuButton').onclick = () => {
    const open = $('nav').classList.toggle('open');
    $('menuButton').setAttribute('aria-expanded', String(open));
  };
  document.querySelectorAll('#nav details').forEach(d =>
    d.addEventListener('toggle', () => {
      if (d.open)
        document.querySelectorAll('#nav details').forEach(other => {
          if (other !== d) other.open = false;
        });
    }),
  );
  if ($('searchForm')) {
    $('searchForm').onchange = readSearch;
    $('searchForm').onsubmit = e => {
      e.preventDefault();
      readSearch();
      if (!Number.isFinite(nights()) || nights() <= 0) {
        $('searchNote').className = 'error';
        $('searchNote').textContent = T(
          'Check-out harus setelah check-in.',
          'Check-out must be after check-in.',
          'يجب أن تكون المغادرة بعد الوصول.',
        );
        return;
      }
      goSearch();
    };
  }
  document.querySelectorAll('[data-brand]').forEach(
    b =>
      (b.onclick = () => {
        readSearch();
        filters.brand = b.dataset.brand;
        saveFilters();
        if (route()[0] === 'search') goSearch();
        else render(true);
      }),
  );
  document.querySelectorAll('[data-theme]').forEach(
    b =>
      (b.onclick = () => {
        readSearch();
        filters.theme = b.dataset.theme;
        goSearch();
      }),
  );
  for (const [id, key] of [
    ['brandFilter', 'brand'],
    ['themeFilter', 'theme'],
    ['priceFilter', 'price'],
    ['poolFilter', 'pool'],
  ])
    if ($(id))
      $(id).onchange = e => {
        filters[key] = e.target.value;
        saveFilters();
        if (route()[1]) history.replaceState(null, '', '/villas');
        render(true);
      };
  if ($('resetFilters'))
    $('resetFilters').onclick = () => {
      filters = {
        ...filters,
        location: 'all',
        brand: 'all',
        theme: 'all',
        pool: 'all',
        price: 'all',
        guests: '2',
        rooms: '1',
      };
      goSearch();
    };
  document.querySelectorAll('[data-photo]').forEach(
    b =>
      (b.onclick = () => {
        const m = $('modal');
        $('modalContent').innerHTML =
          `<img src="${b.dataset.photo}" alt="${T('Photo villa', 'Villa photo', 'صورة الفيلا')}" style="width:100%;max-height:75vh;object-fit:contain">`;
        m.showModal();
      }),
  );
  document.querySelectorAll('[data-copy]').forEach(
    b =>
      (b.onclick = async () => {
        const out = b.parentElement.querySelector('.copyStatus');
        try {
          await navigator.clipboard.writeText(b.dataset.copy);
          out.textContent = ' ' + T('Kode disalin.', 'Code copied.', 'تم نسخ الرمز.');
        } catch {
          out.textContent = ' ' + b.dataset.copy;
        }
      }),
  );
  if ($('applyPromo'))
    $('applyPromo').onclick = () => {
      promo = $('promoInput').value.trim().toUpperCase();
      render(true);
    };
  if ($('simulatePay'))
    $('simulatePay').onclick = () => {
      payState = $('paymentState').value;
      location.hash = '/booking/' + $('simulatePay').dataset.id + '/status';
    };
  if ($('partnerForm'))
    $('partnerForm').onsubmit = e => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(e.target));
      leads.push({...values, status: 'new', pic: '', notes: '', created: new Date().toISOString()});
      localStorage.setItem('ubu-demo-leads', JSON.stringify(leads));
      $('partnerStatus').className = 'status wide';
      $('partnerStatus').textContent = T(
        'Pengajuan demo tersimpan di browser ini. Lihat di Demo CMS → Prospek.',
        'Demo enquiry saved in this browser. View it in CMS demo → Leads.',
        'حُفظ الطلب التجريبي في هذا المتصفح. اعرضه في إدارة المحتوى ← العملاء المحتملون.',
      );
      e.target.reset();
    };
  document.querySelectorAll('[data-toggle]').forEach(
    b =>
      (b.onclick = () => {
        const id = b.dataset.toggle;
        hidden = hidden.includes(id) ? hidden.filter(x => x !== id) : [...hidden, id];
        localStorage.setItem('ubu-hidden', JSON.stringify(hidden));
        render(true);
      }),
  );
  document.querySelectorAll('[data-lead]').forEach(
    e =>
      (e.onchange = () => {
        leads[+e.dataset.lead][e.dataset.field] = e.value;
        localStorage.setItem('ubu-demo-leads', JSON.stringify(leads));
      }),
  );
  if ($('clearLeads'))
    $('clearLeads').onclick = () => {
      leads = [];
      localStorage.removeItem('ubu-demo-leads');
      render(true);
    };
  if ($('exportLeads'))
    $('exportLeads').onclick = () => {
      const fields = [
        'name',
        'email',
        'phone',
        'location',
        'type',
        'rooms',
        'message',
        'status',
        'pic',
        'notes',
        'created',
      ];
      const safe = v =>
        '"' +
        String(v ?? '')
          .replace(/^[=+@-]/, "'$&")
          .replace(/"/g, '""') +
        '"';
      const csv =
        '\ufeff' +
        [fields.join(','), ...leads.map(x => fields.map(k => safe(x[k])).join(','))].join('\r\n');
      const u = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
      const a = document.createElement('a');
      a.href = u;
      a.download = 'Ubu_Demo_Leads.csv';
      a.click();
      setTimeout(() => URL.revokeObjectURL(u), 1000);
    };
}
$('closeModal').onclick = () => $('modal').close();
$('modal').addEventListener('click', e => {
  if (e.target === $('modal')) $('modal').close();
});
window.addEventListener('hashchange', () => {
  // In-page anchors such as #main are not routes.
  if (location.hash.startsWith('#/')) render();
});
window.addEventListener('popstate', () => render());
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('a');
  if (
    !a ||
    e.defaultPrevented ||
    e.button !== 0 ||
    e.metaKey ||
    e.ctrlKey ||
    e.shiftKey ||
    e.altKey
  )
    return;
  if (a.target === '_blank' || a.hasAttribute('download')) return;
  const href = a.getAttribute('href');
  if (!clientRoute(href)) return;
  e.preventDefault();
  history.pushState(null, '', href);
  render();
});
window.addEventListener('keydown', e => {
  if (e.key === 'Escape') document.querySelectorAll('#nav details').forEach(d => (d.open = false));
});
