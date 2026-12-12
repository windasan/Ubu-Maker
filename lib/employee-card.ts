import {env} from 'cloudflare:workers';
import {staffCategorySql, staffNameSql} from './staff-category';
export async function employeeCard(
  req: Request,
  path: string,
  b: any,
  u: any,
  db: any,
  json: any,
  fail: any,
) {
  if (u.status !== 'active') fail('Akun tidak aktif.', 403);
  if (path === 'employee-card/photo' && req.method === 'GET') {
    const p = JSON.parse(u.profile || '{}'),
      meta = p.media?.photo;
    if (!meta?.key) fail('Foto belum tersedia.', 404);
    const object = await (env as any).BUCKET?.get(meta.key);
    if (!object) fail('Foto belum tersedia.', 404);
    return new Response(object.body, {
      headers: {
        'Content-Type': meta.type,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  }
  if (path === 'employee-card/view' && req.method === 'GET') {
    const r = await db
      .prepare(
        'SELECT ' + staffCategorySql + ', ' + staffNameSql + ' AS name FROM members m WHERE m.id=?',
      )
      .bind(u.id)
      .first();
    const p = JSON.parse(u.profile || '{}');
    return json({
      member: u.id,
      name: p.fullName || r.name,
      nick: p.preferredName || u.nickname,
      employee: u.employee,
      category: r.category,
      join: p.joinDate || '',
      photo: !!p.media?.photo,
      gender: ['male', 'female'].includes(p.gender) ? p.gender : null,
    });
  }
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS maker_card_tokens(member TEXT PRIMARY KEY,token TEXT UNIQUE,expires INTEGER)',
    )
    .run();
  if (path === 'employee-card/token' && req.method === 'POST') {
    const token = crypto.randomUUID(),
      expires = Date.now() + 45000;
    await db
      .prepare('INSERT OR REPLACE INTO maker_card_tokens VALUES(?,?,?)')
      .bind(u.id, token, expires)
      .run();
    return json({token, expires});
  }
  if (path === 'employee-card/verify' && req.method === 'POST') {
    if (!['U01002', 'U01003', 'U01009'].includes(u.employee)) fail('Khusus pengelola.', 403);
    const r = await db
      .prepare(
        "SELECT m.employee FROM maker_card_tokens t JOIN members m ON m.id=t.member WHERE t.token=? AND t.expires>? AND m.status='active'",
      )
      .bind(String(b.token || ''), Date.now())
      .first();
    return json({valid: !!r, employee: r?.employee || null});
  }
  fail('Tidak tersedia.', 404);
}
