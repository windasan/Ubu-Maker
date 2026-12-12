import {env} from 'cloudflare:workers';
const fail = (message: string, status = 400): never => {
  throw Object.assign(new Error(message), {status});
};
const validDate = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !isNaN(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
export async function activityLog(req: Request, u: any) {
  if (u.role !== 'super_admin') fail('Log Report hanya untuk super admin.', 403);
  const url = new URL(req.url),
    today = new Date().toLocaleDateString('en-CA', {timeZone: 'Asia/Jakarta'}),
    start = new Date(Date.parse(today + 'T00:00:00Z') - 29 * 86400000).toISOString().slice(0, 10);
  const from = url.searchParams.get('from') || start,
    to = url.searchParams.get('to') || today,
    kind = url.searchParams.get('kind') || '',
    q = (url.searchParams.get('q') || '').trim().slice(0, 100);
  if (!validDate(from) || !validDate(to) || from > to) fail('Rentang tanggal tidak valid.');
  if (!['', 'account', 'report', 'setting'].includes(kind)) fail('Kategori log tidak valid.');
  const args: any[] = [
    Math.floor(Date.parse(from + 'T00:00:00+07:00') / 1000),
    Math.floor(Date.parse(to + 'T00:00:00+07:00') / 1000) + 86400,
  ];
  const conditions = ['e.created>=?', 'e.created<?'];
  if (kind) {
    conditions.push('e.kind=?');
    args.push(kind);
  }
  if (q) {
    conditions.push(
      "instr(lower(coalesce(a.nickname,'')||' '||coalesce(t.nickname,e.target)||' '||e.action||' '||e.report_date),lower(?))>0",
    );
    args.push(q);
  }
  const cursor = url.searchParams.get('cursor');
  if (cursor) {
    const m = cursor.match(/^(\d{1,12})\|([a-z]+:[\w-]{1,100})$/);
    if (!m) fail('Halaman log tidak valid.');
    conditions.push('(e.created<? OR (e.created=? AND e.id<?))');
    args.push(Number(m[1]), Number(m[1]), m[2]);
  }
  const sql = `WITH events AS (
 SELECT 'account:'||id id,'account' kind,actor,action,target,created,'' report_date,NULL version FROM audit
 UNION ALL SELECT 'setting:'||id,'setting',actor,action,target,created,'',NULL FROM report_admin_events
 UNION ALL SELECT 'report:'||e.id,'report',e.actor,e.action,r.member,e.created,r.date,e.version FROM report_events e JOIN daily_reports r ON r.id=e.report
 ) SELECT e.*,coalesce(a.nickname,'Akun tidak tersedia') actor_name,coalesce(t.nickname,e.target) target_name FROM events e LEFT JOIN members a ON a.id=e.actor LEFT JOIN members t ON t.id=e.target WHERE ${conditions.join(' AND ')} ORDER BY e.created DESC,e.id DESC LIMIT 51`;
  const result = await (env as any).DB.prepare(sql)
      .bind(...args)
      .all(),
    rows = result.results.slice(0, 50),
    last = rows[rows.length - 1];
  return new Response(
    JSON.stringify({
      rows,
      next: result.results.length > 50 ? last.created + '|' + last.id : null,
      from,
      to,
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'private, no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    },
  );
}
