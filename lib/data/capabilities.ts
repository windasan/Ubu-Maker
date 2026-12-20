export function overrides(db: D1Database, member: string) {
  return db
    .prepare('SELECT capability,granted FROM capabilities WHERE member=?')
    .bind(member)
    .all<{capability: string; granted: number}>();
}

export function memberIdentity(db: D1Database, member: string) {
  return db
    .prepare('SELECT employee FROM members WHERE id=?')
    .bind(member)
    .first<{employee: string}>();
}

export function employees(db: D1Database, condition: string) {
  return db
    .prepare(
      `SELECT m.employee FROM members m WHERE m.status='active' AND (${condition}) ORDER BY m.employee`,
    )
    .all<{employee: string}>();
}
