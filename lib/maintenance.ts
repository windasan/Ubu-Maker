import {historicalMaintenanceAuthors} from './data/identity-content';
import {hasCapability} from './capabilities';
import villas from './maintenance-villas.json';
import {confirmedSchemes, ownerOffice} from './maintenance-owner';
import {organizationContext} from './organization';
const questions = [
  ['triage', 'Siapa PIC validasi tiket dan penggantinya, serta berapa batas waktu respons P1–P4?'],
  [
    'semi',
    'Siapa mengirim tautan WhatsApp ke Owner Semi Operate, berapa batas waktu respons, dan siapa menindaklanjuti revisi atau keterlambatan?',
  ],
  [
    'budget',
    'Kapan RNV dan RAB wajib dibuat? Apakah ada pembelian kecil dengan persetujuan sederhana?',
  ],
  [
    'finance',
    'Bagaimana Finance menentukan OPEX, CAPEX, Management UVI atau dana Owner? Kapan izin tertulis Owner diperlukan?',
  ],
  [
    'approve',
    'Berapa plafon persetujuan per transaksi untuk SPV, Manager, GM dan Direksi, dan siapa pejabat penggantinya?',
  ],
  [
    'urgent',
    'Siapa boleh mengizinkan tindakan darurat sebelum RAB, sampai nominal berapa, dan kapan bukti menyusul?',
  ],
  [
    'revise',
    'Jika biaya atau lingkup berubah, ditunda, atau ditolak, siapa menindaklanjuti dan kapan perlu persetujuan ulang?',
  ],
  [
    'close',
    'Bukti apa yang wajib untuk uji fungsi, handover, garansi dan realisasi biaya? Siapa penerima laporan akhir dan kapan jatuh temponya?',
  ],
];
export async function maintenance(req: Request, path: string, b: any, u: any, db: any, json: any) {
  const eligible = hasCapability(u, 'maintenance');
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS maintenance_policy (id INTEGER PRIMARY KEY, payload TEXT NOT NULL, actor TEXT NOT NULL, published TEXT NOT NULL)',
    )
    .run();
  const org = await organizationContext(db, u);
  const allowed =
    eligible ||
    org.chief ||
    org.superAdmin ||
    (org.enabled && org.department === 'Operational' && org.level !== 'intern');
  const getPolicy = async () => {
    const row = await db.prepare('SELECT * FROM maintenance_policy WHERE id=1').first();
    if (!row) return null;
    const parsed = JSON.parse(row.payload);
    const author =
      historicalMaintenanceAuthors[row.actor] ||
      (await db.prepare('SELECT nickname FROM members WHERE employee=?').bind(row.actor).first())
        ?.nickname ||
      'Pengelola';
    return {
      ...parsed,
      schemes: {...parsed.schemes, ...confirmedSchemes},
      by: author,
      date: row.published,
    };
  };
  if (path.startsWith('maintenance/owner-')) {
    const policy = await getPolicy();
    return ownerOffice(
      req,
      path,
      b,
      u,
      db,
      json,
      (policy?.schemes || {...villas, ...confirmedSchemes})[b.villa],
      allowed,
    );
  }
  if (path === 'maintenance/publish' && req.method === 'POST') {
    if (!eligible) return json({error: 'Khusus Pak Nandar atau Pak Deany.'}, 403);
    const names = Object.keys(villas);
    if (
      !questions.every(
        ([k]) =>
          typeof b.answers?.[k] === 'string' && b.answers[k].trim() && b.answers[k].length <= 1600,
      ) ||
      !names.every(n => ['Full', 'Semi', 'Nonaktif', 'Perlu verifikasi'].includes(b.schemes?.[n]))
    )
      return json({error: 'Lengkapi seluruh keputusan dan skema.'}, 400);
    const payload = {
      answers: Object.fromEntries(questions.map(([k]) => [k, b.answers[k].trim()])),
      schemes: Object.fromEntries(names.map(n => [n, b.schemes[n]])),
    };
    const saved = await db
      .prepare('INSERT INTO maintenance_policy VALUES (1,?,?,?) ON CONFLICT(id) DO NOTHING')
      .bind(JSON.stringify(payload), u.employee, new Date().toISOString())
      .run();
    if (!saved.meta.changes)
      return json({error: 'Keputusan sudah diterbitkan oleh pimpinan.'}, 409);
  } else if (path !== 'maintenance/state' || req.method !== 'GET')
    return json({error: 'Rute tidak tersedia.'}, 404);
  return json({
    eligible,
    questions,
    villas: {...villas, ...confirmedSchemes},
    confirmedSchemes,
    canOwner: allowed,
    policy: await getPolicy(),
  });
}
