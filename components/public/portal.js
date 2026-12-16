// Booking portal presentation; hotel inventory is deliberately fictional.
const oldHeader = header,
  oldResults = results,
  oldBind = bind,
  oldBooking = booking,
  oldDetail = detail;
labels.search = () => T('Cari penginapan', 'Search stays', 'ابحث عن إقامة');
const hotelNotice = () =>
  T(
    'Hotel fiktif untuk simulasi. Belum tersedia untuk reservasi nyata.',
    'Fictional hotel for demonstration. Not available for real reservations.',
    'فندق خيالي للعرض التجريبي. غير متاح للحجز الفعلي.',
  );
const roomTypes = [
  {id: 'deluxe', name: 'Deluxe', price: 650000, capacity: 2},
  {id: 'family', name: 'Family Suite', price: 950000, capacity: 4},
];
let selectedRoom = sessionStorage.getItem('ubu-hotel-room') || 'deluxe',
  breakfast = sessionStorage.getItem('ubu-hotel-breakfast') === 'true',
  hotelPaid = false;
const room = () => roomTypes.find(x => x.id === selectedRoom) || roomTypes[0];
const hotelTotal = () =>
  (room().price * Number(filters.rooms) + (breakfast ? 75000 * Number(filters.guests) : 0)) *
  nights();
