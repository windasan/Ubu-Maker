// Lightweight enhancements shared by the public catalog. No SDKs or map embeds.
const previousHeader = header,
  previousFooter = footer;
header = function () {
  return previousHeader().replace(
    '</nav>',
    '<a class="makerlink" href="/ubu-maker">Ubu Maker</a></nav>',
  );
};
footer = function () {
  return previousFooter().replace(/<div class="floatbar">[\s\S]*?<\/div>$/, '');
};
const previousStory = story;
story = function (p) {
  return ['nara', 'donolayan', 'lemme', 'gito-gati'].includes(p.id)
    ? previousStory(p)
    : esc(p.story);
};
const photo = p =>
  p.image
    ? `<img src="${esc(villaImageUrl(p.image))}" alt="${esc(p.name)}" width="640" height="420" loading="lazy" decoding="async">`
    : `<div class="photo-pending"><span>${esc(p.brand)}</span><small>${T('Foto menunggu verifikasi', 'Photo pending verification', 'الصورة قيد التحقق')}</small></div>`;
const capacity = p => `${p.rooms ?? '—'} ${L('rooms')} · ${p.guests ?? '—'} ${L('guests')}`;
card = function (p) {
  return `<article class="card" data-villa-id="${esc(p.id)}"><a href="${villaPath(p)}">${photo(p)}</a><div class="cardbody"><div class="cardtop"><span>${esc(p.brand)}</span><span>${esc(p.location)}</span></div><h3><a href="${villaPath(p)}">${esc(p.name)}</a></h3><p>${capacity(p)}</p><div class="cardbottom"><a href="${villaPath(p)}">${L('detail')}</a></div></div></article>`;
};
filtered = function () {
  return properties.filter(
    p =>
      p.reviewStatus !== 'inactive' &&
      !hidden.includes(p.id) &&
      (filters.brand === 'all' || p.brand === filters.brand) &&
      (filters.location === 'all' || p.location === filters.location) &&
      (p.guests == null || p.guests >= +filters.guests) &&
      (p.rooms == null || p.rooms >= +filters.rooms) &&
      (filters.theme === 'all' ||
        p.theme === filters.theme ||
        (filters.theme === 'Private pool' && p.pool)) &&
      (filters.price === 'all' || (p.price != null && p.price <= +filters.price)) &&
      (filters.pool === 'all' || p.pool),
  );
};
const oldLegal = legal;
legal = function (sub) {
  return (
    oldLegal(sub) +
    (sub === 'privacy'
      ? '<section class="wrap reading"><h2>Ubu Maker & Ask Ubu</h2><p>Data registrasi pegawai dan keluarga disimpan untuk administrasi HR. Akses dibatasi ke akun sendiri dan admin berwenang. Password disimpan sebagai hash, tidak dapat ditampilkan kembali. Hubungi HR untuk koreksi atau permintaan penghapusan sesuai kebutuhan administrasi. Pertanyaan Ask Ubu dikirim ke layanan OpenAI untuk menghasilkan jawaban; jangan masukkan data HR atau rahasia. Riwayat chat pada halaman ini tidak disimpan sebagai catatan HR. PWA tidak menyimpan data HR untuk akses offline.</p></section>'
      : '')
  );
};
const previousDetail = detail;
function stayPanel(p) {
  const {'Booking langsung': direct, ...platforms} = p.ota || {};
  const button = (label, url, primary = false) =>
    `<a class="btn ${primary ? '' : 'outline'}" href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`;
  const message = 'Halo Ubu, saya ingin memesan ' + p.name + '. Tanggal: … Jumlah tamu: …';
  return `<aside class="bookingpanel"><h2>${T('Rencanakan menginap', 'Plan your stay', 'خطط لإقامتك')}</h2>
 ${direct ? button(T('Booking langsung', 'Direct booking', 'الحجز المباشر'), direct, true) : ''}
 ${
   Object.keys(platforms).length
     ? `<h3>${T('Pesan melalui platform', 'Book through a platform', 'احجز عبر منصة')}</h3>${Object.entries(
         platforms,
       )
         .map(([name, url]) => button(name, url))
         .join('')}`
     : ''
 }
 <small>${T('Harga dan ketersediaan mengikuti platform yang dipilih.', 'Check dates and prices on your chosen platform.', 'تحقق من الأسعار والتوافر على المنصة المختارة.')}</small>
 ${button('WhatsApp Ubu', 'https://wa.me/6282320003297?text=' + encodeURIComponent(message))}</aside>`;
}
detail = function (id) {
  if (id === 'city-hotel') return results();
  const p = properties.find(x => x.id === id);
  if (!p || p.reviewStatus === 'inactive') return missing();
  return (
    title(p.brand, esc(p.name), esc(p.location) + ', Yogyakarta') +
    `<section class="wrap"><div class="contentcols"><div><div class="gallery single">${photo(p)}</div><p>${story(p)}</p><h2>${T('Konfigurasi villa', 'Villa configuration', 'تفاصيل الفيلا')}</h2><p>${capacity(p)}${p.bathrooms ? ' · ' + p.bathrooms + ' ' + T('kamar mandi', 'bathrooms', 'حمامات') : ''}</p>${p.address ? `<p>${esc(p.address)}</p>` : ''}<p>${esc(p.facilities)}</p><a class="btn outline" href="${esc(p.mapsUrl || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.name + ' Yogyakarta'))}" target="_blank" rel="noopener">Google Maps</a></div>${stayPanel(p)}</div></section>`
  );
};

