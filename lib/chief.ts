import {hasCapability} from './capabilities';
export const canChief = (u: any) => hasCapability(u, 'chief');
const seeds = [
  [
    'investasi',
    'Mekanisme penjualan investasi',
    'Sepakati alur pengalihan saham atau hak investasi sesuai dokumen masing-masing, pihak pencari pembeli, dan batas fasilitasi Ubu sebelum pertemuan investor 16–17 November.',
    '2026-11-15',
    'Mendesak',
    'Menunggu keputusan',
    'Direksi',
    'Putuskan sebelum pertemuan pertama 16 November.',
  ],
  [
    'transisi-gm',
    'Pengganti Pak Deany dan transisi GM',
    'Tetapkan PIC sementara dan kewenangannya, kriteria serta proses rekrutmen GM baru, dan PIC setiap pekerjaan setelah serah terima.',
    '2026-11-25',
    'Tinggi',
    'Dalam proses',
    'Vestika (PIC transisi sementara)',
    'PIC transisi sementara: Vestika. Kewenangan, rekrutmen GM, dan pembagian pekerjaan masih perlu diputuskan sebelum 1 Desember.',
  ],
  [
    'finance-2027',
    'Posisi keuangan dan forecast 2027',
    'Jadwalkan rapat Finance: laba rugi, neraca, arus kas, utang, piutang, dana disisihkan, kas operasional dan kewajiban terdekat. Tetapkan asumsi dan target 2027.',
    '2026-11-20',
    'Tinggi',
    'Menunggu keputusan',
    'Belum ditetapkan',
    'Target awal agar tersedia dasar keputusan fee, kapasitas tim, dan KPI 2027.',
  ],
  [
    'pajak',
    'Administrasi, pelaporan, dan pembayaran pajak',
    'Putuskan kelanjutan atau peninjauan struktur tiga entitas legal, penanggung jawab pelaporan/pembayaran, dan pembebanan biaya administrasi serta konsultan. Finance mengecek surat pajak air kolam dan reklame/signboard, lokasi, entitas, dan tenggat respons untuk dibahas bersama konsultan.',
    '2026-11-23',
    'Tinggi',
    'Menunggu keputusan',
    'Belum ditetapkan',
    'Segera cek tenggat resmi pada surat; dahulukan jika lebih cepat dari target internal ini.',
  ],
  [
    'management-fee',
    'Skema management fee',
    'Simulasikan 20% semi-operate dan 25% full operate saat revenue rendah, termasuk opsi fee dasar, minimum fee, dan success fee; bandingkan hasil bersih owner setelah OPEX dan margin Ubu.',
    '2026-11-25',
    'Tinggi',
    'Menunggu keputusan',
    'Belum ditetapkan',
    'Gunakan posisi keuangan dan simulasi sebelum menetapkan skema.',
  ],
  [
    'join-fee',
    'Join fee akuisisi unit baru',
    'Evaluasi Rp10–20 juta per unit, biaya pembukaan yang wajib ditanggung owner, dan opsi paket, bertahap sesuai pekerjaan, atau potongan revenue awal.',
    '2026-11-26',
    'Normal',
    'Menunggu keputusan',
    'Belum ditetapkan',
    '',
  ],
  [
    'kapasitas',
    'Efektivitas dan kapasitas tim',
    'Tinjau biaya, beban kerja, dan hasil tiap fungsi saat tim bertambah dan revenue turun; putuskan penguatan target/pendampingan, pengalihan kapasitas, atau efisiensi.',
    '2026-11-26',
    'Tinggi',
    'Menunggu keputusan',
    'Belum ditetapkan',
    'Menjadi dasar kapasitas dan KPI tahun 2027.',
  ],
  [
    'kpi-2027',
    'Penyusunan KPI 2027',
    'Evaluasi capaian 2026; setelah forecast dan kapasitas disepakati, tetapkan prioritas perusahaan serta KPI GM/departemen: target, bobot, PIC dan jadwal review. Sepakati pemimpin penyusunan selama transisi GM dan tanggal pengesahan.',
    '2026-11-30',
    'Tinggi',
    'Menunggu keputusan',
    'Belum ditetapkan',
    '',
  ],
  [
    'website',
    'Arah website Ubu',
    'Tetapkan fungsi ubuvilla.com, Ubu Hospitality, dan Ubu Team, kebutuhan keterhubungan dua yang terakhir, serta pemanfaatan hasil Pak Indra sebelum persetujuan anggaran baru.',
    '2026-11-27',
    'Normal',
    'Menunggu keputusan',
    'Belum ditetapkan',
    '',
  ],
  [
    'hms',
    'Migrasi HMS hotelmu.id ke Sentec',
    'Putuskan kelanjutan migrasi dan waktunya berdasarkan perbandingan biaya, uji alur reservasi dan laporan, serta kemudahan penggunaan bagi tim.',
    '2026-11-30',
    'Normal',
    'Menunggu keputusan',
    'Belum ditetapkan',
    'Keputusan go/no-go dan jadwal; bukan target migrasi selesai.',
  ],
];
export async function chief(
  req: Request,
  path: string,
  b: any,
  u: any,
  db: any,
  json: any,
  fail: any,
) {
  if (!canChief(u)) fail('Chief hanya untuk Rahmat Hidayat, Nandar, dan Kunto.', 403);
  if (!['chief/list', 'chief/save'].includes(path)) fail('Tidak ditemukan.', 404);
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS chief_decisions(id TEXT PRIMARY KEY,title TEXT NOT NULL,decision TEXT NOT NULL,due TEXT NOT NULL,priority TEXT NOT NULL,status TEXT NOT NULL,pic TEXT NOT NULL,note TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,updated INTEGER,actor TEXT,marker TEXT)',
    )
    .run();
  await db.batch(
    seeds.map(s =>
      db
        .prepare(
          'INSERT OR IGNORE INTO chief_decisions(id,title,decision,due,priority,status,pic,note) VALUES (?,?,?,?,?,?,?,?)',
        )
        .bind(...s),
    ),
  );
  if (path === 'chief/list' && req.method === 'GET')
    return json({
      rows: (
        await db
          .prepare(
            'SELECT id,title,decision,due,priority,status,pic,note,version,updated FROM chief_decisions ORDER BY due,id',
          )
          .all()
      ).results,
    });
  if (path === 'chief/save' && req.method === 'POST') {
    if (
      !Number.isInteger(b.version) ||
      !['Menunggu keputusan', 'Dalam proses', 'Ditunda', 'Selesai'].includes(b.status) ||
      !['Mendesak', 'Tinggi', 'Normal'].includes(b.priority)
    )
      fail('Periksa status dan prioritas.');
    if (
      typeof b.due !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(b.due) ||
      !Number.isFinite(Date.parse(b.due)) ||
      new Date(b.due).toISOString().slice(0, 10) !== b.due
    )
      fail('Tanggal tidak valid.');
    if (
      typeof b.pic !== 'string' ||
      !b.pic.trim() ||
      b.pic.length > 150 ||
      typeof b.note !== 'string' ||
      b.note.length > 5000
    )
      fail('Periksa PIC dan catatan.');
    if (b.status === 'Selesai' && !b.note.trim())
      fail('Catat hasil keputusan sebelum menandai selesai.');
    const marker = crypto.randomUUID(),
      now = Math.floor(Date.now() / 1000);
    const r = await db.batch([
      db
        .prepare(
          'UPDATE chief_decisions SET due=?,priority=?,status=?,pic=?,note=?,version=version+1,updated=?,actor=?,marker=? WHERE id=? AND version=?',
        )
        .bind(
          b.due,
          b.priority,
          b.status,
          b.pic.trim(),
          b.note.trim(),
          now,
          u.id,
          marker,
          String(b.id),
          b.version,
        ),
      db
        .prepare(
          "INSERT INTO audit(id,actor,action,target,created) SELECT ?,?,'chief.update',?,? WHERE EXISTS(SELECT 1 FROM chief_decisions WHERE id=? AND marker=?)",
        )
        .bind(crypto.randomUUID(), u.id, String(b.id), now, String(b.id), marker),
    ]);
    if (r[0].meta.changes !== 1) fail('Agenda sudah berubah. Muat ulang sebelum menyimpan.', 409);
    return json({ok: true});
  }
  fail('Metode tidak diizinkan.', 405);
}
