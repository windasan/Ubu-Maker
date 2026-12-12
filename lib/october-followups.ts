type Field = {
  label: string;
  type: string;
  choices?: string[];
  section?: string;
  row?: string;
  col?: string;
};
const short = (label: string): Field => ({label, type: 'text'}),
  long = (label: string): Field => ({label, type: 'paragraph'}),
  num = (label: string): Field => ({label, type: 'number'}),
  pct = (label: string): Field => ({label, type: 'percent'}),
  rating = (label: string): Field => ({label, type: 'stars'});
const villas = ['Pulowatu', 'Nara', 'Amara', 'Amarta'];
const months = ['Agustus', 'September', 'Oktober'];
function monthly(section: string, rows: string[], type: string, choices?: string[]): Field[] {
  return rows.flatMap(row =>
    months.map(col => ({
      label: section + ' · ' + row + ' · ' + col,
      section,
      row,
      col,
      type,
      choices,
    })),
  );
}
export const followups: Record<string, Field[]> = {
  U01015: [
    ...['Ubu Villa', 'Buruj Villa'].flatMap(brand =>
      monthly(
        'Jumlah konten yang diproduksi untuk Instagram ' + brand,
        ['Post feed', 'Reel', 'Story'],
        'count',
      ),
    ),
    ...monthly(
      'Follower akhir bulan',
      ['Ubu Villa', 'Buruj Villa', 'Sampai Villa', 'Bohemian Villa'],
      'count',
    ),
    ...monthly(
      'Perubahan follower dari akhir bulan sebelumnya',
      ['Ubu Villa', 'Buruj Villa', 'Sampai Villa', 'Bohemian Villa'],
      'change',
    ),
  ],
  U01036: [
    ...monthly('Kondisi kolam', ['Pulowatu', 'Nara', 'Gito Gati', 'Amara', 'Amarta'], 'poolStars', [
      'Sangat jelek',
      'Jelek',
      'Cukup',
      'Baik',
      'Sangat baik',
      'Belum dinilai',
    ]),
    ...[1, 2, 3].map(n =>
      long(
        'Prioritas ' +
          n +
          ' untuk operasional atau perbaikan villa full operate menuju okupansi 100% Desember 2026. Sebutkan villa dan tindakan yang diperlukan.',
      ),
    ),
  ],
  U01037: [
    ...villas.flatMap(v => [
      short(v + ' — pos biaya terbesar yang mendorong OPEX di atas 40%'),
      num(v + ' — nilai pos tersebut (Rp)'),
    ]),
    ...['Nara', 'Amarta'].flatMap(v => [
      num(v + ' — tagihan sistem ke pemilik (Rp/bulan)'),
      num(v + ' — pembayaran ke Book&Link (Rp/bulan)'),
      num(v + ' — pembayaran ke SENTEC (Rp/bulan)'),
    ]),
    {
      label: 'Skema pembayaran Lhok Gaca kepada UVI',
      type: 'select',
      choices: [
        'Tetap bulanan',
        'Bagi hasil',
        'Gabungan',
        'Belum ada pembayaran',
        'Perlu konfirmasi',
      ],
    },
    long('Nilai atau dasar perhitungan pembayaran Lhok Gaca'),
    num(
      'Estimasi penghematan per bulan jika semua villa beralih ke SENTEC dan berhenti memakai Book&Link serta Hotelmu (Rp)',
    ),
    num('Berapa pengurangan tagihan sistem yang bisa diberikan kepada pemilik per bulan (Rp)?'),
    long('Asumsi perhitungan dan rincian yang perlu dikonfirmasi'),
  ],
  U01008: [
    long('Apa dasar joining fee nDalem Etnik 2?'),
    short('Villa mana yang berikutnya memerlukan pendanaan pembangunan?'),
    num('Perkiraan jumlah villa yang dapat dibuka sampai akhir Desember 2026'),
    long('Hotel mana yang berpeluang dikelola? Sebutkan tahap pembicaraan.'),
    long('Selain wedding, event besar apa dan mitra mana yang bisa dijajaki untuk Desember?'),
  ],
  U01025: [
    long('Apa yang perlu disiapkan agar okupansi Desember mencapai 100%?'),
    pct('Estimasi porsi waktu tim untuk mendukung Lhok Gaca (%)'),
    long('Apa strategi pemasaran November, channel prioritas, dan indikator keberhasilannya?'),
    long(
      'Slide 58 mencatat 1 malam booking melalui website pada Oktober. Kendala apa yang paling memengaruhi perjalanan tamu, dari menemukan villa hingga selesai memesan?',
    ),
    long(
      'Untuk mencapai 50 malam booking melalui website pada Desember 2026, langkah apa yang bisa kita mulai? Tuliskan prioritas, PIC, dan cara memantau kemajuan tiap minggu.',
    ),
  ],
  U01005: [
    ...villas.flatMap(v => [
      num(v + ' — jumlah reservasi OTA Oktober'),
      num(v + ' — total reservasi semua channel Oktober'),
      num(v + ' — jumlah unit villa terdaftar'),
    ]),
    long('Apa yang dapat dioptimalkan untuk mencapai 50% penjualan melalui OTA?'),
    short('Siapa PIC pembaruan harga di web?'),
    {
      label: 'Apakah harga semua villa di web terhubung ke booking engine?',
      type: 'select',
      choices: ['Semua', 'Sebagian', 'Belum', 'Perlu konfirmasi'],
    },
    long(
      'Sebutkan pengecualian atau kendala sinkronisasi. Bisakah harga seperti Rp892.675 diterapkan?',
    ),
    {
      label: 'Dari sudut pandang pelanggan, harga mana yang lebih menarik?',
      type: 'select',
      choices: ['Rp892.675', 'Rp900.000', 'Tergantung segmen'],
    },
    long('Apa alasannya?'),
  ],
  U01041: [
    long('Setelah diskusi dengan Sales, Marketing, dan Admin, apa kendala menggunakan dua sistem?'),
    rating('Kemudahan SENTEC menurut tim (1 sulit, 5 mudah)'),
    rating('Kemudahan Hotelmu + Book&Link menurut tim (1 sulit, 5 mudah)'),
    {
      label: 'Rekomendasi tim',
      type: 'select',
      choices: ['SENTEC', 'Hotelmu + Book&Link', 'Tetap kombinasi', 'Perlu uji lanjut'],
    },
    long('Apa alasan rekomendasi dan masukan masing-masing tim?'),
  ],
  U01009: [
    short('Siapa kandidat web developer yang menerima tawaran?'),
    short('Kapan rencana mulai kerja? Isi tanggal atau status konfirmasi.'),
    rating('Bagaimana kondisi tim saat ini? (1 perlu dukungan, 5 sangat baik)'),
    long('Bagaimana perkiraan kondisi dan kebutuhan tim satu tahun ke depan?'),
    long('Apa yang perlu Kunto ketahui dan siapkan agar tim lebih semangat dan kuat?'),
  ],
};

