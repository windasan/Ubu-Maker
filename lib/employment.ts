import {hasCapability} from './capabilities';
import {ensureDesk, submitEmployee} from './hr-desk';
import {hrAccess} from './hr-access';
import {isHR} from './private-profile';
export const employmentReasons = [
  'Mengundurkan diri',
  'Kontrak selesai',
  'Internship selesai',
  'Kedisiplinan',
  'Lainnya',
];
export const canEmployment = async (u: any) =>
  hasCapability(u, 'employment_manage') || (await isHR(u));
export async function employmentTarget(db: any, id: string) {
  const r = await db
    .prepare("SELECT * FROM hr_roster WHERE (id=? OR member=?) AND category<>'Arsip duplikat'")
    .bind(id, id)
    .first();
  const m = await db
    .prepare(
      'SELECT id,role,status,employee FROM members WHERE id=? OR (employee=? AND ? IS NOT NULL)',
    )
    .bind(r?.member || id, r?.employee || null, r?.employee || null)
    .first();
  if (!r && !m) return null;
  const key = r?.id || m.id,
    s = await db.prepare('SELECT * FROM employment_status WHERE id=?').bind(key).first();
  return {
    key,
    r,
    m,
    active: (!r || !!r.active) && (!m || m.status === 'active'),
    version: s?.version || 0,
    reason: s?.reason || '',
    note: s?.note || '',
    updated: s?.updated || null,
  };
}
export async function setEmployment(
  db: any,
  u: any,
  b: any,
  fail: (message: string, status?: number) => never,
) {
  if ((await hrAccess(db, u)).team) {
    await ensureDesk(db);
    if (typeof b.active !== 'boolean' || !Number.isInteger(b.version))
      fail('Muat ulang status pegawai.');
    const t = await employmentTarget(db, String(b.id || ''));
    if (!t) fail('Pegawai tidak ditemukan.', 404);
    if (t.version !== b.version) fail('Status telah berubah. Muat ulang daftar.', 409);
    if (t.m && (t.m.id === u.id || t.m.role === 'super_admin')) fail('Akun ini dilindungi.', 403);
    if (
      (!b.active && !employmentReasons.includes(b.reason)) ||
      (b.active && !String(b.note || '').trim()) ||
      (b.reason === 'Lainnya' && !String(b.note || '').trim())
    )
      fail('Lengkapi alasan perubahan status.');
    const revision = await db
      .prepare('SELECT version FROM hr_revisions WHERE id=?')
      .bind(t.key)
      .first();
    return submitEmployee(db, u, {
      id: t.key,
      version: revision?.version || 0,
      data: {},
      active: b.active,
      reason: b.reason,
      note: String(b.note || b.reason || 'Perubahan status'),
    });
  }
  if (!(await canEmployment(u))) fail('Khusus Kunto, Nandar dan HR.', 403);
  if (typeof b.active !== 'boolean' || !Number.isInteger(b.version) || b.version < 0)
    fail('Muat ulang status pegawai.');
  const t = await employmentTarget(db, String(b.id || ''));
  if (!t) fail('Pegawai tidak ditemukan.', 404);
  if (t.m && (t.m.id === u.id || t.m.role === 'super_admin')) fail('Akun ini dilindungi.', 403);
  if (t.version !== b.version) fail('Status telah berubah. Muat ulang daftar.', 409);
  const reason = String(b.reason || '').trim(),
    note = String(b.note || '').trim();
  if (
    (!b.active && !employmentReasons.includes(reason)) ||
    note.length > 1000 ||
    (!b.active && reason === 'Lainnya' && !note) ||
    (b.active && !note)
  )
    fail('Lengkapi alasan perubahan status.');
  const marker = crypto.randomUUID(),
    time = Math.floor(Date.now() / 1000),
    guard = 'EXISTS(SELECT 1 FROM employment_status WHERE id=? AND marker=?)';
  const statements = [
    db
      .prepare(
        'INSERT INTO employment_status(id,active,reason,note,version,updated,actor,marker) SELECT ?,?,?,?,?,?,?,? WHERE (?=0 OR EXISTS(SELECT 1 FROM employment_status WHERE id=? AND version=?)) ON CONFLICT(id) DO UPDATE SET active=excluded.active,reason=excluded.reason,note=excluded.note,version=employment_status.version+1,updated=excluded.updated,actor=excluded.actor,marker=excluded.marker WHERE employment_status.version=?',
      )
      .bind(
        t.key,
        b.active ? 1 : 0,
        b.active ? 'Diaktifkan kembali' : reason,
        note,
        1,
        time,
        u.id,
        marker,
        b.version,
        t.key,
        b.version,
        b.version,
      ),
  ];
  if (t.r)
    statements.push(
      db
        .prepare('UPDATE hr_roster SET active=? WHERE id=? AND ' + guard)
        .bind(b.active ? 1 : 0, t.r.id, t.key, marker),
    );
  if (t.m) {
    statements.push(
      db
        .prepare('UPDATE members SET status=? WHERE id=? AND ' + guard)
        .bind(b.active ? 'active' : 'disabled', t.m.id, t.key, marker),
    );
    for (const table of ['sessions', 'resets', 'profile_unlocks'])
      statements.push(
        db
          .prepare('DELETE FROM ' + table + ' WHERE member=? AND ' + guard)
          .bind(t.m.id, t.key, marker),
      );
    statements.push(
      db
        .prepare(
          'UPDATE employee_onboarding SET invite_token=NULL,invite_hash=NULL,expires=0,sent=0 WHERE member=? AND ' +
            guard,
        )
        .bind(t.m.id, t.key, marker),
    );
  }
  statements.push(
    db
      .prepare(
        'INSERT INTO employment_events(id,target,member,active,reason,note,actor,created) SELECT ?,?,?,?,?,?,?,? WHERE ' +
          guard,
      )
      .bind(
        crypto.randomUUID(),
        t.key,
        t.m?.id || null,
        b.active ? 1 : 0,
        b.active ? 'Diaktifkan kembali' : reason,
        note,
        u.id,
        time,
        t.key,
        marker,
      ),
  );
  statements.push(
    db
      .prepare('INSERT INTO audit(id,actor,action,target,created) SELECT ?,?,?,?,? WHERE ' + guard)
      .bind(
        crypto.randomUUID(),
        u.id,
        b.active ? 'member.login.enabled' : 'member.login.disabled',
        t.m?.id || t.key,
        time,
        t.key,
        marker,
      ),
  );
  const result = await db.batch(statements);
  if (result[0].meta.changes !== 1) fail('Status telah berubah. Muat ulang daftar.', 409);
  return {ok: true, active: b.active, version: b.version + 1};
}
