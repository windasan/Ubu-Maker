import type {Member} from './types';
// SQL extracted without changes. Authorization and HTTP responses belong in lib/api.
import {staffCategorySql, staffNameSql} from '../staff-category';
export function employeeDirectory(db: D1Database) {
  return db
    .prepare(
      `SELECT m.id,m.nickname,m.employee,m.profile,m.status,m.role,h.name hr_name,h.category,
    CASE WHEN h.category IS NULL AND m.employee GLOB 'U01[0-9][0-9][0-9]' THEN 'Kantor' ELSE h.category END staff_category
    FROM members m LEFT JOIN hr_roster h ON h.member=m.id OR (h.member IS NULL AND h.employee=m.employee)
    UNION ALL SELECT h.id,h.name,h.employee,'{}',CASE WHEN h.active=0 THEN 'disabled' ELSE 'unregistered' END,NULL,h.name,h.category,h.category FROM hr_roster h
    WHERE NOT EXISTS (SELECT 1 FROM members m WHERE m.id=h.member OR m.employee=h.employee)
    ORDER BY nickname COLLATE NOCASE`,
    )
    .all<any>();
}

export function teamMembers(db: D1Database) {
  return db
    .prepare(
      `SELECT m.*,${staffNameSql} display_name,${staffCategorySql} FROM members m ORDER BY created DESC`,
    )
    .all<any>();
}

export function memberById(db: D1Database, member: string) {
  return db.prepare('SELECT * FROM members WHERE id=?').bind(member).first<Member>();
}

export function updateTeamMember(db: D1Database, status: string, role: string, member: string) {
  return db.batch([
    db.prepare('UPDATE members SET status=?,role=? WHERE id=?').bind(status, role, member),
    db.prepare('DELETE FROM sessions WHERE member=?').bind(member),
  ]);
}

export function resetTarget(db: D1Database, member: string) {
  return db.prepare('SELECT * FROM members WHERE id=?').bind(member).first<Member>();
}

export function replaceRecoveryToken(
  db: D1Database,
  member: string,
  tokenHash: string,
  expires: number,
) {
  return db.batch([
    // Only the newest recovery link stays usable.
    db.prepare('DELETE FROM resets WHERE member=?').bind(member),
    db.prepare('INSERT INTO resets VALUES (?,?,?)').bind(tokenHash, member, expires),
  ]);
}

export function deleteRecoveryToken(db: D1Database, tokenHash: string) {
  return db.prepare('DELETE FROM resets WHERE token=?').bind(tokenHash).run();
}