filters.type = 'villa';
filters.price = 'all';
searchForm = function () {
  return oldSearchForm();
};
const liveResults = oldResults;
results = function () {
  filters.type = 'villa';
  filters.price = 'all';
  return liveResults()
    .replace('margin-top:75px', 'margin-top:24px')
    .replace(/<label>[^<]*<select id="priceFilter">[\s\S]*?<\/select><\/label>/, '');
};
const portalHome = home;
home = function () {
  return portalHome()
    .replace(/<section class="portalpromos">[\s\S]*?<\/section>/, '')
    .replace(/<div class="hotelspot">[\s\S]*?<\/div><\/section>/, '</div></section>')
    .replace(/<p class="muted">[^<]*<\/p>/, '');
};
booking = function (id) {
  return detail(id);
};
review = cms = function () {
  return (
    title('Ubu Maker', 'Ubu Maker') +
    '<section class="wrap"><a class="btn" href="/ubu-maker">Masuk Ubu Maker</a></section>'
  );
};
const previousOffers = offers;
offers = function (sub) {
  // The landing replaces the plain offers page; new guests and stay offers
  // keep their own page so no two addresses show the same content.
  if (sub) return previousOffers(sub);
  return (
    title(
      L('offer'),
      T('Penawaran untuk perjalanan Anda', 'Offers for your stay', 'عروض لإقامتك'),
    ) +
    `<section class="wrap reading"><p>${T('Hubungi tim Ubu untuk penawaran sesuai tanggal, durasi menginap dan pilihan villa Anda. Harga akhir mengikuti konfirmasi reservasi.', 'Contact Ubu for offers based on your dates, length of stay and villa choice. Final pricing follows your reservation confirmation.', 'تواصل مع أوبو للعروض حسب التواريخ ومدة الإقامة والفيلا. السعر النهائي حسب تأكيد الحجز.')}</p><a class="btn" href="https://wa.me/6282320003297" target="_blank" rel="noopener">WhatsApp Ubu</a></section>`
  );
};
const previousHelp = help;
help = function (sub) {
  // The landing replaces the plain help page; the contact page keeps its own
  // content so no two addresses show the same thing.
  if (sub) return previousHelp(sub);
  return (
    title(
      T('Bantuan reservasi', 'Reservation help', 'مساعدة الحجز'),
      T('Mari rencanakan perjalanan Anda.', 'Let’s plan your stay.', 'لنخطط لإقامتك.'),
    ) +
    `<section class="wrap reading"><h2>${T('Bagaimana cara memesan?', 'How do I book?', 'كيف أحجز؟')}</h2><p>${T('Pilih villa, tanggal dan jumlah tamu. Hubungi tim reservasi melalui WhatsApp atau buka tautan platform pada halaman villa. Selesaikan pembayaran melalui kanal yang dikonfirmasi tim atau platform tersebut.', 'Choose a villa, dates and guest count. Contact reservations via WhatsApp or open a platform link on the villa page. Complete payment through the channel confirmed by the team or that platform.', 'اختر الفيلا والتواريخ وعدد الضيوف وتواصل عبر واتساب أو رابط منصة الحجز في صفحة الفيلا. أكمل الدفع عبر القناة المؤكدة من الفريق أو المنصة.')}</p><h2>${T('Perubahan dan pembatalan', 'Changes and cancellations', 'التعديل والإلغاء')}</h2><p>${T('Ketentuan mengikuti reservasi Anda. Hubungi kanal tempat Anda memesan dengan nomor booking.', 'Terms follow your reservation. Contact the channel where you booked with your booking reference.', 'تطبق شروط حجزك. تواصل مع قناة الحجز وأرسل رقم الحجز.')}</p><a class="btn" href="https://wa.me/6282320003297" target="_blank" rel="noopener">WhatsApp Ubu</a><p><a href="mailto:stay@ubuvilla.com">stay@ubuvilla.com</a></p></section>`
  );
};
legal = function (sub) {
  return (
    title(
      'Ubu Hospitality',
      sub === 'privacy'
        ? 'Privasi & data'
        : sub === 'cookies'
          ? 'Penyimpanan browser'
          : 'Informasi reservasi',
    ) +
    `<section class="wrap reading"><p>${sub === 'privacy' ? 'Data pegawai, keluarga, pasfoto dan rekaman suara pada Ubu Maker disimpan untuk administrasi HR. Akses dibatasi ke akun sendiri dan admin berwenang. Password disimpan sebagai hash. Hubungi HR untuk koreksi atau permintaan penghapusan data. Pertanyaan Ask Ubu dikirim ke OpenAI untuk menghasilkan jawaban; jangan masukkan data HR atau rahasia.' : sub === 'cookies' ? 'Website menyimpan pilihan bahasa dan pencarian pada browser. Cookie sesi digunakan untuk login Ubu Maker. PWA hanya menyimpan halaman offline dan ikon aplikasi, bukan data pegawai atau percakapan.' : 'Harga, ketersediaan, pembayaran, perubahan dan pembatalan mengikuti ketentuan yang dikonfirmasi pada kanal reservasi pilihan Anda. Hubungi tim sebelum pembayaran bila ada informasi yang belum jelas.'}</p><a href="mailto:stay@ubuvilla.com">stay@ubuvilla.com</a></section>`
  );
};
const originalPartnership = partnership;
partnership = function (sub) {
  if (sub !== 'apply') return originalPartnership(sub);
  return (
    title(
      L('partnership'),
      T('Mari kenali properti Anda.', 'Tell us about your property.', 'عرّفنا بعقارك.'),
    ) +
    `<section class="wrap reading"><p>${T('Kirim nama, lokasi dan informasi properti kepada tim Ubu untuk membicarakan kerja sama.', 'Send your name, location and property details to Ubu to discuss a partnership.', 'أرسل اسمك وموقع ومعلومات عقارك إلى فريق أوبو لمناقشة الشراكة.')}</p><a class="btn" href="https://wa.me/6282320003297?text=Halo%20Ubu%2C%20saya%20ingin%20membahas%20kerja%20sama%20properti" target="_blank" rel="noopener">WhatsApp Ubu</a></section>`
  );
};
// Editorial cards use native scrolling, with no carousel library or autoplay.
function spotlight() {
  const jogja = new Date(new Date().toLocaleString('en-US', {timeZone: 'Asia/Jakarta'}));
  const month = new Date(
    jogja.getFullYear(),
    jogja.getMonth() +
      (jogja.getDate() === new Date(jogja.getFullYear(), jogja.getMonth() + 1, 0).getDate()
        ? 1
        : 0),
    1,
  );
  const label = month.toLocaleDateString(lang, {month: 'long', year: 'numeric'});
  const agenda =
    month.getFullYear() === 2026 && month.getMonth() === 10
      ? 'https://visitingjogja.jogjaprov.go.id/44937/calendar-of-events-november-2026/'
      : 'https://visitingjogja.jogjaprov.go.id/event-agenda-pariwisata-jogja/calendar-of-event/';
  const photos = [
    'https://upload.wikimedia.org/wikipedia/commons/thumb/d/de/Tugu_Yogyakarta.JPG/1280px-Tugu_Yogyakarta.JPG',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d8/Malioboro_1.jpg/1280px-Malioboro_1.jpg',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3b/Prambanan_on_June_2023.jpg/1280px-Prambanan_on_June_2023.jpg',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8f/Pantai_di_D.I._Yogyakarta.jpg/1280px-Pantai_di_D.I._Yogyakarta.jpg',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3a/Gedung_Agung_Yogyakarta.jpg/1280px-Gedung_Agung_Yogyakarta.jpg',
  ];
  const slides = [
    [
      photos[0],
      'UBU VILLA',
      T('Menginap di Jogja', 'Stay in Yogyakarta', 'إقامة في يوجياكارتا'),
      T(
        'Pilih villa untuk tanggal perjalanan Anda.',
        'Find a villa for your travel dates.',
        'اختر فيلا لتواريخ رحلتك.',
      ),
      '/villas',
      L('search'),
    ],
    [
      photos[1],
      label,
      T('Agenda Jogja', 'What’s on in Jogja', 'فعاليات يوجياكارتا'),
      T(
        'Temukan jadwal kegiatan dari Dinas Pariwisata DIY.',
        'Explore the official Yogyakarta events calendar.',
        'استكشف تقويم السياحة الرسمي.',
      ),
      agenda,
      T('Lihat agenda', 'Explore events', 'عرض الفعاليات'),
    ],
    [
      photos[2],
      'PRAMBANAN',
      T('Menyusuri pelataran candi', 'Walk the temple grounds', 'جولة في ساحات المعابد'),
      T(
        'Kenali Prambanan sebelum berangkat.',
        'Get to know Prambanan before your visit.',
        'تعرّف على برامبانان قبل زيارتك.',
      ),
      '/blog/cerita-prambanan',
      T('Baca cerita', 'Read the story', 'اقرأ القصة'),
    ],
    [
      photos[3],
      T('PANTAI SELATAN', 'SOUTH COAST', 'الساحل الجنوبي'),
      T('Sehari di pesisir Jogja', 'A day by the sea', 'يوم على ساحل يوجياكارتا'),
      T(
        'Susun perjalanan keluarga dari villa.',
        'Plan a family outing from your villa.',
        'خطّط لرحلة عائلية من الفيلا.',
      ),
      '/blog/wisata-keluarga-jogja',
      T('Ide perjalanan', 'Trip ideas', 'أفكار للرحلة'),
    ],
    [
      photos[4],
      'YOGYAKARTA',
      T('Jalan pagi di pusat kota', 'A morning in the city', 'صباح في وسط المدينة'),
      T(
        'Jelajahi kawasan bersejarah di sekitar Gedung Agung.',
        'Explore the historic streets around Gedung Agung.',
        'تجول في المنطقة التاريخية حول غيدونغ أغونغ.',
      ),
      '/blog',
      T('Jelajahi Jogja', 'Explore Jogja', 'استكشف يوجياكارتا'),
    ],
  ];
  return `<section class="spotlight wrap" aria-label="${T('Inspirasi liburan', 'Holiday inspiration', 'إلهام الرحلات')}"><div class="spot-track" id="spot-track" tabindex="0">${slides.map((s, i) => `<article class="spot-slide"><img src="${s[0]}" alt="${esc(s[2])}" width="1400" height="700" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async"><div class="spot-copy"><small>${s[1]}</small><h2>${s[2]}</h2><p>${s[3]}</p><a href="${s[4]}" >${s[5]}</a></div></article>`).join('')}</div><div class="spot-controls"><span>${T('Geser untuk inspirasi lainnya', 'Swipe for more inspiration', 'اسحب للمزيد')}</span><div>${slides.map((s, i) => `<button type="button" data-slide="${i}" aria-label="${T('Slide', 'Slide', 'شريحة')} ${i + 1}">${i + 1}</button>`).join('')}</div></div></section>`;
}
const compactHome = home;
home = function () {
  return (
    spotlight() +
    compactHome()
      .replace('<span class="eyebrow">UBU HOSPITALITY · YOGYAKARTA</span>', '')
      .replace(/<p class="note">Services listed[\s\S]*?<\/p>/, '')
  );
};
brandCards = function () {
  return `<div class="brandgrid">${[
    [
      'Ubu Villa',
      'ubu-villa',
      '/icons/icon-192.png',
      T(
        'Villa tematik untuk momen bersama orang tersayang.',
        'Thematic villas for time with your favourite people.',
        'فلل مميزة للحظات مع أحبائك.',
      ),
    ],
    [
      'Buruj Villa',
      'buruj-villa',
      '/assets/buruj-logo.jpg',
      T(
        'Villa berkonsep syariah, nyaman untuk berkumpul.',
        'Sharia-oriented villas, made for gathering.',
        'فلل بمفهوم شرعي للقاءات مريحة.',
      ),
    ],
  ]
    .map(
      ([name, path, logo, desc]) =>
        `<article class="brand"><div class="brand-lockup"><img src="${logo}" alt="" width="56" height="56" loading="lazy"><h3>${name}</h3></div><p>${desc}</p>${link('brand/' + path, T('Jelajahi villa', 'Explore villas', 'استكشف الفلل'))}</article>`,
    )
    .join('')}</div>`;
};
extraCards = function () {
  return `<div class="extrasgrid">${extras()
    .map(
      (x, i) =>
        `<article class="extra"><img class="service-photo" src="/assets/service-${['photo', 'car', 'bbq'][i]}.webp" alt="${x.name}" width="320" height="240" loading="lazy" decoding="async"><div><h3>${x.name}</h3><p>${x.desc}</p>${link('help/contact', T('Tanya paket', 'Enquire', 'استفسر'))}</div></article>`,
    )
    .join('')}</div>`;
};
footer = function () {
  return `<footer class="compact-footer"><div class="wrap"><div class="footer-top"><a class="footer-brand" href="/"><img src="/icons/icon-192.png" width="42" height="42" alt=""><strong>Ubu Hospitality</strong></a><div class="footer-social"><a href="https://www.instagram.com/ubuvilla/" target="_blank" rel="noopener">@ubuvilla</a><a href="https://www.instagram.com/burujvilla/" target="_blank" rel="noopener">@burujvilla</a></div></div><nav class="footer-links" aria-label="Footer">${link('search/ubu', 'Ubu Villa')}${link('search/buruj', 'Buruj Villa')}${link('experience', L('experience'))}${link('blog', 'Blog')}${link('about', L('about'))}${link('partnership', L('partnership'))}${link('help', T('Bantuan', 'Help', 'مساعدة'))}<a href="/ubu-maker">Ubu Maker</a></nav><div class="footer-contact"><span>Yogyakarta, Indonesia</span><a href="https://wa.me/6282320003297" target="_blank" rel="noopener">WhatsApp</a><a href="mailto:stay@ubuvilla.com">stay@ubuvilla.com</a></div><div class="footer-bottom"><small>© 2026 PT UBU VILLA INDONESIA</small><div>${link('legal/privacy', T('Privasi', 'Privacy', 'الخصوصية'))}${link('legal/terms', T('Ketentuan', 'Terms', 'الشروط'))}${link('legal/cookies', 'Cookies')}${link('sitemap', 'Sitemap')}</div></div></div></footer>`;
};
function villaGallery(p) {
  const photos = p.gallery?.length ? p.gallery : [{image: p.image, alt: p.name}];
  return `<div class="villa-gallery" aria-label="${esc(p.name)}">${photos.map((x, i) => `<a href="${esc(villaImageUrl(x.image))}" target="_blank" rel="noopener" class="gallery-shot"><img src="${esc(villaImageUrl(x.image))}" alt="${esc(p.name)} · ${T('Foto', 'Photo', 'صورة')} ${i + 1}" width="1200" height="800" decoding="async" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}><span>${i + 1} / ${photos.length}</span></a>`).join('')}</div>`;
}
const galleryDetail = detail;
detail = function (id) {
  const p = properties.find(x => x.id === id);
  const page = galleryDetail(id);
  return p ? page.replace(/<div class="gallery single">[\s\S]*?<\/div>/, villaGallery(p)) : page;
};
const editorialBind = bind;
bind = function () {
  editorialBind();
  document.querySelectorAll('[data-slide]').forEach(
    b =>
      (b.onclick = () => {
        const track = document.getElementById('spot-track');
        const slide = track?.children[+b.dataset.slide];
        if (slide)
          track.scrollTo({
            left: slide.offsetLeft,
            behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
          });
      }),
  );
};

