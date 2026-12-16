import {
  json,
  fail,
  hash,
  random,
  log,
  safe,
  db,
  now,
  directoryAccess,
  E,
  Ctx,
  Route,
} from './_context';
import {staffCategorySql, staffNameSql} from '../staff-category';
import {setEmployment} from '../employment';
import {onboardingGate} from '../employee-onboarding';
import {automationStatus, sendRecoveryEmail} from '../team-automation';

export const employees: Route = {
  path: 'employees',
  method: 'GET',
  auth: 'member',
  handler: async ({u}: Ctx) => {
    const access = await directoryAccess(u);
    if (!access.view) fail('Akses tidak diizinkan.', 403);
    const rows = await db()
      .prepare(
        `SELECT m.id,m.nickname,m.employee,m.profile,m.status,m.role,h.name hr_name,h.category,
    CASE WHEN h.category IS NULL AND m.employee GLOB 'U01[0-9][0-9][0-9]' THEN 'Kantor' ELSE h.category END staff_category
    FROM members m LEFT JOIN hr_roster h ON h.member=m.id OR (h.member IS NULL AND h.employee=m.employee)
    UNION ALL SELECT h.id,h.name,h.employee,'{}',CASE WHEN h.active=0 THEN 'disabled' ELSE 'unregistered' END,NULL,h.name,h.category,h.category FROM hr_roster h
    WHERE NOT EXISTS (SELECT 1 FROM members m WHERE m.id=h.member OR m.employee=h.employee)
    ORDER BY nickname COLLATE NOCASE`,
      )
      .all();
    return json({
      canManage: access.manage,
      members: rows.results
        .filter((r: any) => r.staff_category !== 'Arsip duplikat')
        .map((r: any) => {
          const p = JSON.parse(r.profile);
          return {
            id: r.id,
            name:
              (p.fullName || r.hr_name || r.nickname) +
              (r.staff_category === 'Internship' ? ' (i)' : ''),
            category: r.staff_category,
            nickname: r.nickname,
            employee: r.employee,
            jobTitle: p.jobTitle || r.category,
            level: p.officeLevel,
            contract: p.employeeStatus,
            joinDate: p.joinDate || null,
            status: r.status,
            canChange: access.manage && r.id !== u.id && r.role !== 'super_admin',
          };
        }),
    });
  },
};

export const employeesAccess: Route = {
  path: 'employees/access',
  method: 'POST',
  auth: 'member',
  handler: async ({b, u}: Ctx) => {
    await onboardingGate(u);
    return json(await setEmployment(db(), u, b, fail));
  },
};

export const team: Route = {
  path: 'team',
  method: 'GET',
  auth: {roles: ['super_admin', 'admin']},
  handler: async (): Promise<Response> => {
    const r = await db()
      .prepare(
        `SELECT m.*,${staffNameSql} display_name,${staffCategorySql} FROM members m ORDER BY created DESC`,
      )
      .all();
    return json({
      members: await Promise.all(
        r.results
          .filter((m: any) => m.category !== 'Arsip duplikat')
          .map(async (m: any) => ({
            ...(await safe(m)),
            nickname: m.display_name,
            category: m.category,
          })),
      ),
    });
  },
};

export const teamUpdate: Route = {
  path: 'team/update',
  method: 'POST',
  auth: {roles: ['super_admin', 'admin']},
  handler: async ({b, u}: Ctx) => {
    const target = await db()
      .prepare('SELECT * FROM members WHERE id=?')
      .bind(String(b.id))
      .first();
    if (!target) fail('Akun tidak ditemukan.', 404);
    if (target.role === 'super_admin') fail('Akun pemilik tidak dapat diubah di sini.', 403);
    if (
      !['active', 'pending', 'disabled'].includes(b.status) ||
      !['admin', 'supervisor', 'user'].includes(b.role)
    )
      fail('Peran/status tidak valid.');
    if (u.role !== 'super_admin' && (target.role === 'admin' || b.role === 'admin'))
      fail('Hanya Kunto dapat menetapkan admin.', 403);
    if (target.status !== b.status)
      fail('Ubah status melalui Data Pegawai → Status pegawai dan isi alasannya.', 409);
    await db().batch([
      db().prepare('UPDATE members SET status=?,role=? WHERE id=?').bind(b.status, b.role, b.id),
      db().prepare('DELETE FROM sessions WHERE member=?').bind(b.id),
    ]);
    await log(u, 'member.update', b.id);
    return json({ok: true});
  },
};

export const teamReset: Route = {
  path: 'team/reset',
  method: 'POST',
  auth: {roles: ['super_admin', 'admin']},
  handler: async ({b, u}: Ctx) => {
    const t = await db().prepare('SELECT * FROM members WHERE id=?').bind(String(b.id)).first();
    if (!t || t.role === 'super_admin' || (t.role === 'admin' && u.role !== 'super_admin'))
      fail('Reset ini tidak diizinkan.', 403);
    if (!automationStatus(E()).configured)
      fail('Pemulihan email belum aktif. Hubungkan Apps Script Ubu Maker terlebih dahulu.', 503);
    const token = random(),
      digest = await hash(token);
    await db().batch([
      // Only the newest recovery link stays usable.
      db().prepare('DELETE FROM resets WHERE member=?').bind(t.id),
      db()
        .prepare('INSERT INTO resets VALUES (?,?,?)')
        .bind(digest, t.id, now() + 1800),
    ]);
    try {
      await sendRecoveryEmail(E(), t, token);
    } catch {
      await db().prepare('DELETE FROM resets WHERE token=?').bind(digest).run();
      fail('Email belum dapat dikirim. Silakan coba lagi.', 503);
    }
    await log(u, 'password.recovery.emailed', t.id);
    return json({
      message:
        'Instruksi pemulihan dikirim ke email terdaftar, dengan CC ke HR dan Ubu Maker. Berlaku 30 menit.',
    });
  },
};

export const nicknames: Route = {
  path: 'nicknames',
  method: 'GET',
  handler: async (): Promise<Response> => json({nicknames: []}),
};
