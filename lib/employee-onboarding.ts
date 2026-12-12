import {staffNameSql} from './staff-category';
import {staffCategorySql} from './staff-category';
import {env} from 'cloudflare:workers';
import {automationStatus, recoveryPassword, sendInvitationEmail} from './team-automation';
const E = () => env as any,
  db = () => E().DB,
  now = () => Math.floor(Date.now() / 1000);
const fail = (s: string, status = 400): never => {
  throw Object.assign(new Error(s), {status});
};
const json = (v: any, status = 200, headers: any = {}) =>
  new Response(JSON.stringify(v), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      ...headers,
    },
  });
export const pilotEmployees = ['U01002', 'U01003', 'U01019', 'U01009'];
export async function onboardingState(id: string) {
  return db().prepare('SELECT * FROM employee_onboarding WHERE member=?').bind(id).first();
}
export async function onboardingGate(u: any) {
  const s = await onboardingState(u.id);
  if (s && !s.password_changed) fail('Ganti password terlebih dahulu.', 403);
  if (s && !s.confirmed) fail('Selesaikan verifikasi pertama terlebih dahulu.', 403);
}
export async function completeOnboarding(id: string) {
  await db()
    .prepare('UPDATE employee_onboarding SET confirmed=1 WHERE member=? AND password_changed=1')
    .bind(id)
    .run();
}
export async function onboarding(req: Request, path: string, b: any, h: any) {
  if (path === 'onboarding/refresh' && req.method === 'POST') {
    if (!E().UVI_IMPORT_KEY || !h.constant(String(b.key || ''), E().UVI_IMPORT_KEY))
      fail('Akses tidak diizinkan.', 403);
    const rows = b.records;
    if (
      !Array.isArray(rows) ||
      rows.length !== 23 ||
      new Set(rows.map((r: any) => r.employee)).size !== 23 ||
      new Set(rows.map((r: any) => r.member)).size !== 23
    )
      fail('Data impor tidak lengkap/duplikat.');
    const statements = [];
    for (const r of rows) {
      if (
        !/^U[0-9]{5}$/.test(r.employee) ||
        !r.profile?.fullName ||
        !/^\S+@\S+\.\S+$/.test(r.email)
      )
        fail('Data tidak valid.');
      const previous = await db()
        .prepare(
          'SELECT o.*,m.profile,m.email FROM employee_onboarding o JOIN members m ON m.id=o.member WHERE o.member=?',
        )
        .bind(r.member)
        .first();
      if (!previous || ![r.oldEmployee, r.employee].includes(previous.employee))
        fail('Identitas sumber tidak cocok.', 409);
      const original = JSON.parse(previous.source);
      if (
        original.email.toLowerCase() !== r.email.toLowerCase() ||
        original.profile.fullName.trim().toLowerCase() !== r.profile.fullName.trim().toLowerCase()
      )
        fail('Identitas harus cocok dengan nama dan email sumber.', 409);
      const collision = await db()
        .prepare('SELECT id FROM members WHERE (employee=? OR lower(email)=?) AND id<>?')
        .bind(r.employee, r.email.toLowerCase(), r.member)
        .first();
      if (collision) fail('Employee ID/email telah dipakai akun lain.', 409);
      const profile = {...JSON.parse(previous.profile), ...r.profile};
      const source = {
        ...original,
        employee: r.employee,
        email: r.email,
        profile: {...original.profile, ...r.profile},
        warnings: r.warnings || [],
      };
      statements.push(
        db()
          .prepare('UPDATE members SET employee=?,email=?,profile=? WHERE id=?')
          .bind(r.employee, r.email, JSON.stringify(profile), r.member),
      );
      statements.push(
        db()
          .prepare('UPDATE employee_onboarding SET employee=?,source=? WHERE member=?')
          .bind(r.employee, JSON.stringify(source), r.member),
      );
      if (previous.employee !== r.employee || previous.email !== r.email) {
        statements.push(db().prepare('DELETE FROM sessions WHERE member=?').bind(r.member));
        statements.push(db().prepare('DELETE FROM resets WHERE member=?').bind(r.member));
      }
    }
    statements.push(
      db()
        .prepare('INSERT INTO audit VALUES (?,?,?,?,?)')
        .bind(crypto.randomUUID(), 'office-import', 'onboarding.refreshed', 'office-roster', now()),
    );
    await db().batch(statements);
    return json({updated: rows.length});
  }
  if (path === 'onboarding/bootstrap' && req.method === 'POST') {
    if (!E().UVI_IMPORT_KEY || !h.constant(String(b.key || ''), E().UVI_IMPORT_KEY))
      fail('Akses tidak diizinkan.', 403);
    const rows = b.records;
    if (!Array.isArray(rows) || rows.length !== 23) fail('Sumber impor belum lengkap.', 503);
    let created = 0,
      linked = 0;
    for (const r of rows) {
      if (
        await db()
          .prepare('SELECT employee FROM employee_onboarding WHERE employee=?')
          .bind(r.employee)
          .first()
      )
        continue;
      const matches = (
        await db()
          .prepare(
            'SELECT * FROM members WHERE employee=? OR lower(email)=? OR (?=1 AND lower(nickname)=? AND role=?)',
          )
          .bind(
            r.employee,
            r.email,
            r.employee === 'UVI20200805003' ? 1 : 0,
            'kunto',
            'super_admin',
          )
          .all()
      ).results;
      if (matches.length > 1) fail('Konflik identitas karyawan. Periksa akun melalui HR.', 409);
      const existing = matches[0],
        id = existing?.id || crypto.randomUUID();
      if (!existing) {
        const base = r.nickname;
        let nick = base;
        if (
          await db()
            .prepare('SELECT id FROM members WHERE nickname=? COLLATE NOCASE')
            .bind(nick)
            .first()
        )
          nick = base + ' ' + r.employee.slice(-3);
        await db()
          .prepare(
            'INSERT INTO members(id,nickname,employee,email,profile,password,role,status,created) VALUES (?,?,?,?,?,?,?,?,?)',
          )
          .bind(
            id,
            nick,
            r.employee,
            r.email,
            JSON.stringify(r.profile),
            await h.password(h.random()),
            r.employee === 'UVI20200805003' ? 'super_admin' : 'user',
            'active',
            now(),
          )
          .run();
        created++;
      } else {
        const current = JSON.parse(existing.profile),
          merged = {...r.profile};
        for (const [k, v] of Object.entries(current))
          if (v !== '' && v !== null && v !== undefined && !(Array.isArray(v) && !v.length))
            merged[k] = v;
        if (current.fullName === existing.nickname) merged.fullName = r.profile.fullName;
        await db()
          .prepare('UPDATE members SET profile=?,employee=? WHERE id=?')
          .bind(
            JSON.stringify(merged),
            existing.employee === 'OWNER-KUNTO' ? r.employee : existing.employee,
            id,
          )
          .run();
        linked++;
      }
      await db().batch([
        db()
          .prepare(
            'INSERT OR IGNORE INTO employee_onboarding(employee,member,source) VALUES (?,?,?)',
          )
          .bind(r.employee, id, JSON.stringify(r)),
        db()
          .prepare('INSERT INTO audit VALUES (?,?,?,?,?)')
          .bind(crypto.randomUUID(), 'office-import', 'onboarding.imported', id, now()),
      ]);
    }
    return json({
      created,
      linked,
      total: (await db().prepare('SELECT COUNT(*) count FROM employee_onboarding').first()).count,
    });
  }
  if (path === 'onboarding/activate-wa' && req.method === 'POST') {
    await h.limited(req, 'activate-wa', 8);
    const employee = String(b.employee || '')
        .trim()
        .toUpperCase(),
      token = String(b.token || '');
    if (!/^U01[0-9]{3}$/.test(employee) || !/^([a-f0-9]{64})$/.test(token))
      fail('Undangan tidak valid atau sudah tidak berlaku.', 401);
    const pw = h.validPass(b.password),
      tokenHash = await h.hash(token),
      stamp = now(),
      database = db();
    const guard =
      "employee=? AND invite_token=? AND invite_hash='whatsapp-activation' AND sent>0 AND expires>? AND password_changed=0 AND confirmed=0 AND EXISTS(SELECT 1 FROM members WHERE id=employee_onboarding.member AND status='active')";
    const params = [employee, tokenHash, stamp];
    const found = await database
      .prepare('SELECT member FROM employee_onboarding WHERE ' + guard)
      .bind(...params)
      .first();
    if (!found) fail('Undangan tidak valid atau sudah tidak berlaku.', 401);
    const r = await database.batch([
      database
        .prepare(
          'UPDATE members SET password=? WHERE id=? AND EXISTS(SELECT 1 FROM employee_onboarding WHERE ' +
            guard +
            ')',
        )
        .bind(await h.password(pw), found.member, ...params),
      database
        .prepare(
          'DELETE FROM sessions WHERE member=? AND EXISTS(SELECT 1 FROM employee_onboarding WHERE ' +
            guard +
            ')',
        )
        .bind(found.member, ...params),
      database
        .prepare(
          'DELETE FROM resets WHERE member=? AND EXISTS(SELECT 1 FROM employee_onboarding WHERE ' +
            guard +
            ')',
        )
        .bind(found.member, ...params),
      database
        .prepare(
          "INSERT INTO audit(id,actor,action,target,created) SELECT ?,?,'onboarding.wa.activated',?,? WHERE EXISTS(SELECT 1 FROM employee_onboarding WHERE " +
            guard +
            ')',
        )
        .bind(crypto.randomUUID(), found.member, found.member, stamp, ...params),
      database
        .prepare(
          'UPDATE employee_onboarding SET password_changed=1,invite_token=NULL,invite_hash=NULL,expires=0 WHERE ' +
            guard,
        )
        .bind(...params),
    ]);
    if (!r[0].meta.changes || !r[4].meta.changes)
      fail('Undangan tidak valid atau sudah tidak berlaku.', 401);
    return json({
      message:
        'Password pribadi tersimpan. Silakan masuk dengan ID pegawai untuk melengkapi profil.',
    });
  }
  if (path === 'onboarding/first-login' && req.method === 'POST') {
    await h.limited(req, 'first-login', 8);
    const employee = String(b.employee || '')
      .trim()
      .toUpperCase();
    const rows = (
      await db()
        .prepare(
          'SELECT o.*,m.status FROM employee_onboarding o JOIN members m ON m.id=o.member WHERE o.sent>0 AND o.confirmed=0 AND o.expires>?',
        )
        .bind(now())
        .all()
    ).results;
    const s = rows.find(
      (r: any) => r.employee === employee && r.invite_hash !== 'whatsapp-activation',
    );
    const stored = s?.invite_hash || 'dummy:invalid',
      test = await h.password(String(b.password || '').slice(0, 128), stored.split(':')[0]);
    if (
      !s ||
      s.status !== 'active' ||
      !h.constant(test, stored) ||
      !h.constant(await h.hash(String(b.token || '')), s.invite_token || '')
    )
      fail(
        'Verifikasi gagal. Periksa Employee ID, password sementara, dan tautan undangan; atau minta HR mengirim ulang.',
        401,
      );
    // Keep the invitation usable until the mandatory password change succeeds.
    const u = await db().prepare('SELECT * FROM members WHERE id=?').bind(s.member).first();
    const token = h.random();
    await db()
      .prepare('INSERT INTO sessions VALUES (?,?,?)')
      .bind(await h.hash(token), u.id, now() + 1800)
      .run();
    return json({member: await h.safe(u)}, 200, {
      'Set-Cookie': `ubu_session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=1800`,
    });
  }
  const u = await h.auth(req);
  if (path === 'onboarding/profile' && req.method === 'GET') {
    const s = await onboardingState(u.id);
    if (!s || s.confirmed) fail('Verifikasi pertama sudah selesai.', 409);
    if (!s.password_changed) fail('Ganti password terlebih dahulu.', 403);
    const source = JSON.parse(s.source),
      current = JSON.parse(u.profile),
      profile = {...source.profile};
    for (const [k, v] of Object.entries(current))
      if (v !== '' && v !== null && v !== undefined && !(Array.isArray(v) && !v.length))
        profile[k] = v;
    delete profile.signature;
    const state = await db()
      .prepare('SELECT * FROM profile_state WHERE member=?')
      .bind(u.id)
      .first();
    // Birth dates and IDs from Excel are suggestions, never proof of identity.
    return json({
      member: {id: u.id, nickname: u.nickname, email: u.email, employee: u.employee, profile},
      sourceEmail: source.email,
      warnings: source.warnings || [],
      version: state?.version || 1,
    });
  }
  await onboardingGate(u);
  if (path === 'onboarding/office-update' && req.method === 'POST') {
    if (u.role !== 'super_admin') fail('Khusus super admin.', 403);
    const rows = b.records;
    if (
      !Array.isArray(rows) ||
      rows.length !== 23 ||
      new Set(rows.map(r => r.employee)).size !== rows.length
    )
      fail('Diperlukan 23 ID kantor unik.');
    const statements = [];
    const firstNames = new Map<string, number>();
    for (const r of rows) {
      if (typeof r.profile?.fullName !== 'string') fail('Nama lengkap diperlukan.');
      const first = r.profile.fullName.trim().split(/\s+/)[0].toLowerCase();
      firstNames.set(first, (firstNames.get(first) || 0) + 1);
    }
    for (const r of rows) {
      const m = await db()
        .prepare(
          `SELECT m.id,m.nickname,m.profile,o.source,o.confirmed FROM members m JOIN employee_onboarding o ON o.member=m.id WHERE m.employee=? AND o.employee=?`,
        )
        .bind(r.employee, r.employee)
        .first();
      if (!m) fail('ID tidak ditemukan: ' + r.employee);
      const source = JSON.parse(m.source),
        current = JSON.parse(m.profile);
      if (
        source.profile.fullName.trim().toLowerCase() !== r.profile.fullName.trim().toLowerCase() ||
        source.email.toLowerCase() !== r.email.toLowerCase()
      )
        fail('Nama atau email berbeda untuk ' + r.employee);
      const names = r.profile.fullName.trim().split(/\s+/);
      const nickname =
        (firstNames.get(names[0].toLowerCase()) || 0) > 1
          ? names[0] +
            ' ' +
            (names
              .slice(1, 3)
              .map((part: string) => part[0].toUpperCase())
              .join('') || 'X')
          : m.nickname;
      const profile = {...current, nickname},
        warnings = [];
      for (const field of [
        'fullName',
        'birthDate',
        'birthPlace',
        'nationalId',
        'mobile',
        'phone',
        'address',
        'gender',
        'religion',
        'jobTitle',
        'joinDate',
        'officeLevel',
        'employeeStatus',
        'contractEnd',
      ]) {
        const value = r.profile[field];
        if (value == null || value === '') continue;
        if (typeof value !== 'string' || value.length > 800) fail('Kolom tidak valid: ' + field);
        if (field === 'nationalId' && !/^\d{16}$/.test(value)) {
          warnings.push('Nomor KTP perlu dikonfirmasi.');
          continue;
        }
        source.profile[field] = value;
        if (
          !m.confirmed ||
          !current[field] ||
          ['jobTitle', 'officeLevel', 'employeeStatus', 'contractEnd', 'joinDate'].includes(field)
        )
          profile[field] = value;
      }
      const divisions: Record<string, string> = {
        CEO: 'Management',
        COO: 'Management',
        CFO: 'Management',
        'General Manager': 'Management',
        'HR GA': 'HR & GA',
        'Finance Control & Treasury': 'Finance & Accounting',
        'Finance, Accounting & Tax': 'Finance & Accounting',
        'Account Manager': 'Account Management',
        'Sales Distribution': 'Sales Distribution',
        'SPV Sales & Marketing': 'Sales & CRM',
        'Sales & CRM': 'Sales & CRM',
        'Creative Production': 'Creative & Content',
        'Operational Coordinator': 'Operations',
        Operational: 'Operations',
        'Inventory Purchasing': 'Purchasing & Inventory',
        'Socmed & KOL Specialist': 'Social Media & KOL',
        'Business Development': 'Business Development',
      };
      const levels: Record<string, string> = {
        Direksi: 'chief',
        Manager: 'manager',
        SPV: 'spv',
        'Lead/Senior': 'staff',
        Staf: 'staff',
      };
      const division = divisions[profile.jobTitle],
        level = r.employee === 'U01009' ? 'hr' : levels[profile.officeLevel];
      if (!division || !level) fail('Periksa posisi atau level ' + r.employee);
      // Only roles with a clear current counterpart in the supplied organization chart.
      const supervisors: Record<string, string> = {
        U01010: 'U01002',
        U01037: 'U01002',
        U01038: 'U01037',
        U01032: 'U01009',
        U01029: 'U01025',
        U01034: 'U01025',
        U01039: 'U01025',
        U01040: 'U01025',
        U01030: 'U01015',
      };
      const supervisor = supervisors[r.employee];
      statements.push(
        db()
          .prepare(
            'INSERT INTO report_people(member,division,level,supervisor,enabled) VALUES (?,?,?,(SELECT id FROM members WHERE employee=?),1) ON CONFLICT(member) DO UPDATE SET division=excluded.division,level=excluded.level,supervisor=COALESCE(excluded.supervisor,report_people.supervisor),enabled=1',
          )
          .bind(m.id, division, level, supervisor || ''),
      );
      source.nickname = nickname;
      source.profile.nickname = nickname;
      source.warnings = warnings;
      statements.push(
        db()
          .prepare('UPDATE members SET profile=?,nickname=? WHERE id=? AND profile=?')
          .bind(JSON.stringify(profile), nickname, m.id, m.profile),
      );
      statements.push(
        db()
          .prepare('UPDATE employee_onboarding SET source=? WHERE member=?')
          .bind(JSON.stringify(source), m.id),
      );
    }
    statements.push(
      db()
        .prepare('INSERT INTO audit VALUES (?,?,?,?,?)')
        .bind(crypto.randomUUID(), u.id, 'office.updated', 'office-roster', now()),
    );
    const result = await db().batch(statements);
    if (result.some((x: any) => x.meta.changes !== 1))
      fail('Sebagian profil berubah saat impor. Periksa dan ulangi.', 409);
    return json({message: '23 profil kantor diperbarui.'});
  }
  if (path === 'onboarding/admin' && req.method === 'GET') {
    if (u.role !== 'super_admin') fail('Khusus super admin.', 403);
    const rows = (
      await db()
        .prepare(
          `SELECT o.*,${staffNameSql} AS nickname,m.email,m.status,${staffCategorySql} FROM employee_onboarding o JOIN members m ON m.id=o.member ORDER BY o.employee`,
        )
        .all()
    ).results;
    return json({
      configured: automationStatus(E()).configured,
      pilotOnly: false,
      rows: rows
        .filter((r: any) => r.category !== 'Arsip duplikat')
        .map((r: any) => ({
          employee: r.employee,
          nickname: r.nickname,
          email: JSON.parse(r.source).email,
          category: r.category,
          registeredEmail: r.email,
          status: r.status,
          sent: r.sent,
          confirmed: !!r.confirmed,
          passwordChanged: !!r.password_changed,
          expires: r.expires,
          pilot: true,
          warnings: JSON.parse(r.source).warnings || [],
        })),
    });
  }
  if (path === 'onboarding/invite' && req.method === 'POST') {
    if (u.role !== 'super_admin') fail('Khusus super admin.', 403);
    await h.limited(req, 'invite', 30, 3600);
    if (!automationStatus(E()).configured)
      fail('Apps Script ubu.maker@gmail.com belum terhubung. Tidak ada email yang dikirim.', 503);
    const s = await db()
      .prepare(
        'SELECT o.*,m.status FROM employee_onboarding o JOIN members m ON m.id=o.member WHERE o.employee=?',
      )
      .bind(b.employee)
      .first();
    if (!s || s.status !== 'active') fail('Akun tidak tersedia untuk undangan.', 409);
    if (s.confirmed) {
      const source = JSON.parse(s.source);
      try {
        await sendInvitationEmail(E(), {
          email: source.email,
          nickname: source.nickname,
          employee: s.employee,
          password: '',
          token: '',
          completed: true,
        });
      } catch {
        fail('Pengiriman email uji belum terkonfirmasi.', 503);
      }
      await h.log(u, 'onboarding.tested', s.member);
      return json({
        message: 'Email uji dikirim. Akun sudah diverifikasi; password pribadi tetap berlaku.',
      });
    }
    const lock = await db()
      .prepare(
        'UPDATE employee_onboarding SET expires=? WHERE member=? AND expires<? RETURNING member',
      )
      .bind(now() + 60, s.member, now() - 60)
      .first();
    if (!lock)
      fail('Undangan sedang diproses atau masih berlaku. Kirim ulang setelah kedaluwarsa.', 409);
    const source = JSON.parse(s.source),
      temporary = recoveryPassword(),
      token = h.random(),
      pw = await h.password(temporary),
      digest = await h.hash(token);
    try {
      await sendInvitationEmail(E(), {
        email: source.email,
        nickname: source.nickname,
        employee: s.employee,
        password: temporary,
        token,
      });
    } catch {
      await db()
        .prepare('UPDATE employee_onboarding SET expires=0 WHERE member=?')
        .bind(s.member)
        .run();
      fail(
        'Pengiriman belum terkonfirmasi. Periksa koneksi Apps Script; tidak ada password akun aktif yang diubah.',
        503,
      );
    }
    await db().batch([
      db()
        .prepare(
          'UPDATE employee_onboarding SET invite_hash=?,invite_token=?,expires=?,sent=?,password_changed=0 WHERE member=?',
        )
        .bind(pw, digest, now() + 86400, now(), s.member),
      db()
        .prepare('INSERT INTO audit VALUES (?,?,?,?,?)')
        .bind(crypto.randomUUID(), u.id, 'onboarding.invited', s.member, now()),
    ]);
    return json({
      message: 'Undangan dikirim dari Ubu Maker. Berlaku 24 jam; password wajib diganti.',
    });
  }
  fail('Tidak ditemukan.', 404);
}
