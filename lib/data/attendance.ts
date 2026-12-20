/** The HR roster determines whether this account is a Tuan Rumah. */
export function attendanceRoster(db: D1Database, member: string, employee: string) {
  return db
    .prepare(
      `SELECT category,active FROM hr_roster
     WHERE member=? OR (member IS NULL AND employee=?)
     ORDER BY CASE WHEN member=? THEN 0 ELSE 1 END,id LIMIT 1`,
    )
    .bind(member, employee, member)
    .first<{category: string; active: number}>();
}
