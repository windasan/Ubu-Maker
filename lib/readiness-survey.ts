import {canChief} from './chief';
import {staffCategorySql} from './staff-category';
// Exact employee identities verified against the HR source, not display-name matching.
export const canSurvey = (u: any) => ['U01002', 'U01003', 'U01019', 'U01009'].includes(u.employee);
export const readinessDraft = {
  id: 'readiness-2027',
  status: 'draft',
  title: 'Evaluasi 2026 & Kesiapan 2027',
  version: 1,
  intro:
    'Bantu Ubu bertumbuh dengan sehat, kuat, dan menguntungkan. Ceritakan kondisi yang Anda alami selama 2026 dan yang perlu disiapkan untuk 2027. Jawab jujur sesuai pekerjaan Anda. Tidak ada jawaban benar atau salah.',
  privacy:
    'Jawaban bersifat terbatas, bukan anonim. Akun digunakan untuk mencegah pengisian ganda dan mengelompokkan departemen. Jawaban dan laporan hanya dapat dibuka oleh Kunto, Nandar, Deany (manajemen), dan Vestika (HR). Tidak ada peringkat individu. Tidak perlu menyebut nama rekan atau data pribadi tamu dan owner.',
  duration: 'Sekitar 12–15 menit',
  audience:
    'Office, tuan rumah, dan internship yang aktif. Departemen dan kategori diambil dari data HR; responden memeriksa sebelum mengisi.',
  period:
    'Kondisi selama Januari–November 2026, sampai tanggal pengisian. Perkiraan Desember ditandai sebagai perkiraan, bukan realisasi setahun penuh.',
  scale: [
    '1 · Sangat tidak setuju',
    '2 · Tidak setuju',
    '3 · Netral',
    '4 · Setuju',
    '5 · Sangat setuju',
    'Tidak tahu / Tidak terkait pekerjaan saya',
  ],
  pillars: [
    {
      id: 'business',
      name: 'Kinerja bisnis',
      english: 'Business Performance',
      questions: [
        'Saya tahu target kerja tim saya selama 2026.',
        'Tim saya memantau hasil kerja dengan data yang jelas.',
        'Tim saya menindaklanjuti hasil yang belum mencapai target.',
      ],
    },
    {
      id: 'process',
      name: 'Sistem & proses kerja',
      english: 'System & Process',
      questions: [
        'Alur kerja dan penanggung jawab tugas saya jelas.',
        'SOP yang saya perlukan tersedia dan mudah dipakai.',
        'Aplikasi dan data kerja membantu saya menyelesaikan tugas.',
      ],
    },
    {
      id: 'people',
      name: 'Tim & kepemimpinan',
      english: 'People & Leadership',
      questions: [
        'Beban kerja tim sesuai dengan jumlah orang dan waktu yang tersedia.',
        'Atasan memberi arahan dan masukan yang membantu.',
        'Saya mendapat pelatihan atau pendampingan yang saya butuhkan.',
      ],
    },
    {
      id: 'customer',
      name: 'Tamu & pemilik villa',
      english: 'Customer & Owner',
      questions: [
        'Standar layanan kepada tamu dijalankan dengan konsisten.',
        'Keluhan tamu ditangani sampai selesai.',
        'Masukan pemilik villa ditindaklanjuti dengan jelas.',
      ],
    },
    {
      id: 'culture',
      name: 'Budaya & kerja sama',
      english: 'Culture & Collaboration',
      questions: [
        'Informasi antarbagian disampaikan tepat waktu.',
        'Antarbagian saling membantu menyelesaikan masalah.',
        'Saya bisa menyampaikan kendala tanpa takut dipermalukan.',
      ],
    },
    {
      id: 'innovation',
      name: 'Perbaikan & arah bisnis',
      english: 'Innovation & Strategy',
      questions: [
        'Usulan perbaikan dari tim mendapat tindak lanjut.',
        'Perubahan atau ide baru dicoba dalam skala kecil dan dievaluasi.',
        'Prioritas perusahaan diterjemahkan menjadi pekerjaan tim yang jelas.',
      ],
    },
  ],
  retrospective: [
    {
      id: 'success',
      label: 'Apa satu hasil kerja terbaik tim Anda selama 2026? Beri contoh atau data singkat.',
    },
    {
      id: 'gap',
      label:
        'Target mana yang belum tercapai? Isi target, hasil sampai sekarang, dan sumber data. Jika tidak tahu, tulis tidak tahu.',
    },
    {
      id: 'issues',
      type: 'repeat',
      max: 3,
      label: 'Sebutkan maksimal 3 masalah yang paling menghambat tim.',
      fields: [
        'Masalah',
        'Contoh kejadian atau data',
        'Dampak pada waktu, biaya, pendapatan, atau layanan',
        'Seberapa sering terjadi?',
        'Menurut Anda, penyebab utamanya apa?',
        'Bukti yang mendukung dugaan penyebab',
        'Usulan solusi',
        'Bagian yang perlu terlibat',
      ],
    },
  ],
  directions: [
    {
      id: 'existing',
      name: 'Memperbaiki bisnis yang ada',
      description: 'Meningkatkan okupansi, pendapatan, laba, kualitas layanan, dan kepuasan owner.',
    },
    {
      id: 'expansion',
      name: 'Menambah unit secara selektif',
      description:
        'Memilih villa komunal atau berkelompok yang memiliki pasar dan operasional yang efisien.',
    },
    {
      id: 'diversification',
      name: 'Mencoba produk baru',
      description:
        'Menguji guesthouse, homestay, atau hotel kecil melalui pilot dengan target yang terukur.',
    },
    {
      id: 'organization',
      name: 'Memperkuat organisasi & sistem',
      description: 'Memperkuat orang, leadership, SOP, teknologi, dan pengelolaan bisnis.',
    },
  ],
  readinessScale: [
    '1 · Belum siap',
    '2 · Banyak yang perlu disiapkan',
    '3 · Cukup siap',
    '4 · Siap',
    '5 · Sangat siap',
    'Tidak tahu / Tidak terkait pekerjaan saya',
  ],
  forward: [
    {
      id: 'priorities',
      label:
        'Pilih maksimal 2 arah yang paling perlu didahulukan pada 2027. Jelaskan alasannya. Anda juga boleh memilih belum cukup informasi.',
      type: 'priority',
    },
    {
      id: 'readiness',
      label:
        'Nilai kesiapan departemen Anda untuk masing-masing dari 4 arah di atas. Untuk nilai 1–2, sebutkan kendala dan kebutuhan terpenting.',
      type: 'readiness',
    },
    {
      id: 'development',
      label:
        'Kemampuan, pelatihan, tambahan kapasitas, atau alat apa yang paling dibutuhkan tim? Pilih maksimal 3 dan jelaskan manfaatnya.',
      type: 'development',
      options: [
        'Keahlian pekerjaan',
        'Leadership',
        'Layanan tamu / owner',
        'Penggunaan teknologi / data',
        'SOP & koordinasi',
        'Jumlah orang / pembagian beban',
        'Lainnya',
      ],
    },
    {
      id: 'opportunity',
      label:
        'Apa satu peluang yang layak dicoba pada 2027? Siapa penggunanya, apa manfaatnya, dan bagaimana cara menguji skala kecil?',
    },
    {
      id: 'risk',
      label:
        'Apa risiko terbesar jika rencana 2027 dijalankan? Apa yang perlu disiapkan agar risikonya berkurang?',
    },
    {
      id: 'kpi',
      type: 'repeat',
      max: 2,
      label: 'Usulkan maksimal 2 ukuran keberhasilan tim untuk 2027.',
      fields: [
        'Ukuran / KPI',
        'Mengapa penting?',
        'Kondisi awal 2026 dan sumber data (boleh belum tersedia)',
        'Usulan target 2027 (boleh perlu dibahas)',
        'Cara menghitung / sumber data',
        'Seberapa sering diperiksa?',
        'Bagian / jabatan penanggung jawab',
      ],
    },
    {
      id: 'action',
      type: 'repeat',
      max: 2,
      label: 'Apa maksimal 2 perbaikan yang sebaiknya dikerjakan dalam 90 hari pertama 2027?',
      fields: [
        'Tindakan',
        'Hasil yang diharapkan',
        'Bagian / jabatan penanggung jawab',
        'Target selesai',
        'Dukungan / sumber daya yang diperlukan',
        'Cara mengecek hasil',
      ],
    },
    {id: 'other', label: 'Ada hal penting lain yang belum ditanyakan?', optional: true},
  ],
  reporting: [
    {
      name: 'Organizational Health Report 2026',
      method:
        'Rata-rata enam pilar, jumlah jawaban valid, persentase nilai 1–2, dan cakupan partisipasi. Skor persepsi tidak menggantikan laporan keuangan atau operasional.',
    },
    {
      name: 'Department Performance Scorecard & Development Needs',
      method:
        'Ringkasan per departemen dan kategori pegawai, kesenjangan target, serta kebutuhan pelatihan, kapasitas dan alat. Hasil survei dibandingkan dengan data kinerja yang tervalidasi.',
    },
    {
      name: 'Top 5 Issues & Root Cause Analysis',
      method:
        'Kelompokkan masalah serupa, lalu urutkan menurut banyaknya responden dan dampak. Penyebab dari jawaban ditandai sebagai dugaan sampai diverifikasi dengan data dan diskusi.',
    },
    {
      name: 'Rekomendasi KPI & Action Plan 2027',
      method:
        'Gabungkan usulan KPI, baseline, target, rumus, sumber data, PIC dan frekuensi review; target akhir perlu keputusan manajemen.',
    },
    {
      name: 'Strategic Improvement Plan 2027',
      method:
        'Petakan prioritas, kesiapan, peluang, risiko dan tindakan ke empat arah bisnis, beserta PIC, dukungan dan tenggat.',
    },
  ],
  scoring:
    'Nilai 1–5 dihitung hanya untuk jawaban valid; Tidak tahu / Tidak terkait dikeluarkan dari penyebut. Skor pilar = rata-rata jawaban valid; indeks 0–100 = (rata-rata − 1) ÷ 4 × 100. Indeks organisasi memakai rata-rata pilar yang memiliki data. Tampilkan jumlah responden dan jawaban per pilar. Departemen dengan kurang dari 5 responden dilaporkan sebagai data terbatas, tanpa peringkat. Data setahun penuh dan penyebab masalah tetap perlu validasi.',
  review:
    'Draft untuk ditinjau. Belum ada tanggal buka/tutup, pengiriman undangan, atau pengisian oleh tim. Arah 2027 masih usulan untuk divalidasi direksi. Setelah pertanyaan dan periode disepakati, pengisian dan laporan dapat diaktifkan.',
};
const titles = {
  office: readinessDraft.title,
  villa: 'Suara Tuan Rumah',
  intern: 'Evaluasi Akhir Internship',
};
type Kind = keyof typeof titles;
const rated = (group: string, labels: string[]) =>
  labels.map(label => ({group, label, type: 'rating'}));
