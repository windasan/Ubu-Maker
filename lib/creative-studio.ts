import {capabilityCondition} from './capabilities';
import {ensureHr} from './hr-access';
import catalog from './catalog.json';
import posts from './blog-posts.json';
export const pages = [
  {path: '/', name: 'Beranda Ubu'},
  {path: '/villas', name: 'Daftar villa'},
  {path: '/about', name: 'Tentang Ubu'},
  {path: '/blog', name: 'Ubu Journal'},
  ...posts.map(p => ({path: '/blog/' + p.id, name: p.title})),
];

export const villas = catalog.map(v => ({
  id: v.id,
  name: v.name,
  path: v.path,
  photos: [...new Set([v.image, ...(v.gallery || []).map(p => p.image)].filter(Boolean))],
}));
const types = ['task', 'issue', 'meeting', 'comment', 'asset', 'social', 'event', 'kol', 'budget'];
const moneyTypes = ['budget', 'kol'];
const measured: Record<string, string[]> = {
  social: ['reach', 'views', 'clicks', 'engagement'],
  event: ['goal', 'actual', 'enquiries'],
  kol: ['fee', 'views', 'clicks'],
  budget: ['planned', 'spent'],
};
function bad(message: string, status = 400): never {
  throw Object.assign(new Error(message), {status});
}
function string(value: any, max: number, required = false) {
  if (value == null && !required) return '';
  if (typeof value !== 'string' || value.length > max || (required && !value.trim()))
    bad('Periksa isian dan panjang teks.');
  return value.trim();
}
export async function ensureStudio(db: any) {
  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS studio_details(card TEXT PRIMARY KEY,villa TEXT NOT NULL,photo TEXT NOT NULL,pillar TEXT NOT NULL,caption TEXT NOT NULL, destination TEXT NOT NULL DEFAULT '',version INTEGER DEFAULT 1)`,
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS studio_entries(id TEXT PRIMARY KEY,card TEXT NOT NULL,kind TEXT NOT NULL,title TEXT NOT NULL,note TEXT NOT NULL,person TEXT NOT NULL,day TEXT NOT NULL,detail TEXT NOT NULL,author TEXT NOT NULL,closed INTEGER NOT NULL DEFAULT 0,version INTEGER NOT NULL DEFAULT 1,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    ),
    db.prepare('CREATE INDEX IF NOT EXISTS studio_entries_card ON studio_entries(card,kind)'),
  ]);
}
export async function studioData(db: any, sales: boolean, financial: boolean, userId: string) {
  const access = sales ? ' AND c.author=?' : '';
  const query = db.prepare(
    'SELECT e.* FROM studio_entries e JOIN creative_cards c ON e.card=c.id WHERE 1=1' +
      access +
      (financial ? '' : " AND e.kind NOT IN ('budget','kol')") +
      ' ORDER BY e.day,e.created,e.id',
  );
  return (await (sales ? query.bind(userId) : query).all()).results.map((r: any) => ({
    ...r,
    detail: JSON.parse(r.detail),
  }));
}
export async function studioWrite(
  path: string,
  b: any,
  db: any,
  u: any,
  row: any,
  lead: boolean,
  sales: boolean,
  people: any[],
  json: any,
) {
  if (sales && row.author !== u.id) bad('Kartu tidak tersedia.', 404);
  if (path === 'creative/details') {
    if (row.stage !== 0) bad('Materi hanya dapat diedit selama produksi atau revisi.', 409);
    if (!lead && ![row.author, row.creator, row.publisher].includes(u.id))
      bad('Akses edit diperlukan.', 403);
    const villa = string(b.villa, 120),
      photo = string(b.photo, 300),
      pillar = string(b.pillar, 120),
      caption = string(b.caption, 3000);
    const v = villas.find(x => x.id === villa);
    if ((villa && !v) || (photo && !v?.photos.includes(photo)))
      bad('Foto dan villa harus sesuai katalog.');
    const destination = string(b.destination, 300);
    if (destination && !pages.some(p => p.path === destination))
      bad('Pilih halaman resmi ubu.team.');
    const stmt =
      Number(b.version) === 0
        ? db
            .prepare(
              'INSERT OR IGNORE INTO studio_details(card,villa,photo,pillar,caption,destination) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM creative_cards WHERE id=? AND stage=0)',
            )
            .bind(row.id, villa, photo, pillar, caption, destination, row.id)
        : db
            .prepare(
              'UPDATE studio_details SET villa=?,photo=?,pillar=?,caption=?,destination=?,version=version+1 WHERE card=? AND version=? AND EXISTS(SELECT 1 FROM creative_cards WHERE id=? AND stage=0)',
            )
            .bind(villa, photo, pillar, caption, destination, row.id, b.version, row.id);
    if (!(await stmt.run()).meta.changes) bad('Detail sudah berubah. Muat ulang.', 409);
    return json({ok: true});
  }
  const kind = string(b.kind, 20, true),
    id = string(b.entry, 64, true);
  if (!types.includes(kind)) bad('Jenis catatan tidak valid.');
  if (moneyTypes.includes(kind) && !lead) bad('Akses koordinator diperlukan.', 403);
  const existing = await db.prepare('SELECT * FROM studio_entries WHERE id=?').bind(id).first();
  if (existing && (existing.card !== row.id || existing.kind !== kind))
    bad('Entri tidak tersedia.', 409);
  if (path === 'creative/close') {
    if (!existing || !['task', 'issue'].includes(kind))
      bad('Tugas atau kendala tidak ditemukan.', 404);
    if (!lead && u.id !== existing.person && u.id !== existing.author)
      bad('Hanya PIC atau koordinator.', 403);
    if (
      !(
        await db
          .prepare('UPDATE studio_entries SET closed=?,version=version+1 WHERE id=? AND version=?')
          .bind(existing.closed ? 0 : 1, id, b.version)
          .run()
      ).meta.changes
    )
      bad('Catatan sudah berubah.', 409);
    return json({ok: true});
  }
  if (path !== 'creative/entry') bad('Tidak ditemukan.', 404);
  if (existing && !lead && existing.author !== u.id) bad('Hanya penulis atau koordinator.', 403);
  if (['event', 'social'].includes(kind) && !lead && row.publisher !== u.id)
    bad('Akses PIC sosmed atau koordinator diperlukan.', 403);
  const title = string(b.title, 180, true),
    note = string(b.note, 3000),
    day = string(b.day, 10, true);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !Number.isFinite(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day
  )
    bad('Tanggal tidak valid.');
  const person = string(b.person || u.id, 120, true);
  if (person !== u.id && !people.some(p => p.id === person)) bad('PIC tidak aktif.');
  const detail: Record<string, number | string> = {};
  for (const key of measured[kind] || []) {
    const value = b.detail?.[key];
    if (
      value == null ||
      value === '' ||
      !Number.isSafeInteger(Number(value)) ||
      Number(value) < 0 ||
      Number(value) > 1e12
    )
      bad('Isi angka nol atau lebih.');
    detail[key] = Number(value);
  }
  if (kind === 'issue') {
    const priority = b.detail?.priority || 'Normal';
    if (!['Normal', 'Tinggi', 'Rendah'].includes(priority)) bad('Prioritas tidak valid.');
    detail.priority = priority;
  }
  if (kind === 'asset') {
    const url = string(b.detail?.url, 1200, true);
    try {
      if (new URL(url).protocol !== 'https:') bad('Gunakan tautan HTTPS.');
    } catch {
      bad('Gunakan tautan HTTPS.');
    }
    detail.url = url;
  }
  const data = JSON.stringify(detail);
  if (
    existing &&
    Number(b.version) === 0 &&
    existing.author === u.id &&
    existing.title === title &&
    existing.note === note &&
    existing.day === day &&
    existing.person === person &&
    existing.detail === data
  )
    return json({ok: true});
  const stmt = !b.version
    ? db
        .prepare(
          'INSERT OR IGNORE INTO studio_entries(id,card,kind,title,note,person,day,detail,author) VALUES(?,?,?,?,?,?,?,?,?)',
        )
        .bind(id, row.id, kind, title, note, person, day, data, u.id)
    : db
        .prepare(
          'UPDATE studio_entries SET title=?,note=?,person=?,day=?,detail=?,version=version+1 WHERE id=? AND version=? AND card=? AND kind=?',
        )
        .bind(title, note, person, day, data, id, b.version, row.id, kind);
  if (!(await stmt.run()).meta.changes) bad('Catatan sudah berubah. Muat ulang.', 409);
  return json({ok: true});
}

// Called by the existing signed Google Apps Script outbox poll.
export async function studioReminders(db: any, at = new Date()) {
  const local = new Date(at.getTime() + 7 * 3600000);
  if (local.getUTCHours() < 8) return;
  const day = local.toISOString().slice(0, 10);
  if (
    !(await db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='studio_entries'")
      .first())
  )
    return;
  await ensureHr(db);
  const dueWork = `SELECT c.id AS card,'card-'||c.id AS source,c.title,
    CASE WHEN c.stage=0 THEN c.creator ELSE c.publisher END AS person,
    CASE WHEN c.stage=0 THEN c.due ELSE substr(COALESCE(c.scheduled,c.target),1,10) END AS due
    FROM creative_cards c WHERE c.stage IN (0,2,3)
    UNION ALL SELECT e.card,'entry-'||e.id,e.title,e.person,e.day FROM studio_entries e
    WHERE e.kind IN ('task','issue') AND e.closed=0`;
  await db
    .prepare(
      `INSERT OR IGNORE INTO maker_notifications(id,recipient,kind,title,body,target,created)
    SELECT 'studio-'||w.source||'-'||w.person||'-'||?,w.person,'studio-due','Tenggat Studio Kreatif',
    w.title||' · '||w.due,w.card,? FROM (${dueWork}) w JOIN members m ON m.id=w.person
    JOIN creative_cards c ON c.id=w.card LEFT JOIN report_people p ON p.member=m.id
    WHERE m.status='active' AND w.due<=? AND (${capabilityCondition('chief')}
      OR (p.enabled=1 AND (p.division IN ('Creative & Content','Social Media & KOL','Marketing')
      OR (p.division IN ('Sales & CRM','Sales Distribution','Sales') AND c.author=m.id))))`,
    )
    .bind(day, Math.floor(at.getTime() / 1000), day)
    .run();
}
