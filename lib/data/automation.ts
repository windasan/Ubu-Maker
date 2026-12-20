import type {Member} from './types';
// SQL extracted without changes. Authorization and HTTP responses belong in lib/api.
export function pendingRegistrationCount(db: D1Database) {
  return db
    .prepare(
      "SELECT COUNT(*) count FROM audit a WHERE a.action='registration.email.pending' AND NOT EXISTS (SELECT 1 FROM audit b WHERE b.target=a.target AND b.action='registration.email.sent')",
    )
    .first<any>();
}

export function pendingRegistrations(db: D1Database) {
  return db
    .prepare(
      "SELECT DISTINCT m.id,m.nickname,m.employee,m.email,m.profile FROM members m JOIN audit a ON a.target=m.id AND a.action='registration.email.pending' WHERE NOT EXISTS (SELECT 1 FROM audit b WHERE b.target=m.id AND b.action='registration.email.sent') LIMIT 10",
    )
    .all<any>();
}

export function previewMember(db: D1Database, employee: string) {
  return db.prepare('SELECT * FROM members WHERE employee=?').bind(employee).first<Member>();
}
