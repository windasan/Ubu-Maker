import type {Member} from './types';
// SQL extracted without changes. Authorization and HTTP responses belong in lib/api.
export function incrementLimit(db: D1Database, key: string, expires: number) {
  return db
    .prepare(
      'INSERT INTO limits(key,count,expires) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count',
    )
    .bind(key, expires)
    .first<any>();
}

export function sessionMember(
  db: D1Database,
  tokenHash: string,
  currentTime: number,
  status: string,
) {
  return db
    .prepare(
      'SELECT m.* FROM sessions s JOIN members m ON m.id=s.member WHERE s.token=? AND s.expires>? AND m.status=?',
    )
    .bind(tokenHash, currentTime, status)
    .first<Member>();
}

export function appendAudit(
  db: D1Database,
  id: string,
  actor: string,
  action: string,
  target: string,
  created: number,
) {
  return db
    .prepare('INSERT INTO audit VALUES (?,?,?,?,?)')
    .bind(id, actor, action, target, created)
    .run();
}

export function onboardingSource(db: D1Database, member: string) {
  return db
    .prepare('SELECT source FROM employee_onboarding WHERE member=?')
    .bind(member)
    .first<any>();
}