const extras = () => [
  {
    icon: '◉',
    name: T('Fotografi', 'Photography', 'التصوير'),
    desc: T(
      'Abadikan momen menginap bersama.',
      'Capture your time together.',
      'وثّق لحظات إقامتك معاً.',
    ),
  },
  {
    icon: '↗',
    name: T('Sewa mobil', 'Car rental', 'تأجير السيارات'),
    desc: T(
      'Jelajahi Jogja dengan lebih leluasa.',
      'Discover more of Yogyakarta.',
      'اكتشف المزيد من يوجياكارتا.',
    ),
  },
  {
    icon: '♨',
    name: T('Paket BBQ', 'BBQ package', 'باقة الشواء'),
    desc: T(
      'Waktu berkumpul terasa lebih istimewa.',
      'Make gathering together special.',
      'اجعل اللقاء أكثر تميزاً.',
    ),
  },
];
header = function () {
  return oldHeader()
    .replace('PROTOTIPE v2', 'PROTOTIPE')
    .replace('PROTOTYPE v2', 'PROTOTYPE')
    .replace('تجريبي v2', 'تجريبي');
};
const oldSearchForm = searchForm;
searchForm = function () {
  return (
    filters.type === 'hotel' ? oldSearchForm().replaceAll('tab active', 'tab') : oldSearchForm()
  )
    .replace(
      '<div class="tabs">',
      '<div class="tabs"><button class="tab ' +
        (filters.type === 'hotel' ? 'active' : '') +
        '" type="button" data-product="hotel">▥ ' +
        T('Hotel', 'Hotels', 'الفنادق') +
        '</button>',
    )
    .replace(/<span class="note">[^<]*<\/span>/, '')
    .replace('Semua Villa', 'Semua villa')
    .replace('value="all">', 'value="all">')
    .replace(
      '<option ' + (filters.location === 'Sleman' ? 'selected' : '') + '>Sleman</option>',
      '<option ' +
        (filters.location === 'Sleman' ? 'selected' : '') +
        '>Sleman</option><option ' +
        (filters.location === 'Yogyakarta' ? 'selected' : '') +
        '>Yogyakarta</option>',
    );
};
function extraCards() {
  return `<div class="extrasgrid">${extras()
    .map(
      x =>
        `<article class="extra"><span class="extraicon">${x.icon}</span><div><h3>${x.name}</h3><p>${x.desc}</p>${link('help/contact', T('Tanya paket', 'Enquire', 'استفسر'))}</div></article>`,
    )
    .join('')}</div>`;
}
function hotelCard() {
  return `<article class="hotelcard"><div class="hotelart"><span>UBU<br><b>CITY HOTEL</b></span><small>${T('ILUSTRASI KONSEP', 'CONCEPT ILLUSTRATION', 'رسم توضيحي للمفهوم')}</small></div><div><span class="badge">${L('demo')}</span><h3>Ubu City Hotel Jogja</h3><p>Yogyakarta · ${T('Konsep hotel perkotaan', 'Urban hotel concept', 'مفهوم فندق حضري')}</p><p>${hotelNotice()}</p><strong>${money(650000)}</strong><p class="note">${T('/ kamar / malam · simulasi', '/ room / night · simulated', '/ غرفة / ليلة · تجريبي')}</p>${btn('stay/city-hotel', T('Pilih kamar', 'Choose a room', 'اختر غرفة'))}</div></article>`;
}
home = function () {
  return `<div class="portalhero"><div class="wrap"><div class="portalheading"><span class="eyebrow">UBU HOSPITALITY · YOGYAKARTA</span><h1>${T('Jogja menunggu.<br>Mau menginap di mana?', 'Yogyakarta is calling.<br>Where will you stay?', 'يوجياكارتا بانتظارك.<br>أين ترغب في الإقامة؟')}</h1><p>${T('Villa pilihan, pengalaman berkesan, dalam satu tempat.', 'Thoughtful stays and memorable experiences, in one place.', 'إقامات مميزة وتجارب لا تُنسى، في مكان واحد.')}</p></div>${searchForm()}</div></div><section class="portalpromos"><div class="wrap"><div class="row"><h2>${T('Lebih banyak alasan untuk liburan', 'More reasons to take a break', 'أسباب أكثر لقضاء إجازة')}</h2>${link('offers', T('Semua promo', 'All offers', 'كل العروض'))}</div><div class="promogrid"><a href="/offers/new" class="promotile"><small>${T('PROMO SIMULASI', 'DEMO OFFER', 'عرض تجريبي')}</small><h3>${T('Halo, tamu baru!', 'Hello, new guest!', 'مرحباً بالضيف الجديد!')}</h3><p>${T('Diskon 10% hingga Rp100 ribu', '10% off, up to Rp100,000', 'خصم ١٠٪ حتى ١٠٠٬٠٠٠ روبية')}</p><b>UBUFIRST</b></a><a href="/search/ubu" class="promotile photo"><small>UBU VILLA</small><h3>${T('Satu villa.<br>Semua cerita.', 'One villa.<br>So many memories.', 'فيلا واحدة.<br>ذكريات كثيرة.')}</h3><b>${T('Jelajahi villa', 'Explore villas', 'استكشف الفلل')}</b></a><a href="#/search/hotel" class="promotile peach"><small>${T('COBA KONSEPNYA', 'TRY THE CONCEPT', 'جرّب المفهوم')}</small><h3>${T('Selanjutnya:<br>hotel di Jogja', 'Coming concept:<br>a Jogja hotel', 'المفهوم القادم:<br>فندق في يوجياكارتا')}</h3><b>${T('Booking hotel simulasi', 'Try hotel booking', 'جرّب حجز الفندق')}</b></a></div></div></section><section><div class="wrap"><div class="row"><div><h2>${T('Temukan villa untuk cerita Anda', 'Find your kind of villa', 'اعثر على الفيلا المناسبة لك')}</h2><p class="muted">${T('Foto properti dari katalog resmi Ubu Villa.', 'Property photos from the official Ubu Villa catalog.', 'صور العقارات من كتالوج أوبو فيلا الرسمي.')}</p></div>${link('search/ubu', T('Lihat semua', 'View all', 'عرض الكل'))}</div><div class="chips">${[
    ['all', L('all')],
    ['Keluarga', T('Keluarga', 'Family', 'العائلة')],
    ['Honeymoon', T('Untuk berdua', 'For two', 'لشخصين')],
    ['Private pool', L('pool')],
  ]
    .map(([v, n]) => `<button class="chip" data-theme="${v}">${n}</button>`)
    .join('')}</div><div class="grid portalproperties">${properties
    .filter(p => !hidden.includes(p.id))
    .map(card)
    .join(
      '',
    )}</div><p class="note">${note()}</p></div></section><section class="subtle"><div class="wrap"><div class="row"><h2>${T('Lengkapi pengalaman menginap', 'Make more of your stay', 'أضف المزيد إلى إقامتك')}</h2>${link('experience', T('Lihat pengalaman', 'Explore experiences', 'استكشف التجارب'))}</div>${extraCards()}<p class="note">${T('Layanan tercantum di ubuvilla.com. Harga dan ketersediaan dikonfirmasi oleh tim Ubu.', 'Services listed on ubuvilla.com. Confirm prices and availability with the Ubu team.', 'الخدمات مدرجة على ubuvilla.com. يرجى تأكيد الأسعار والتوفر مع فريق أوبو.')}</p></div></section><section><div class="wrap"><h2>${T('Satu keluarga, beragam cara menginap', 'One family, different ways to stay', 'عائلة واحدة وطرق متنوعة للإقامة')}</h2>${brandCards()}<div class="hotelspot">${hotelCard()}</div></div></section><section class="subtle"><div class="wrap"><div class="row"><h2>${T('Inspirasi untuk perjalanan berikutnya', 'Ideas for your next trip', 'أفكار لرحلتك القادمة')}</h2>${link('blog', T('Semua artikel', 'All stories', 'جميع المقالات'))}</div>${articles()}</div></section><section class="wrap"><div class="partnerbanner"><div><h2>${T('Punya properti di Jogja?', 'Own a property in Jogja?', 'هل تملك عقاراً في يوجياكارتا؟')}</h2><p>${T('Bertumbuh bersama Ubu Hospitality.', 'Grow with Ubu Hospitality.', 'تطوّر مع أوبو هوسبيتاليتي.')}</p></div>${btn('partnership', T('Mari bekerja sama', 'Partner with us', 'شاركنا'))}</div></section>`;
};
results = function () {
  if (filters.type !== 'hotel') return oldResults();
  const match =
    (filters.location === 'all' || filters.location === 'Yogyakarta') &&
    +filters.guests <= 4 * +filters.rooms;
  return (
    title(
      'Hotel',
      T('Hotel di Yogyakarta', 'Hotels in Yogyakarta', 'فنادق في يوجياكارتا'),
      hotelNotice(),
    ) +
    `<section class="wrap hotelresults">${searchForm()}<p>${match ? '1' : '0'} ${T('hotel simulasi sesuai pencarian', 'demo hotels match your search', 'فنادق تجريبية تطابق البحث')}</p>${match ? hotelCard() : `<div class="empty">${T('Ubah lokasi ke Yogyakarta atau tambah jumlah kamar.', 'Select Yogyakarta or add more rooms.', 'اختر يوجياكارتا أو أضف غرفاً أخرى.')}</div>`}</section>`
  );
};
const previousExperience = experience;
experience = function (sub) {
  // The landing replaces the plain experience page; extras, events and local
  // keep their own page so no two addresses show the same content.
  if (sub) return previousExperience(sub);
  return (
    title(
      L('experience'),
      T('Liburan lebih lengkap.', 'A fuller holiday.', 'إجازة متكاملة.'),
      T(
        'Pilihan layanan dari website Ubu Villa.',
        'Services from the Ubu Villa website.',
        'خدمات من موقع أوبو فيلا.',
      ),
    ) +
    `<section class="wrap">${extraCards()}<p class="notice">${T('Fotografi, sewa mobil dan BBQ tercantum dalam Special Packages Ubu Villa. Paket, jadwal dan harga perlu dikonfirmasi.', 'Photography, car rental and BBQ appear in Ubu Villa’s Special Packages. Confirm packages, schedules and prices.', 'التصوير وتأجير السيارات والشواء مدرجة ضمن باقات أوبو فيلا. يرجى تأكيد الباقات والمواعيد والأسعار.')}</p><a href="https://ubuvilla.com/" target="_blank" rel="noopener">ubuvilla.com</a></section>`
  );
};
detail = function (id) {
  if (id !== 'city-hotel') return oldDetail(id);
  return (
    title('Hotel · ' + L('demo'), 'Ubu City Hotel Jogja', hotelNotice()) +
    `<section class="wrap">${hotelCard()}<h2>${T('Pilih tipe kamar', 'Choose your room', 'اختر نوع الغرفة')}</h2><div class="roomgrid">${roomTypes.map(r => `<article class="roomcard"><span class="badge">${L('demo')}</span><h3>${r.name}</h3><p>${r.capacity} ${T('tamu per kamar', 'guests per room', 'ضيوف لكل غرفة')} · Wi-Fi · ${T('Kamar mandi pribadi', 'Private bathroom', 'حمام خاص')}</p><strong>${money(r.price)}</strong><p class="note">${T('/ kamar / malam · harga simulasi', '/ room / night · simulated rate', '/ غرفة / ليلة · سعر تجريبي')}</p><button class="btn" data-room="${r.id}">${T('Pesan tipe ini', 'Book this room', 'احجز هذه الغرفة')}</button></article>`).join('')}</div></section>`
  );
};
booking = function (id, step) {
  if (id !== 'city-hotel') return oldBooking(id, step);
  let content;
  const valid =
    Number.isFinite(nights()) &&
    nights() > 0 &&
    Number(filters.rooms) >= 1 &&
    Number(filters.rooms) <= 4 &&
    Number(filters.guests) >= 1 &&
    Number(filters.guests) <= room().capacity * Number(filters.rooms);
  if (!valid)
    content = `<h2>${T('Periksa tanggal dan kapasitas kamar', 'Check dates and room capacity', 'تحقق من التواريخ وسعة الغرف')}</h2><p>${room().capacity} ${T('tamu per kamar. Tambah kamar atau pilih Family Suite.', 'guests per room. Add rooms or choose the Family Suite.', 'ضيوف لكل غرفة. أضف غرفاً أو اختر الجناح العائلي.')}</p>${btn('search/hotel', T('Ubah pencarian', 'Change search', 'تعديل البحث'))} ${btn('stay/city-hotel', T('Pilih tipe kamar', 'Choose room type', 'اختر نوع الغرفة'))}`;
  else if (step === 'status')
    content = `<h2>${hotelPaid ? T('Simulasi selesai', 'Demo complete', 'اكتمل العرض التجريبي') : T('Belum ada pembayaran simulasi', 'No simulated payment yet', 'لا توجد عملية دفع تجريبية بعد')}</h2><p>${T('Tidak ada uang ditagih atau reservasi nyata dibuat.', 'No money was charged and no real reservation was created.', 'لم تُخصم أموال ولم يُنشأ حجز فعلي.')}</p>${btn('search/hotel', T('Cari lagi', 'Search again', 'ابحث مجدداً'))}`;
  else
    content = `<h2>Ubu City Hotel Jogja · ${room().name}</h2><p>${esc(filters.in)} → ${esc(filters.out)} · ${nights()} ${T('malam', 'nights', 'ليالٍ')}</p><p>${filters.rooms} ${T('kamar', 'rooms', 'غرف')} · ${filters.guests} ${L('guests')}</p><label class="breakfast"><input type="checkbox" id="breakfast" ${breakfast ? 'checked' : ''}>${T('Tambah sarapan — Rp75.000 / tamu / malam (simulasi)', 'Add breakfast — Rp75,000 / guest / night (demo)', 'إضافة الإفطار — ٧٥٬٠٠٠ روبية لكل ضيف لكل ليلة (تجريبي)')}</label><div class="summary"><p>${money(room().price)} × ${filters.rooms} ${T('kamar', 'rooms', 'غرف')} × ${nights()} ${T('malam', 'nights', 'ليالٍ')}</p>${breakfast ? `<p>${T('Sarapan', 'Breakfast', 'الإفطار')}: ${money(75000 * +filters.guests * nights())}</p>` : ''}<h3>${money(hotelTotal())}</h3><p class="note">${T('Total simulasi. Pajak dan biaya final belum ditetapkan.', 'Demo total. Final taxes and fees are not set.', 'إجمالي تجريبي. لم تُحدد الضرائب والرسوم النهائية.')}</p></div><p>${step === 'pay' ? `<button class="btn" id="hotelPay">${T('Simulasikan pembayaran berhasil', 'Simulate successful payment', 'محاكاة دفع ناجح')}</button>` : btn('booking/city-hotel/pay', T('Lanjut ke pembayaran demo', 'Continue to demo payment', 'المتابعة للدفع التجريبي'))}</p>${link('search/hotel', T('Ubah tanggal / jumlah kamar', 'Change dates / room count', 'تعديل التواريخ أو عدد الغرف'))}`;
  return (
    title(
      L('booking'),
      T('Booking hotel · Simulasi', 'Hotel booking · Demo', 'حجز الفندق · تجريبي'),
      hotelNotice(),
    ) + `<section class="wrap reading">${content}</section>`
  );
};
bind = function () {
  oldBind();
  document.querySelectorAll('[data-product]').forEach(
    b =>
      (b.onclick = () => {
        readSearch();
        filters.type = 'hotel';
        filters.brand = 'all';
        filters.theme = 'all';
        saveFilters();
        goSearch();
      }),
  );
  document.querySelectorAll('[data-brand]').forEach(
    b =>
      (b.onclick = () => {
        readSearch();
        filters.type = 'villa';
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
        filters.type = 'villa';
        filters.brand = 'all';
        filters.theme = b.dataset.theme;
        goSearch();
      }),
  );
  document.querySelectorAll('[data-room]').forEach(
    b =>
      (b.onclick = () => {
        selectedRoom = b.dataset.room;
        sessionStorage.setItem('ubu-hotel-room', selectedRoom);
        hotelPaid = false;
        location.hash = '/booking/city-hotel';
      }),
  );
  if ($('breakfast'))
    $('breakfast').onchange = e => {
      breakfast = e.target.checked;
      sessionStorage.setItem('ubu-hotel-breakfast', String(breakfast));
      render(true);
    };
  if ($('hotelPay'))
    $('hotelPay').onclick = () => {
      hotelPaid = true;
      location.hash = '/booking/city-hotel/status';
    };
};