const notes = (labels: string[]) =>
  labels.map(label => ({
    group: 'Masukan',
    label,
    type: 'text',
    hint: label.startsWith('Pilih maksimal 2 arah')
      ? 'Pilih dari empat arah bisnis berikut: (1) Layanan villa saat ini. (2) Penambahan unit villa. (3) Uji coba produk penginapan baru. (4) Penguatan organisasi melalui pembagian peran, SOP, dan penggunaan data kerja.'
      : label.includes('ukuran keberhasilan')
        ? 'Contoh: waktu menanggapi keluhan. Sertakan sumber data, target dan siapa yang memantau.'
        : label.includes('90 hari')
          ? 'Tulis tindakan, penanggung jawab, waktu selesai, dan cara melihat hasilnya.'
          : label.includes('masalah yang paling')
            ? 'Untuk tiap masalah, beri contoh, dampak, dugaan penyebab, dan solusi.'
            : undefined,
  }));
const staffNotes = notes([
  'Selama 2026, pekerjaan apa yang tertunda karena menunggu persetujuan atau bantuan? Ceritakan satu kejadian.',
  'Saat menerima tugas, informasi apa yang sering terlambat atau kurang lengkap?',
  'Data apa yang harus Anda masukkan berulang kali? Di mana saja?',
  'Alat atau perlengkapan apa yang paling menghambat pekerjaan Anda? Jelaskan kendalanya.',
  'Pelatihan teknis apa yang paling Anda butuhkan untuk pekerjaan Anda pada 2027? Pilih satu dan jelaskan kegunaannya.',
]);
const readinessSupportQuestion = {
  group: 'Masukan',
  type: 'text',
  label:
    'Untuk arah 2027 yang Anda beri nilai kesiapan 1 atau 2, dukungan apa yang paling dibutuhkan tim Anda?',
  hint: 'Lihat kembali empat penilaian di bagian Kesiapan 2027 (nomor 19–22): perbaikan layanan villa yang ada, penambahan unit villa, uji coba penginapan baru, dan penguatan organisasi & sistem. Untuk setiap arah yang Anda beri nilai 1 atau 2, tulis nama arahnya, kendala utama, dan satu dukungan yang paling dibutuhkan. Contoh: Penambahan unit villa (nilai 2) — jadwal tim sudah penuh; kami perlu tambahan petugas housekeeping saat akhir pekan. Jika tidak ada nilai 1 atau 2, boleh dikosongkan.',
};
function questions(k: Kind) {
  if (k === 'office')
    return [
      ...readinessDraft.pillars.flatMap(p => rated(p.name, p.questions)),
      ...readinessDraft.directions.map((d, i) => ({
        group: 'Kesiapan 2027',
        type: 'rating',
        label: [
          'Tim saya mampu memperbaiki layanan dan hasil villa yang sudah dikelola.',
          'Tim saya mampu menangani tambahan villa tanpa menurunkan layanan villa yang ada.',
          'Tim saya mampu menjalankan uji coba produk penginapan baru dalam skala kecil.',
          'Tim saya mampu memperbaiki pembagian peran, SOP, dan penggunaan data kerja.',
        ][i],
        hint: [
          'Pikirkan satu perbaikan layanan, okupansi, atau biaya yang tim Anda mampu kerjakan dengan sumber daya saat ini.',
          'Pertimbangkan jumlah orang, waktu, dan dukungan supervisor bila ada tambahan unit.',
          'Misalnya menguji layanan guesthouse atau hotel kecil dengan PIC, anggaran, dan ukuran hasil.',
          'Pertimbangkan apakah orang, waktu, dan alat untuk melaksanakan perbaikannya tersedia.',
        ][i],
      })),
      ...notes(
        [
          ...readinessDraft.retrospective,
          ...readinessDraft.forward.filter(x => x.id !== 'readiness'),
        ].map(q => q.label),
      ),
      readinessSupportQuestion,
    ];
  if (k === 'villa')
    return [
      ...rated('Operasional', [
        'Arahan dari manajemen jelas.',
        'Peralatan untuk merawat villa saya tersedia.',
        'Saya dapat melayani kebutuhan tamu.',
        'Kerusakan dan stok kosong cepat ditindaklanjuti.',
        'Saya mudah meminta bantuan supervisor.',
      ]),
      ...notes([
        'Apa yang paling ingin diperbaiki di villa Anda?',
        'Saran untuk manajemen atau layanan tamu?',
      ]),
      ...rated('Program Tuan Rumah', [
        'Pendampingan dalam program Tuan Rumah membantu saya menangani situasi baru saat bertugas.',
        'Saya tahu keputusan apa yang boleh saya ambil sendiri saat melayani tamu.',
        'Saya merasa nyaman menyampaikan kendala kepada pemilik villa melalui jalur yang disepakati.',
        'Saat saya melaporkan masalah, manajemen Ubu Villa memberi kabar tentang tindak lanjutnya.',
      ]),
    ];
  return [
    ...rated('Pengalaman internship', [
      'Pekerjaan sesuai ekspektasi awal.',
      'Target belajar dibahas sejak awal.',
      'Saya mendapat tugas yang relevan.',
      'Mentor tersedia saat saya perlu bantuan.',
      'Umpan balik membantu saya berkembang.',
      'Saya merasa diterima dalam tim.',
      'Saya lebih percaya diri menggunakan keterampilan baru.',
      'Saya akan merekomendasikan internship Ubu kepada teman.',
    ]),
    ...notes([
      'Apa ekspektasi awal Anda? Bagaimana pengalaman sebenarnya?',
      'Apa yang sudah Anda pelajari? Berikan contoh pekerjaan.',
      'Umpan balik apa yang paling membantu?',
      'Apa saran Anda untuk mentor dan program berikutnya?',
      'Setelah magang, bidang apa yang ingin Anda tekuni? Pengalaman apa di Ubu yang memengaruhi pilihan itu?',
      'Dalam tiga bulan ke depan, kemampuan apa yang ingin Anda latih? Ceritakan langkah pertama Anda.',
      'Jika kembali ke Ubu, proyek apa yang ingin Anda kerjakan dan dukungan apa yang Anda perlukan?',
      'Dari sudut pandang intern, proses kerja Ubu Villa mana yang sebaiknya diubah? Ceritakan satu kejadian dan usulan Anda.',
      'Praktik baik apa yang sebaiknya Ubu Villa pertahankan untuk angkatan berikutnya? Mengapa?',
    ]),
  ];
}
export async function readinessSurvey(
  req: Request,
  path: string,
  b: any,
  u: any,
  db: any,
  json: any,
  fail: any,
) {
  const employee = u.employee,
    superUser = employee === 'U01002' && u.role === 'super_admin',
    publish = superUser || employee === 'U01009',
    report = publish || employee === 'U01003';
  const person = await db
    .prepare(
      'SELECT ' +
        staffCategorySql +
        ', p.level FROM members m LEFT JOIN report_people p ON p.member=m.id WHERE m.id=?',
    )
    .bind(u.id)
    .first();
  const category = person?.category || '',
    audience: Kind | undefined = ['Kantor', 'Office'].includes(category)
      ? 'office'
      : category === 'Internship'
        ? 'intern'
        : /^(Villa|Tuan rumah)/.test(category)
          ? 'villa'
          : undefined;
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS maker_survey_config (id TEXT PRIMARY KEY,live INTEGER NOT NULL DEFAULT 0)',
    )
    .run();
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS maker_survey_answers (kind TEXT,member TEXT,answers TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(kind,member))',
    )
    .run();
  const officeConfig = await db
    .prepare("SELECT live FROM maker_survey_config WHERE id='office'")
    .first();
  const live = officeConfig?.live !== 0;
  const canFill = (k: Kind) =>
    u.status === 'active' && audience === k && (k !== 'office' || live || canSurvey(u));
  const strategic =
    canChief(u) ||
    ['spv', 'manager', 'general_manager', 'chief'].includes(person?.level) ||
    ['U01019', 'U01009'].includes(employee);
  const visible = (kind: Kind) =>
    kind === 'office' && !strategic
      ? [
          ...readinessDraft.pillars
            .filter(p => ['process', 'people', 'culture'].includes(p.id))
            .flatMap(p => rated(p.name, p.questions)),
          ...staffNotes,
        ]
      : questions(kind);
  const reportQuestions = (kind: Kind) =>
    kind === 'office' ? [...questions(kind), ...staffNotes] : questions(kind);
  if (path === 'surveys/state' && req.method === 'GET') {
    const filled = (
      await db.prepare('SELECT kind FROM maker_survey_answers WHERE member=?').bind(u.id).all()
    ).results.map((r: any) => r.kind);
    return json({
      live,
      publish,
      report,
      reset: superUser,
      forms: (Object.keys(titles) as Kind[])
        .filter(k => canFill(k))
        .map(k => ({id: k, title: titles[k], done: filled.includes(k), questions: visible(k)})),
      reports: report ? titles : {},
    });
  }
  const k = b?.kind as Kind;
  if (req.method !== 'POST' || !Object.hasOwn(titles, k)) fail('Survei tidak tersedia.', 404);
  if (path === 'surveys/publish' && publish && k === 'office') {
    await db.prepare("INSERT OR REPLACE INTO maker_survey_config VALUES ('office',1)").run();
    return json({ok: true});
  }
  if (path === 'surveys/reset' && superUser) {
    await db.prepare('DELETE FROM maker_survey_answers WHERE kind=?').bind(k).run();
    return json({ok: true});
  }
  if (path === 'surveys/results' && report) {
    const rows = (
      await db
        .prepare('SELECT answers,created FROM maker_survey_answers WHERE kind=? ORDER BY created')
        .bind(k)
        .all()
    ).results;
    return json({
      title: titles[k],
      questions: reportQuestions(k),
      rows: rows.map((r: any) => ({answers: JSON.parse(r.answers), created: r.created})),
    });
  }
  if (path === 'surveys/submit' && canFill(k)) {
    const qs = visible(k),
      a = b.answers;
    if (k === 'intern' && b.ending !== true) fail('Konfirmasi akhir masa internship.', 400);
    if (
      !Array.isArray(a) ||
      a.length !== qs.length ||
      qs.some((q, i) =>
        q.type === 'rating'
          ? !['1', '2', '3', '4', '5', 'na'].includes(a[i])
          : typeof a[i] !== 'string' || a[i].length > (k === 'intern' ? 4000 : 1500),
      )
    )
      fail('Periksa jawaban Anda.', 400);
    const byLabel = new Map(qs.map((q, i) => [q.label, a[i]]));
    const stored = reportQuestions(k).map(q => byLabel.get(q.label) ?? null);
    const r = await db
      .prepare('INSERT OR IGNORE INTO maker_survey_answers(kind,member,answers) VALUES(?,?,?)')
      .bind(k, u.id, JSON.stringify(stored))
      .run();
    if (!r.meta.changes) fail('Jawaban sudah tersimpan.', 409);
    return json({ok: true});
  }
  fail('Akses tidak diizinkan.', 403);
}
