export const confirmedSchemes: Record<string, string> = {
  'BV Wirokerten': 'Semi',
  'UV Asharaya': 'Nonaktif',
  'UV Nayan': 'Nonaktif',
};
const digest = async (s: string) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))),
    x => x.toString(16).padStart(2, '0'),
  ).join('');
export async function ownerRequests(db: any) {
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS maintenance_owner (token TEXT PRIMARY KEY, villa TEXT NOT NULL, sender TEXT NOT NULL, phone TEXT NOT NULL, details TEXT NOT NULL, expires INTEGER NOT NULL, response TEXT, submitted TEXT)',
    )
    .run();
}
const valid = (v: any, max: number) => typeof v === 'string' && !!v.trim() && v.length <= max;
export async function ownerReview(req: Request, path: string, b: any, db: any, json: any) {
  if (
    req.method !== 'POST' ||
    !['owner-review/read', 'owner-review/submit'].includes(path) ||
    !/^([a-f0-9]{64})$/.test(b.token || '')
  )
    return json({error: 'Tautan tidak valid.'}, 400);
  await ownerRequests(db);
  const key = await digest(b.token),
    now = Date.now();
  const row = await db
    .prepare(
      'SELECT villa,details,response,submitted FROM maintenance_owner WHERE token=? AND expires>?',
    )
    .bind(key, now)
    .first();
  if (!row) return json({error: 'Tautan tidak ditemukan atau sudah kedaluwarsa.'}, 404);
  if (path.endsWith('/submit')) {
    if (
      !['Setuju', 'Minta revisi', 'Tolak'].includes(b.decision) ||
      !valid(b.name, 100) ||
      typeof b.note !== 'string' ||
      b.note.length > 1200 ||
      (b.decision !== 'Setuju' && !b.note.trim())
    )
      return json({error: 'Lengkapi nama, keputusan dan catatan revisi atau penolakan.'}, 400);
    const result = await db
      .prepare(
        'UPDATE maintenance_owner SET response=?,submitted=? WHERE token=? AND response IS NULL AND expires>?',
      )
      .bind(
        JSON.stringify({name: b.name.trim(), decision: b.decision, note: b.note.trim()}),
        new Date().toISOString(),
        key,
        Date.now(),
      )
      .run();
    if (!result.meta.changes) return json({error: 'Tautan sudah dijawab atau kedaluwarsa.'}, 409);
    return json({ok: true});
  }
  return json({
    villa: row.villa,
    details: JSON.parse(row.details),
    decision: row.response ? JSON.parse(row.response).decision : null,
    submitted: row.submitted,
  });
}
export async function ownerOffice(
  req: Request,
  path: string,
  b: any,
  u: any,
  db: any,
  json: any,
  scheme: string,
  allowed: boolean,
) {
  if (!allowed) return json({error: 'Khusus pengelola operasional.'}, 403);
  await ownerRequests(db);
  if (path === 'maintenance/owner-list' && req.method === 'GET') {
    const villa = new URL(req.url).searchParams.get('villa') || '';
    const rows = (
      await db
        .prepare(
          'SELECT details,expires,response,submitted FROM maintenance_owner WHERE villa=? ORDER BY rowid DESC LIMIT 50',
        )
        .bind(villa)
        .all()
    ).results;
    return json({
      rows: rows.map((r: any) => ({
        details: JSON.parse(r.details),
        expires: r.expires,
        response: r.response ? JSON.parse(r.response) : null,
        submitted: r.submitted,
      })),
    });
  }
  if (path !== 'maintenance/owner-create' || req.method !== 'POST' || scheme !== 'Semi')
    return json({error: 'Pilih villa Semi Operate.'}, 400);
  const phone = String(b.phone || '')
    .replace(/[\s()+-]/g, '')
    .replace(/^0/, '62');
  if (
    !/^[1-9][0-9]{7,14}$/.test(phone) ||
    !valid(b.reference, 100) ||
    !valid(b.work, 1600) ||
    !valid(b.pic, 120) ||
    !valid(b.schedule, 120) ||
    !Number.isSafeInteger(b.cost) ||
    b.cost < 0
  )
    return json(
      {error: 'Periksa nomor WhatsApp, referensi, pekerjaan, PIC, jadwal dan estimasi.'},
      400,
    );
  const details = {
    reference: b.reference.trim(),
    work: b.work.trim(),
    pic: b.pic.trim(),
    schedule: b.schedule.trim(),
    cost: b.cost,
  };
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), x =>
    x.toString(16).padStart(2, '0'),
  ).join('');
  await db
    .prepare(
      'INSERT INTO maintenance_owner(token,villa,sender,phone,details,expires) VALUES(?,?,?,?,?,?)',
    )
    .bind(
      await digest(token),
      b.villa,
      u.id,
      phone,
      JSON.stringify(details),
      Date.now() + 7 * 86400000,
    )
    .run();
  return json({
    phone,
    url: new URL('/owner-maintenance.html', req.url).origin + '/owner-maintenance.html#' + token,
  });
}
