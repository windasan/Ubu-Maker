import {ensureStudio, studioData, studioWrite, villas, pages} from './creative-studio';
import {organizationContext} from './organization';
import {staffNameSql} from './staff-category';

const divisions = [
  'Creative & Content',
  'Social Media & KOL',
  'Marketing',
  'Sales & CRM',
  'Sales Distribution',
  'Sales',
];
const leads = ['spv', 'manager', 'general_manager'];
const stages = ['Produksi', 'Review', 'Penjadwalan', 'Terjadwal', 'Tayang'];
const reject = (message: string, status = 400): never => {
  throw Object.assign(new Error(message), {status});
};
function field(value: unknown, max = 200) {
  if (typeof value !== 'string' || !value.trim() || value.length > max)
    reject('Isian belum lengkap atau terlalu panjang.');
  return (value as string).trim();
}
function link(value: unknown) {
  const text = field(value, 1200);
  try {
    if (new URL(text).protocol === 'https:') return text;
  } catch {}
  return reject('Gunakan tautan HTTPS yang valid.');
}
function date(value: unknown) {
  const text = field(value, 10);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(text) ||
    !Number.isFinite(Date.parse(text)) ||
    new Date(text).toISOString().slice(0, 10) !== text
  )
    reject('Tanggal tidak valid.');
  return text;
}
export async function creative(req: Request, path: string, b: any, u: any, db: any, json: any) {
  const org = await organizationContext(db, u);
  const chief = org.chief || org.superAdmin;
  if (!chief && (!org.enabled || !divisions.includes(org.division)))
    reject('Akses tim diperlukan.', 403);
  const lead = chief || (org.department === 'Marketing' && leads.includes(org.level));
  const sales = org.department === 'Sales';
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS creative_cards (
    id TEXT PRIMARY KEY, campaign TEXT NOT NULL, title TEXT NOT NULL, channel TEXT NOT NULL,
    creator TEXT NOT NULL, publisher TEXT NOT NULL, due TEXT NOT NULL, target TEXT NOT NULL,
    brief TEXT NOT NULL, stage INTEGER NOT NULL DEFAULT 0, draft TEXT, published TEXT,
    revision TEXT, version INTEGER NOT NULL DEFAULT 0, scheduled TEXT, author TEXT NOT NULL)`,
    )
    .run();
  const people = (
    await db
      .prepare(
        `SELECT m.id,${staffNameSql} AS name FROM members m JOIN report_people p ON p.member=m.id WHERE m.status='active' AND p.enabled=1 AND p.division IN ('Creative & Content','Social Media & KOL','Marketing') ORDER BY name`,
      )
      .all()
  ).results;
  await ensureStudio(db);
  const scope = sales && !chief ? ' WHERE author=?' : '';
  if (path === 'creative/board' && req.method === 'GET') {
    const query = db.prepare(
      'SELECT c.*,d.villa,d.photo,d.pillar,d.caption,d.destination,COALESCE(d.version,0) AS detailVersion FROM creative_cards c LEFT JOIN studio_details d ON d.card=c.id' +
        scope +
        ' ORDER BY target,due,title',
    );
    const inactive = new Set(
      (await db.prepare("SELECT id FROM reviews WHERE status='inactive'").all()).results.map(
        (v: any) => v.id,
      ),
    );
    return json({
      people,
      villas: villas.filter(v => !inactive.has(v.id)),
      pages,
      entries: await studioData(db, sales && !chief, lead, u.id),
      lead,
      canCreate: lead || sales,
      stages,
      cards: (await (scope ? query.bind(u.id) : query).all()).results,
    });
  }
  if (req.method !== 'POST') reject('Metode tidak diizinkan.', 405);
  if (path === 'creative/create') {
    if (!lead && !sales) reject('Penugasan memerlukan akses koordinator atau Sales.', 403);
    for (const id of [b.creator, b.publisher])
      if (!people.some((p: any) => p.id === id)) reject('Pilih anggota tim yang aktif.');
    const due = date(b.due),
      target = date(b.target);
    if (target < due) reject('Target tayang mendahului tenggat draf.');
    const id = field(b.id, 64);
    await db
      .prepare(
        'INSERT INTO creative_cards(id,campaign,title,channel,creator,publisher,due,target,brief,author) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING',
      )
      .bind(
        id,
        field(b.campaign),
        field(b.title),
        field(b.channel, 50),
        b.creator,
        b.publisher,
        due,
        target,
        field(b.brief, 2000),
        u.id,
      )
      .run();
    return json({ok: true});
  }

  const row = await db
    .prepare('SELECT * FROM creative_cards WHERE id=?')
    .bind(field(b.id, 64))
    .first();
  if (!row) reject('Konten tidak ditemukan.', 404);
  if (path !== 'creative/update')
    return await studioWrite(path, b, db, u, row, lead, sales && !chief, people, json);
  const stage = row.stage;
  if (!(
    (stage === 0 && u.id === row.creator) ||
    (stage === 1 && lead) ||
    ([2, 3].includes(stage) && u.id === row.publisher)
  ))
    reject('Tindakan ini memerlukan PIC tahap terkait.', 403);
  const revise = b.action === 'revise';
  if ((revise && stage !== 1) || !['next', 'revise'].includes(b.action))
    reject('Tindakan tidak valid.');
  let scheduled = row.scheduled;
  if (stage === 2) {
    scheduled = field(b.value, 16);
    if (!/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(scheduled))
      reject('Pilih waktu tayang WIB.');
    date(scheduled.slice(0, 10));
  }
  async function internalDraft() {
    const d = await db
      .prepare('SELECT caption FROM studio_details WHERE card=?')
      .bind(row.id)
      .first();
    if (!d?.caption) reject('Simpan caption/draf di Detail Konten atau isi tautan draf.');
    return 'https://ubu.team/ubu-maker?studio=1&card=' + encodeURIComponent(row.id);
  }
  const change = await db
    .prepare(
      'UPDATE creative_cards SET stage=?,draft=?,published=?,revision=?,scheduled=?,version=version+1 WHERE id=? AND version=? AND stage=?',
    )
    .bind(
      revise ? 0 : stage + 1,
      stage === 0 ? (b.value ? link(b.value) : await internalDraft()) : row.draft,
      stage === 3 ? (b.value ? link(b.value) : null) : row.published,
      revise ? field(b.value, 2000) : row.revision,
      scheduled,
      row.id,
      b.version,
      stage,
    )
    .run();
  if (!change.meta.changes) reject('Kartu sudah berubah. Buka ulang papan.', 409);
  return json({ok: true});
}
