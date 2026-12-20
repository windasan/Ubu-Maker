import {hasCapability, withCapabilities, capabilityCondition} from './capabilities';
export async function hrAccess(db: any, u: any) {
  u = await withCapabilities(db, u);
  const p = await db
    .prepare('SELECT division,level,enabled FROM report_people WHERE member=?')
    .bind(u.id)
    .first();
  const team = !!p?.enabled && ['HR', 'HR & GA'].includes(p.division) && p.level !== 'intern';
  const owner = hasCapability(u, 'owner') && u.role === 'super_admin';
  const supervisor =
    team &&
    (hasCapability(u, 'hr_supervisor') ||
      ['hr', 'spv', 'manager', 'general_manager'].includes(p.level));
  return {
    team: team || owner,
    approve: supervisor || owner,
    view: team || owner || hasCapability(u, 'hr_view'),
    owner,
  };
}
export function hrFail(s: string, status = 400): never {
  throw Object.assign(new Error(s), {status});
}
export async function ensureHr(db: any) {
  await db.batch([
    db.prepare(
      "CREATE TABLE IF NOT EXISTS hr_changes(id TEXT PRIMARY KEY,kind TEXT NOT NULL,target TEXT NOT NULL,payload TEXT NOT NULL,before_data TEXT NOT NULL,version INTEGER NOT NULL,actor TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',reviewer TEXT,note TEXT NOT NULL,review_note TEXT NOT NULL DEFAULT '',marker TEXT NOT NULL DEFAULT '',created INTEGER NOT NULL,updated INTEGER NOT NULL)",
    ),
    db.prepare(
      "CREATE UNIQUE INDEX IF NOT EXISTS hr_change_pending ON hr_changes(kind,target) WHERE status='pending'",
    ),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS hr_revisions(id TEXT PRIMARY KEY,version INTEGER NOT NULL DEFAULT 0,marker TEXT NOT NULL DEFAULT '')",
    ),
    db.prepare(
      'CREATE TABLE IF NOT EXISTS maker_notifications(id TEXT PRIMARY KEY,recipient TEXT NOT NULL,kind TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,target TEXT NOT NULL,created INTEGER NOT NULL,seen INTEGER NOT NULL DEFAULT 0)',
    ),
    db.prepare(
      'CREATE INDEX IF NOT EXISTS maker_notifications_recipient ON maker_notifications(recipient,created)',
    ),
  ]);
}
export async function noticeStatements(
  db: any,
  recipients: string[],
  kind: string,
  title: string,
  body: string,
  target: string,
) {
  const rows = (
    await db
      .prepare(
        'SELECT id FROM members WHERE employee IN (' +
          recipients.map(() => '?').join(',') +
          ") AND status='active'",
      )
      .bind(...recipients)
      .all()
  ).results;
  return rows.map((r: any) =>
    db
      .prepare(
        'INSERT INTO maker_notifications(id,recipient,kind,title,body,target,created) VALUES(?,?,?,?,?,?,?)',
      )
      .bind(crypto.randomUUID(), r.id, kind, title, body, target, Math.floor(Date.now() / 1000)),
  );
}
export async function hrSupervisors(db: any) {
  return (
    await db
      .prepare(
        `SELECT m.employee FROM members m JOIN report_people p ON p.member=m.id WHERE m.status='active' AND p.enabled=1 AND p.division IN ('HR','HR & GA') AND (${capabilityCondition('hr_supervisor')} OR p.level IN ('hr','spv','manager','general_manager'))`,
      )
      .all()
  ).results.map((r: any) => r.employee);
}