const publicRender = render;
render = function (keep) {
  publicRender(keep);
  if (typeof document.querySelector === 'function') {
    document.querySelectorAll('img').forEach(i => {
      i.decoding = 'async';
      if (!i.width) i.setAttribute('width', '640');
    });
    if (/^\/(ubuvilla|burujvilla)\//.test(location.pathname)) {
      const p = properties.find(x => villaPath(x) === location.pathname);
      if (p) document.title = p.name + ' | Ubu Hospitality';
    }
  }
};
if (
  typeof window !== 'undefined' &&
  typeof document.createElement === 'function' &&
  document.body
) {
  const fab = document.createElement('button');
  fab.className = 'ubu-chat-launch';
  fab.id = 'ask-ubu';
  fab.setAttribute('aria-label', 'Ask Ubu — AI & WhatsApp');
  fab.textContent = '☏ Ask Ubu';
  fab.onclick = () => {
    if (window.openUbuChat) return window.openUbuChat();
    fab.disabled = true;
    const s = document.createElement('script');
    s.src = '/chat.js';
    s.onload = () => {
      fab.disabled = false;
      window.openUbuChat();
    };
    s.onerror = () => {
      fab.disabled = false;
      window.location.href = 'https://wa.me/6282320003297';
    };
    document.body.append(s);
  };
  document.body.append(fab);
  fetch('/api/catalog')
    .then(r => r.json())
    .then(x => {
      for (const r of x.reviews || []) {
        const p = properties.find(p => p.id === r.id);
        if (p) p.reviewStatus = r.status;
      }
      hidden = [
        ...new Set([
          ...hidden,
          ...properties.filter(p => p.reviewStatus === 'inactive').map(p => p.id),
        ]),
      ];
      render(true);
    })
    .catch(() => {});
}
render();
