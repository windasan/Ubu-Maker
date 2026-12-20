import type {Member} from './types';
// SQL extracted without changes. Authorization and HTTP responses belong in lib/api.
export function memberByEmployee(db: D1Database, employee: string) {
  return db
    .prepare('SELECT * FROM members WHERE employee=? COLLATE NOCASE')
    .bind(employee)
    .first<Member>();
}

export function createSession(db: D1Database, tokenHash: string, member: string, expires: number) {
  return db.prepare('INSERT INTO sessions VALUES (?,?,?)').bind(tokenHash, member, expires).run();
}

export function deleteSession(db: D1Database, tokenHash: string) {
  return db.prepare('DELETE FROM sessions WHERE token=?').bind(tokenHash).run();
}

export function changePassword(db: D1Database, passwordHash: string, member: string) {
  return db.batch([
    db.prepare('UPDATE members SET password=? WHERE id=?').bind(passwordHash, member),
    db.prepare('DELETE FROM sessions WHERE member=?').bind(member),
    db.prepare('DELETE FROM resets WHERE member=?').bind(member),
  ]);
}

export function completePasswordOnboarding(db: D1Database, member: string) {
  return db
    .prepare(
      'UPDATE employee_onboarding SET password_changed=1,invite_hash=NULL,invite_token=NULL,expires=0 WHERE member=?',
    )
    .bind(member)
    .run();
}

export function markOwnerPasswordSetup(db: D1Database, key: string, expires: number) {
  return db
    .prepare('INSERT OR IGNORE INTO limits(key,count,expires) VALUES (?,1,?)')
    .bind(key, expires)
    .run();
}

export function activeMemberByEmail(db: D1Database, email: string, status: string) {
  return db
    .prepare('SELECT * FROM members WHERE lower(email)=? AND status=?')
    .bind(email, status)
    .first<Member>();
}

export function incrementRecoveryLimit(db: D1Database, key: string, expires: number) {
  return db
    .prepare(
      'INSERT INTO limits(key,count,expires) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count',
    )
    .bind(key, expires)
    .first<any>();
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

export function deleteRecoveryLimit(db: D1Database, key: string) {
  return db.prepare('DELETE FROM limits WHERE key=?').bind(key).run();
}

export function consumeRecoveryToken(db: D1Database, tokenHash: string, currentTime: number) {
  return db
    .prepare('DELETE FROM resets WHERE token=? AND expires>? RETURNING member')
    .bind(tokenHash, currentTime)
    .first<any>();
}

export function resetPassword(db: D1Database, passwordHash: string, member: string) {
  return db.batch([
    db.prepare('UPDATE members SET password=? WHERE id=?').bind(passwordHash, member),
    db.prepare('DELETE FROM sessions WHERE member=?').bind(member),
    db.prepare('DELETE FROM resets WHERE member=?').bind(member),
  ]);
}

export function completeRecoveryOnboarding(db: D1Database, member: string) {
  return db
    .prepare(
      'UPDATE employee_onboarding SET password_changed=1,invite_hash=NULL,invite_token=NULL,expires=0 WHERE member=?',
    )
    .bind(member)
    .run();
}

export function memberById(db: D1Database, member: string) {
  return db.prepare('SELECT * FROM members WHERE id=?').bind(member).first<Member>();
}

export function ensureProfileState(db: D1Database, member: string) {
  return db.prepare('INSERT OR IGNORE INTO profile_state(member) VALUES (?)').bind(member).run();
}

export function unlockProfile(
  db: D1Database,
  sessionHash: string,
  member: string,
  expires: number,
) {
  return db
    .prepare(
      'INSERT INTO profile_unlocks VALUES (?,?,?) ON CONFLICT(session) DO UPDATE SET member=excluded.member,expires=excluded.expires',
    )
    .bind(sessionHash, member, expires)
    .run();
}

export function insertMember(
  db: D1Database,
  id: string,
  nickname: string,
  employee: string,
  email: string,
  profile: string,
  passwordHash: string,
  role: string,
  status: string,
  created: number,
) {
  return db
    .prepare(
      'INSERT INTO members(id,nickname,employee,email,profile,password,role,status,created) VALUES (?,?,?,?,?,?,?,?,?)',
    )
    .bind(id, nickname, employee, email, profile, passwordHash, role, status, created)
    .run();
}

export function memberProfile(db: D1Database, member: string) {
  return db.prepare('SELECT profile FROM members WHERE id=?').bind(member).first<any>();
}

export function updatePreferredName(db: D1Database, name: string, member: string) {
  return db
    .prepare("UPDATE members SET profile=json_set(profile,'$.preferredName',?) WHERE id=?")
    .bind(name, member)
    .run();
}