// Keep the original field order so saved answers continue to match their labels.
followups.U01037.forEach((field, i) => {
  let section, row, col;
  if (i < 8) {
    section = 'OPEX Oktober';
    row = villas[Math.floor(i / 2)];
    col = ['Pos biaya terbesar', 'Nilai (Rp)'][i % 2];
  } else if (i < 14) {
    section = 'Biaya sistem per bulan (Rp)';
    row = ['Nara', 'Amarta'][Math.floor((i - 8) / 3)];
    col = ['Tagihan pemilik', 'Book&Link', 'SENTEC'][(i - 8) % 3];
  } else if (i < 16) {
    section = 'Pembayaran Lhok Gaca ke UVI';
    row = 'Lhok Gaca';
    col = ['Skema', 'Nilai / dasar hitung'][i - 14];
  } else {
    section = 'Simulasi semua villa beralih ke SENTEC';
    row = [
      'Penghematan UVI (Rp/bulan)',
      'Pengurangan tagihan pemilik (Rp/bulan)',
      'Asumsi perhitungan',
    ][i - 16];
    col = 'Estimasi atau catatan';
  }
  Object.assign(field, {section, row, col});
});

const slide106 = [
  'Little Haven',
  'Pulowatu',
  'Amara',
  'Nara',
  'Donolayan',
  'Gito-gati',
  'Amarta',
  'Coconut',
  'California',
  'Alston',
  'Prambanan',
  'Lemme',
  'Jiwana',
  'Harmonie',
  'Padi’s',
  'Sujiva',
  'Dalem Jongke',
  'Kiwakila',
  'Marrakech',
  'Arcadia',
  'Tropicola',
  'Balirejo',
  'Ndalem Etnik',
  'Hnr Farm',
  'Wirokerten',
];
const choose = (label: string, choices: string[]): Field => ({label, type: 'select', choices});
const stars = (label: string) => rating(label + ' (1 perlu banyak dukungan, 5 sangat baik)');
Object.assign(followups, {
  U01031: [
    ...[1, 2, 3].flatMap(n => [
      choose('Prioritas ' + n + ' — villa dengan isu operasional terbuka terbanyak', slide106),
      short('Prioritas ' + n + ' — isu yang masih terbuka dan tindak lanjut terdekat'),
    ]),
    long(
      'Di slide 106, California, Lemme, Padi’s, Dalem Jongke, Hnr Farm, dan Wirokerten tercatat 0% deep cleaning pada Oktober. Apa penyebabnya dan dukungan apa yang dibutuhkan agar jadwal berikutnya terlaksana?',
    ),
  ],
  U01020: slide106.map(row => ({
    label: 'Apakah Anda mengunjungi ' + row + ' pada Oktober 2026?',
    row,
    section: 'Kunjungan langsung ke villa · Oktober 2026',
    col: 'Dikunjungi?',
    type: 'select',
    choices: ['Ya', 'Tidak'],
  })),
  U01040: [
    num('Berapa kampanye KOL yang berjalan pada Oktober?'),
    num('Berapa kampanye yang sudah berjalan di November hingga hari ini?'),
    num('Berapa kampanye tambahan yang direncanakan sampai akhir November?'),
    short('Kampanye atau kreator mana yang menghasilkan lead terbanyak?'),
    num('Berapa lead yang dapat ditelusuri ke kampanye tersebut?'),
    short('Bagaimana lead dilacak, misalnya melalui kode, tautan, atau catatan WhatsApp?'),
    long(
      'Untuk Desember, kolaborasi apa yang ingin dijalankan? Sebutkan audiens, waktu tayang, dan target lead.',
    ),
  ],
  U01034: [
    short('Di tahap mana calon tamu paling sering berhenti sebelum booking?'),
    stars('Seberapa baik chat WhatsApp tertangani saat jam sibuk?'),
    long('Perbaikan apa yang paling membantu handover chat antarshift?'),
    long(
      'Saat tamu kecewa, kalimat pembuka apa yang membantu Anda tetap tenang dan membuat tamu merasa didengar?',
    ),
  ],
  U01029: [
    short('Keraguan apa yang paling sering muncul saat tamu menerima penawaran?'),
    stars('Seberapa baik tim dapat menindaklanjuti WhatsApp sampai tamu mendapat kepastian?'),
    long('Apa satu perbaikan pada penawaran atau follow-up yang ingin dicoba?'),
    long(
      'Jika tamu berkali-kali mengubah permintaan, bagaimana Anda tetap ramah sekaligus memberi pilihan yang jelas?',
    ),
  ],
  U01039: [
    short('Kendala apa yang paling memperlambat proses dari pertanyaan pertama sampai reservasi?'),
    stars('Seberapa mudah memastikan setiap chat WhatsApp sudah dijawab?'),
    long('Alat, informasi, atau kebiasaan tim apa yang akan membantu respons lebih cepat?'),
    long(
      'Saat menerima pesan bernada tinggi, bagaimana Anda menjaga nada tetap hangat dan mengarahkan percakapan ke solusi?',
    ),
  ],
  U01028: [
    num(
      'Berapa total nilai inventaris yang tersimpan di kantor UVI (dalam juta rupiah, misalnya 12,5)?',
    ),
    num('Berapa jumlah seluruh barang inventaris (unit fisik)?'),
    {label: 'Kapan stock opname terakhir dilakukan?', type: 'date'},
    short('Di mana rekap stock opname disimpan? Tuliskan nama folder, file, atau lokasi arsip.'),
    short('Siapa yang melakukan stock opname tersebut?'),
  ],
  U01030: [
    long(
      'Konten apa yang sudah siap untuk Desember 2026? Untuk tiap konten, tulis judul, akun atau kanal, dan tanggal rencana tayang.',
    ),
    long(
      'Tema atau kegiatan akhir tahun apa di Jogja yang menurut Anda paling diminati tamu? Apa yang membuatnya menarik untuk diangkat menjadi konten?',
    ),
  ],
  U01038: [
    rating(
      'Seberapa membantu SENTEC untuk pekerjaan Finance? (1 belum membantu, 5 sangat membantu)',
    ),
    short('Fitur SENTEC apa yang paling berguna atau masih perlu disesuaikan?'),
    long(
      'Jika bisa memperbaiki satu proses keuangan UVI dan satu bagian laporan bulanan, apa pilihannya dan mengapa?',
    ),
  ],
  U01032: [
    short('Kebutuhan HR apa yang menjadi alasan UVI memakai Talenta?'),
    rating('Seberapa baik Talenta memenuhi kebutuhan itu? (1 belum memenuhi, 5 sangat baik)'),
    short('Apa yang paling membantu dan apa yang masih perlu diperbaiki di Talenta?'),
    long(
      'Menjelang Desember, dukungan HR apa yang paling dibutuhkan dan kegiatan apa yang bisa mengangkat semangat tim?',
    ),
    stars('Bagaimana kondisi fasilitas kantor saat ini?'),
    short('Fasilitas kantor apa yang perlu diprioritaskan dan apa tindak lanjutnya?'),
  ],
});
followups.U01005.slice(0, 12).forEach((f, i) =>
  Object.assign(f, {
    section: 'Reservasi Oktober 2026 per villa',
    row: villas[Math.floor(i / 3)],
    col: ['Reservasi OTA', 'Total reservasi', 'Unit terdaftar'][i % 3],
  }),
);
followups.U01009[3] = short(
  'Untuk 12 bulan ke depan, peran atau dukungan apa yang paling dibutuhkan tim?',
);
followups.U01009[4] = short(
  'Satu dukungan apa dari Rahmat, Nandar, dan Kunto yang paling membantu semangat tim?',
);
followups.U01009.push(
  stars('Kesiapan tim menghadapi Desember'),
  stars('Semangat kerja tim saat ini'),
);
followups.U01019 = [
  long(
    'Selama bekerja bersama Ubu, pengalaman atau dukungan apa yang paling membantu Bapak bekerja dengan baik, dan apa yang sebaiknya tetap dipertahankan?',
  ),
  long(
    'Kalau boleh memperbaiki satu hal dalam cara kerja atau komunikasi tim, apa yang paling ingin Bapak ubah agar rekan-rekan bisa bekerja lebih nyaman dan efektif?',
  ),
  long(
    'Agar pekerjaan tetap lancar sampai akhir November dan sesudahnya, tugas, dokumen, atau pengetahuan apa yang perlu dipastikan sudah diteruskan, kepada siapa, dan dukungan apa yang masih dibutuhkan?',
  ),
];
for (const fields of Object.values(followups))
  fields.push(
    long(
      '🌱 Jika ada satu hal yang bisa Anda lakukan sekarang dan pasti berhasil, apa yang akan Anda lakukan untuk pekerjaan Anda atau untuk UVI?',
    ),
  );
