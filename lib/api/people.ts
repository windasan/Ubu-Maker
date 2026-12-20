import * as data from '../data/people';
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
    const rows = await data.employeeDirectory(db());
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
    const r = await data.teamMembers(db());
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
    const target = await data.memberById(db(), String(b.id));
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
    await data.updateTeamMember(db(), b.status, b.role, b.id);
    await log(u, 'member.update', b.id);
    return json({ok: true});
  },
};

export const teamReset: Route = {
  path: 'team/reset',
  method: 'POST',
  auth: {roles: ['super_admin', 'admin']},
  handler: async ({b, u}: Ctx) => {
    const t = await data.resetTarget(db(), String(b.id));
    if (!t || t.role === 'super_admin' || (t.role === 'admin' && u.role !== 'super_admin'))
      fail('Reset ini tidak diizinkan.', 403);
    if (!automationStatus(E()).configured)
      fail('Pemulihan email belum aktif. Hubungkan Apps Script Ubu Maker terlebih dahulu.', 503);
    const token = random(),
      digest = await hash(token);
    await data.replaceRecoveryToken(db(), t.id, digest, now() + 1800);
    try {
      await sendRecoveryEmail(E(), t, token);
    } catch {
      await data.deleteRecoveryToken(db(), digest);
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
  auth: 'public',
  path: 'nicknames',
  method: 'GET',
  handler: async (): Promise<Response> => json({nicknames: []}),
};
