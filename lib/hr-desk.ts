import {capabilityEmployees} from './capabilities';
import {env} from 'cloudflare:workers';
import {divisions} from './report-api';
import {hrAccess, hrFail as fail, ensureHr, noticeStatements, hrSupervisors} from './hr-access';
const json = (x: any) => Response.json(x, {headers: {'Cache-Control': 'private, no-store'}});
const categories = [
  'Kantor',
  'Villa full-operate',
  'Villa semi-operate',
  'Villa full dan semi-operate',
  'Internship',
  'Lainnya',
  'Calon pegawai',
];
export const hrFields = {
  name: 130,
  employee: 50,
  email: 180,
  phone: 30,
  mobile: 30,
  category: 60,
  unit: 100,
  jobTitle: 100,
  joinDate: 10,
  contractEnd: 10,
  employeeStatus: 100,
  birthDate: 10,
  birthPlace: 100,
  gender: 20,
  address: 800,
  nationalId: 16,
  religion: 100,
  marital: 30,
  spouse: 150,
  spouseBirthDate: 10,
};
const profileKeys = [
  'mobile',
  'jobTitle',
  'joinDate',
  'contractEnd',
  'employeeStatus',
  'birthDate',
  'birthPlace',
  'gender',
  'address',
  'nationalId',
  'religion',
  'marital',
  'spouse',
  'spouseBirthDate',
];
const time = () => Math.floor(Date.now() / 1000);
export function cleanHr(input: any) {
  const d: any = {};
  for (const [key, max] of Object.entries(hrFields)) {
    if (input[key] !== undefined)
      d[key] = String(input[key] ?? '')
        .trim()
        .slice(0, max);
  }
  if ('name' in d && !d.name) fail('Nama lengkap wajib diisi.');
  for (const k of ['phone', 'mobile'])
    if (k in d) {
      d[k] = d[k].replace(/[\s()+-]/g, '').replace(/^0/, '62');
      if (d[k] && !/^[1-9]\d{7,14}$/.test(d[k])) fail('Nomor HP / WhatsApp tidak valid.');
    }
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) fail('Email tidak valid.');
  if (d.email) d.email = d.email.toLowerCase();
  if (d.employee) {
    d.employee = d.employee.toUpperCase();
    if (!/^[A-Z0-9_-]{2,50}$/.test(d.employee)) fail('Nomor pegawai tidak valid.');
  }
  if (d.category && !categories.includes(d.category)) fail('Kategori tidak valid.');
  for (const k of ['joinDate', 'contractEnd', 'birthDate', 'spouseBirthDate'])
    if (d[k] && (!/^\d{4}-\d{2}-\d{2}$/.test(d[k]) || isNaN(Date.parse(d[k]))))
      fail('Tanggal tidak valid.');
  if (d.nationalId && !/^\d{16}$/.test(d.nationalId)) fail('NIK harus 16 digit.');
  if (d.gender && !['male', 'female'].includes(d.gender)) fail('Jenis kelamin tidak valid.');
  return d;
}
export async function employeeSnapshot(db: any, id: string) {
  const r = await db
    .prepare(
      "SELECT * FROM hr_roster WHERE (id=? OR member=? OR employee=(SELECT employee FROM members WHERE id=?)) AND category<>'Arsip duplikat'",
    )
    .bind(id, id, id)
    .first();
  const m = await db
    .prepare('SELECT id,employee,email,profile,status,role FROM members WHERE id=? OR employee=?')
    .bind(r?.member || id, r?.employee || '')
    .first();
  if (!r && !m) fail('Pegawai tidak ditemukan.', 404);
  const p = m ? JSON.parse(m.profile) : {},
    key = r?.id || m.id;
  const extra = await db.prepare('SELECT data FROM hr_person_details WHERE id=?').bind(key).first();
  const data: any = {
    ...JSON.parse(extra?.data || '{}'),
    ...p,
    name: r?.name || p.fullName || '',
    employee: r?.employee || m?.employee || '',
    email: (r?.email ?? (m?.email?.endsWith('@no-email.invalid') ? '' : m?.email)) || '',
    phone: r?.phone ?? p.phone ?? '',
    category: r?.category || 'Kantor',
    unit: r?.unit || '',
  };
  // Metadata, files and login credentials are never part of the HR form.
  const fields: any = {};
  for (const k of Object.keys(hrFields)) fields[k] = String(data[k] ?? '');
  return {
    id: key,
    member: m?.id || null,
    data: fields,
    active: (!r || !!r.active) && (!m || m.status === 'active'),
    protected: !!m && m.role === 'super_admin',
    r,
    m,
  };
}
export async function ensureDesk(db: any) {
  await ensureHr(db);
  await db
    .prepare('CREATE TABLE IF NOT EXISTS hr_person_details(id TEXT PRIMARY KEY,data TEXT NOT NULL)')
    .run();
}
async function revision(db: any, id: string) {
  await db.prepare('INSERT OR IGNORE INTO hr_revisions(id) VALUES(?)').bind(id).run();
  return (await db.prepare('SELECT version FROM hr_revisions WHERE id=?').bind(id).first()).version;
}
type EmployeeSnapshot = {
  data?: Record<string, string>;
  active?: boolean;
  reportAssignment?: {
    division: string;
    level: string;
    supervisor: string | null;
    enabled: number;
  } | null;
};
async function snapshot(db: any, kind: string, id: string): Promise<EmployeeSnapshot> {
  if (kind === 'employee-create') return {};
  if (kind === 'employee') {
    const x = await employeeSnapshot(db, id);
    return {data: x.data, active: x.active};
  }
  fail('Jenis perubahan tidak valid.');
}
const internDivisions = divisions.filter(division => division !== 'Tuan Rumah');
async function reportAssignment(db: any, member: string) {
  return await db
    .prepare('SELECT division,level,supervisor,enabled FROM report_people WHERE member=?')
    .bind(member)
    .first();
}
function checkInternAssignment(target: any, category: string, division: unknown, before: any) {
  if (
    !target?.member ||
    target.protected ||
    target.data.category !== 'Internship' ||
    category !== 'Internship'
  ) {
    fail('Penugasan Daily Report hanya untuk akun intern yang sudah terdaftar.', 403);
  }
  if (typeof division !== 'string' || !internDivisions.includes(division))
    fail('Pilih divisi Daily Report yang tersedia.');
  if (before && !['staff', 'intern'].includes(before.level))
    fail('Penugasan akun dengan peran reviewer dikelola pemilik.', 403);
}
export async function submitEmployee(db: any, u: any, b: any) {
  await ensureDesk(db);
  const access = await hrAccess(db, u);
  if (!access.team) fail('Khusus tim HR yang ditunjuk.', 403);
  const create = b.create === true,
    id = create ? crypto.randomUUID() : (await employeeSnapshot(db, String(b.id || ''))).id,
    kind = create ? 'employee-create' : 'employee';
  const before = await snapshot(db, kind, id),
    version = await revision(db, id);
  if (!create && b.version !== version) fail('Data sudah berubah. Muat ulang.', 409);
  const data = cleanHr(b.data || {});
  if (!Object.keys(data).length && b.active === undefined && b.reportDivision === undefined)
    fail('Tidak ada perubahan.');
  if (create && (!data.name || !data.category)) fail('Lengkapi nama dan kategori.');
  if (b.reportDivision !== undefined) {
    const target = create ? null : await employeeSnapshot(db, id);
    const reportBefore = target?.member ? await reportAssignment(db, target!.member) : null;
    checkInternAssignment(
      target,
      data.category ?? before.data?.category,
      b.reportDivision,
      reportBefore,
    );
    before.reportAssignment = reportBefore;
  }
  if (!create) {
    const x = await employeeSnapshot(db, id);
    if (x.protected) fail('Identitas akun pimpinan dikelola melalui akun pribadi.', 403);
    if (x.member && data.employee !== undefined && data.employee !== x.data.employee)
      fail('ID akun yang sudah dibuat tidak dapat diganti melalui formulir ini.');
  }
  const note = String(b.note || '')
    .trim()
    .slice(0, 1500);
  if (!note) fail('Isi alasan perubahan.');
  if (b.active !== undefined && typeof b.active !== 'boolean') fail('Status aktif tidak valid.');
  const payload = {
      data,
      ...(b.reportDivision === undefined ? {} : {reportDivision: b.reportDivision}),
      ...(typeof b.active === 'boolean'
        ? {active: b.active, statusReason: String(b.reason || 'Lainnya').slice(0, 100)}
        : {}),
    },
    rid = crypto.randomUUID();
  if (
    await db
      .prepare("SELECT id FROM hr_changes WHERE kind=? AND target=? AND status='pending'")
      .bind(kind, id)
      .first()
  )
    fail('Masih ada perubahan yang menunggu persetujuan.', 409);
  await db
    .prepare(
      'INSERT INTO hr_changes(id,kind,target,payload,before_data,version,actor,note,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?)',
    )
    .bind(
      rid,
      kind,
      id,
      JSON.stringify(payload),
      JSON.stringify(before),
      version,
      u.id,
      note,
      time(),
      time(),
    )
    .run();
  if (access.approve) return applyEmployee(db, u, rid, 'Disimpan oleh HR Supervisor');
  await db.batch(
    await noticeStatements(
      db,
      await hrSupervisors(db),
      'hr-review',
      'Persetujuan perubahan HR',
      'Tim HR mengajukan perubahan data pegawai. Periksa rincian di Kelola Data HR.',
      rid,
    ),
  );
  return {
    ok: true,
    pending: true,
    id: rid,
    message: 'Perubahan diajukan. Menunggu persetujuan Vestika / HR Supervisor.',
  };
}
export async function applyEmployee(db: any, u: any, id: string, reviewNote: string) {
  const c = await db
    .prepare("SELECT * FROM hr_changes WHERE id=? AND status='pending'")
    .bind(id)
    .first();
  if (!c) fail('Permintaan sudah ditangani.', 409);
  const access = await hrAccess(db, u);
  if (!access.approve) fail('Persetujuan hanya untuk HR Supervisor.', 403);
  const b = JSON.parse(c.payload),
    create = c.kind === 'employee-create',
    target = create ? null : await employeeSnapshot(db, c.target),
    data = {...(target?.data || {}), ...b.data},
    marker = crypto.randomUUID();
  const current = await snapshot(db, c.kind, c.target);
  if (b.reportDivision !== undefined) {
    current.reportAssignment = target?.member ? await reportAssignment(db, target!.member) : null;
    checkInternAssignment(target, data.category, b.reportDivision, current.reportAssignment);
  }
  if (JSON.stringify(current) !== c.before_data)
    fail('Data sumber berubah. Tolak permintaan ini lalu ajukan ulang.', 409);
  if (
    data.employee &&
    (await db
      .prepare("SELECT id FROM hr_roster WHERE employee=? AND id<>? AND category<>'Arsip duplikat'")
      .bind(data.employee, c.target)
      .first())
  )
    fail('Nomor pegawai sudah digunakan.', 409);
  if (
    data.employee &&
    (await db
      .prepare('SELECT id FROM members WHERE employee=? AND id<>?')
      .bind(data.employee, target?.member || '')
      .first())
  )
    fail('Nomor pegawai sudah digunakan.', 409);
  if (
    data.email &&
    (await db
      .prepare('SELECT id FROM members WHERE lower(email)=? AND id<>?')
      .bind(data.email, target?.member || '')
      .first())
  )
    fail('Email sudah digunakan.', 409);
  if (
    data.email &&
    (await db
      .prepare(
        "SELECT id FROM hr_roster WHERE lower(email)=? AND id<>? AND category<>'Arsip duplikat'",
      )
      .bind(data.email, c.target)
      .first())
  )
    fail('Email sudah digunakan.', 409);
  const guard = 'EXISTS(SELECT 1 FROM hr_revisions WHERE id=? AND marker=?)',
    bindGuard = [c.target, marker];
  let sourceGuard = '';
  const sourceArgs: any[] = [];
  if (target?.m) {
    sourceGuard +=
      ' AND EXISTS(SELECT 1 FROM members WHERE id=? AND profile=? AND email=? AND status=? AND role=?)';
    sourceArgs.push(target.m.id, target.m.profile, target.m.email, target.m.status, target.m.role);
  }
  if (target?.r) {
    sourceGuard +=
      ' AND EXISTS(SELECT 1 FROM hr_roster WHERE id=? AND name IS ? AND employee IS ? AND member IS ? AND category IS ? AND unit IS ? AND email IS ? AND phone IS ? AND active IS ?)';
    sourceArgs.push(
      target.r.id,
      target.r.name,
      target.r.employee,
      target.r.member,
      target.r.category,
      target.r.unit,
      target.r.email,
      target.r.phone,
      target.r.active,
    );
  }
  if (b.reportDivision !== undefined) {
    const previous = current.reportAssignment;
    if (previous) {
      sourceGuard +=
        ' AND EXISTS(SELECT 1 FROM report_people WHERE member=? AND division=? AND level=? AND supervisor IS ? AND enabled=?)';
      sourceArgs.push(
        target!.member,
        previous.division,
        previous.level,
        previous.supervisor,
        previous.enabled,
      );
    } else {
      sourceGuard += ' AND NOT EXISTS(SELECT 1 FROM report_people WHERE member=?)';
      sourceArgs.push(target!.member);
    }
  }
  const stmts = [
    db
      .prepare(
        "UPDATE hr_revisions SET version=version+1,marker=? WHERE id=? AND version=? AND EXISTS(SELECT 1 FROM hr_changes WHERE id=? AND status='pending')" +
          sourceGuard,
      )
      .bind(marker, c.target, c.version, c.id, ...sourceArgs),
  ];
  const active = b.active ?? target?.active ?? false;
  if (create || Object.keys(b.data).length || b.active !== undefined) {
    if (create || !target?.r)
      stmts.push(
        db
          .prepare(
            'INSERT INTO hr_roster(id,name,employee,member,category,unit,email,phone,active,source) SELECT ?,?,?,?,?,?,?,?,?,NULL WHERE ' +
              guard,
          )
          .bind(
            c.target,
            data.name,
            data.employee || null,
            target?.member || null,
            data.category || 'Kantor',
            data.unit || '',
            data.email || '',
            data.phone || '',
            active ? 1 : 0,
            ...bindGuard,
          ),
      );
    else
      stmts.push(
        db
          .prepare(
            'UPDATE hr_roster SET name=?,employee=?,member=?,category=?,unit=?,email=?,phone=?,active=? WHERE id=? AND ' +
              guard,
          )
          .bind(
            data.name,
            data.employee || null,
            target?.member || null,
            data.category,
            data.unit || '',
            data.email || '',
            data.phone || '',
            active ? 1 : 0,
            c.target,
            ...bindGuard,
          ),
      );
    stmts.push(
      db
        .prepare(
          'INSERT INTO hr_person_details(id,data) SELECT ?,? WHERE ' +
            guard +
            ' ON CONFLICT(id) DO UPDATE SET data=excluded.data',
        )
        .bind(c.target, JSON.stringify(data), ...bindGuard),
    );
    if (target?.m) {
      const p = {...JSON.parse(target.m.profile), fullName: data.name};
      for (const k of profileKeys) p[k] = data[k] || '';
      p.phone = data.phone ? '+' + data.phone : '';
      p.mobile = data.mobile ? '+' + data.mobile : '';
      const email = data.email || target.m.id + '@no-email.invalid';
      stmts.push(
        db
          .prepare('UPDATE members SET profile=?,email=?,status=? WHERE id=? AND ' + guard)
          .bind(
            JSON.stringify(p),
            email,
            active ? 'active' : 'disabled',
            target.m.id,
            ...bindGuard,
          ),
      );
      stmts.push(
        db
          .prepare('UPDATE profile_state SET version=version+1 WHERE member=? AND ' + guard)
          .bind(target.m.id, ...bindGuard),
      );
      if (data.phone !== target.data.phone || data.email !== target.data.email || !active)
        stmts.push(
          db
            .prepare(
              'UPDATE employee_onboarding SET invite_token=NULL,invite_hash=NULL,expires=0,sent=0 WHERE member=? AND ' +
                guard,
            )
            .bind(target.m.id, ...bindGuard),
        );
      if (data.email !== target.data.email)
        stmts.push(
          db
            .prepare('DELETE FROM resets WHERE member=? AND ' + guard)
            .bind(target.m.id, ...bindGuard),
        );
      stmts.push(
        db
          .prepare('DELETE FROM profile_unlocks WHERE member=? AND ' + guard)
          .bind(target.m.id, ...bindGuard),
      );
      if (!active)
        for (const table of ['sessions', 'resets', 'profile_unlocks'])
          stmts.push(
            db
              .prepare('DELETE FROM ' + table + ' WHERE member=? AND ' + guard)
              .bind(target.m.id, ...bindGuard),
          );
    }
  }
  if (b.reportDivision !== undefined) {
    const previous = current.reportAssignment;
    const supervisor = previous?.division === b.reportDivision ? previous?.supervisor : null;
    const assignment = {division: b.reportDivision, level: 'intern', supervisor, enabled: 1};
    stmts.push(
      db
        .prepare(
          'INSERT INTO report_people(member,division,level,supervisor,enabled) SELECT ?,?,?,?,? WHERE ' +
            guard +
            ' ON CONFLICT(member) DO UPDATE SET division=excluded.division,level=excluded.level,supervisor=excluded.supervisor,enabled=excluded.enabled',
        )
        .bind(
          target!.member,
          assignment.division,
          assignment.level,
          assignment.supervisor,
          assignment.enabled,
          ...bindGuard,
        ),
    );
    stmts.push(
      db
        .prepare(
          'INSERT INTO report_admin_events(id,actor,action,target,before,after,created) SELECT ?,?,?,?,?,?,? WHERE ' +
            guard,
        )
        .bind(
          crypto.randomUUID(),
          u.id,
          'assignment',
          target!.member,
          JSON.stringify(previous),
          JSON.stringify(assignment),
          time(),
          ...bindGuard,
        ),
    );
  }
  if (b.active !== undefined) {
    const reason = active ? 'Diaktifkan kembali' : b.statusReason || 'Lainnya';
    stmts.push(
      db
        .prepare(
          'INSERT INTO employment_status(id,active,reason,note,version,updated,actor,marker) SELECT ?,?,?,?,1,?,?,? WHERE ' +
            guard +
            ' ON CONFLICT(id) DO UPDATE SET active=excluded.active,reason=excluded.reason,note=excluded.note,version=employment_status.version+1,updated=excluded.updated,actor=excluded.actor,marker=excluded.marker',
        )
        .bind(c.target, active ? 1 : 0, reason, c.note, time(), u.id, marker, ...bindGuard),
    );
    stmts.push(
      db
        .prepare(
          'INSERT INTO employment_events(id,target,member,active,reason,note,actor,created) SELECT ?,?,?,?,?,?,?,? WHERE ' +
            guard,
        )
        .bind(
          crypto.randomUUID(),
          c.target,
          target?.member || null,
          active ? 1 : 0,
          reason,
          c.note,
          u.id,
          time(),
          ...bindGuard,
        ),
    );
  }
  stmts.push(
    db
      .prepare(
        "UPDATE hr_changes SET status='approved',reviewer=?,review_note=?,updated=? WHERE id=? AND status='pending' AND " +
          guard,
      )
      .bind(u.id, reviewNote, time(), c.id, ...bindGuard),
  );
  stmts.push(
    db
      .prepare('INSERT INTO audit(id,actor,action,target,created) SELECT ?,?,?,?,? WHERE ' + guard)
      .bind(crypto.randomUUID(), u.id, 'hr.data.approved', c.target, time(), ...bindGuard),
  );
  const result = await db.batch(stmts);
  if (result[0].meta.changes !== 1) fail('Data sudah berubah atau permintaan sudah diproses.', 409);
  await db.batch(
    await noticeStatements(
      db,
      await capabilityEmployees(db, 'hr_notify'),
      'hr-update',
      'Data HR diperbarui',
      data.name +
        ' · ' +
        (create
          ? 'Data pegawai ditambahkan'
          : b.active === false
            ? 'Data dinonaktifkan / diarsipkan'
            : b.reportDivision
              ? 'Penugasan Daily Report: ' + b.reportDivision
              : 'Perubahan data disetujui') +
        '. Rincian tersimpan dalam riwayat HR.',
      c.target,
    ),
  );
  if (c.actor !== u.id)
    await db
      .prepare(
        'INSERT INTO maker_notifications(id,recipient,kind,title,body,target,created) VALUES(?,?,?,?,?,?,?)',
      )
      .bind(
        crypto.randomUUID(),
        c.actor,
        'hr-approved',
        'Perubahan HR disetujui',
        'Perubahan data telah diterapkan oleh HR Supervisor.',
        c.target,
        time(),
      )
      .run();
  return {
    ok: true,
    pending: false,
    id: c.target,
    message: 'Data tersimpan. Notifikasi dikirim ke Kunto dan Nandar.',
  };
}
export async function hrDesk(req: Request, path: string, b: any, u: any) {
  const db = (env as any).DB;
  await ensureDesk(db);
  const a = await hrAccess(db, u),
    url = new URL(req.url);
  if (path === 'hr-desk/notifications' && req.method === 'GET')
    return json({
      rows: (
        await db
          .prepare(
            'SELECT id,kind,title,body,target,created,seen FROM maker_notifications WHERE recipient=? ORDER BY created DESC,id DESC LIMIT 100',
          )
          .bind(u.id)
          .all()
      ).results,
    });
  if (path === 'hr-desk/notification-read' && req.method === 'POST') {
    await db
      .prepare('UPDATE maker_notifications SET seen=1 WHERE id=? AND recipient=?')
      .bind(String(b.id), u.id)
      .run();
    return json({ok: true});
  }
  if (!a.view) fail('Khusus HR dan manajemen.', 403);
  if (path === 'hr-desk/state' && req.method === 'GET') {
    const rows = (
      await db
        .prepare(
          "SELECT r.id,r.name,r.employee,r.category,r.unit,r.phone,r.email,r.active,COALESCE(o.confirmed,0) confirmed FROM hr_roster r LEFT JOIN employee_onboarding o ON o.member=r.member WHERE r.category<>'Arsip duplikat' UNION ALL SELECT m.id,COALESCE(json_extract(m.profile,'$.fullName'),m.nickname),m.employee,'Kantor','',COALESCE(json_extract(m.profile,'$.phone'),''),CASE WHEN m.email LIKE '%@no-email.invalid' THEN '' ELSE m.email END,m.status='active',COALESCE(o.confirmed,0) FROM members m LEFT JOIN employee_onboarding o ON o.member=m.id WHERE NOT EXISTS(SELECT 1 FROM hr_roster r WHERE r.member=m.id OR r.employee=m.employee)",
        )
        .all()
    ).results;
    const changes = (
      await db
        .prepare(
          'SELECT c.id,c.kind,c.target,c.actor,c.status,c.note,c.review_note,c.created,c.updated,m.nickname actor_name FROM hr_changes c LEFT JOIN members m ON m.id=c.actor ORDER BY c.created DESC LIMIT 150',
        )
        .all()
    ).results;
    return json({access: a, rows, changes});
  }
  if (path === 'hr-desk/detail' && req.method === 'GET') {
    const x = await employeeSnapshot(db, url.searchParams.get('id') || '');
    const assignment =
      a.team && x.member && !x.protected && x.data.category === 'Internship'
        ? await reportAssignment(db, x.member)
        : null;
    const canAssign =
      a.team &&
      x.member &&
      !x.protected &&
      x.data.category === 'Internship' &&
      (!assignment || ['staff', 'intern'].includes(assignment.level));
    return json({
      id: x.id,
      data: x.data,
      active: x.active,
      version: await revision(db, x.id),
      canEdit: a.team && !x.protected,
      hasAccount: !!x.member,
      canPromote:
        a.approve && x.active && !x.protected && !!x.member && x.data.category === 'Internship',
      canDraftWA:
        a.approve &&
        x.active &&
        !!x.member &&
        x.data.category === 'Kantor' &&
        !!x.data.phone &&
        !(
          await db
            .prepare('SELECT password_changed FROM employee_onboarding WHERE member=?')
            .bind(x.member)
            .first()
        )?.password_changed,
      reportAssignment: canAssign ? assignment : null,
      reportDivisions: canAssign ? internDivisions : [],
    });
  }
  if (path === 'hr-desk/change' && req.method === 'GET') {
    const c = await db
      .prepare(
        'SELECT c.*,m.nickname actor_name FROM hr_changes c LEFT JOIN members m ON m.id=c.actor WHERE c.id=?',
      )
      .bind(url.searchParams.get('id') || '')
      .first();
    if (!c) fail('Permintaan tidak ditemukan.', 404);
    return json({
      change: {...c, payload: JSON.parse(c.payload), before: JSON.parse(c.before_data)},
      canApprove: a.approve,
    });
  }
  if (path === 'hr-desk/save' && req.method === 'POST') return json(await submitEmployee(db, u, b));
  if (path === 'hr-desk/review' && req.method === 'POST') {
    if (!a.approve) fail('Khusus HR Supervisor.', 403);
    const note = String(b.note || '')
      .trim()
      .slice(0, 1500);
    if (!note) fail('Isi catatan keputusan.');
    if (b.approve === true) {
      const c = await db
        .prepare('SELECT kind FROM hr_changes WHERE id=?')
        .bind(String(b.id))
        .first();
      if (c?.kind === 'candidate') {
        const {applyCandidate} = await import('./hiring');
        return json(await applyCandidate(db, u, String(b.id), note));
      }
      return json(await applyEmployee(db, u, String(b.id), note));
    }
    const r = await db
      .prepare(
        "UPDATE hr_changes SET status='rejected',reviewer=?,review_note=?,updated=? WHERE id=? AND status='pending' RETURNING actor,target",
      )
      .bind(u.id, note, time(), String(b.id))
      .first();
    if (!r) fail('Permintaan sudah ditangani.', 409);
    await db
      .prepare(
        'INSERT INTO maker_notifications(id,recipient,kind,title,body,target,created) VALUES(?,?,?,?,?,?,?)',
      )
      .bind(
        crypto.randomUUID(),
        r.actor,
        'hr-rejected',
        'Perubahan HR dikembalikan',
        'Silakan periksa catatan HR Supervisor di Kelola Data HR.',
        r.target,
        time(),
      )
      .run();
    return json({ok: true, message: 'Permintaan ditolak; data asal tetap tersimpan.'});
  }
  fail('Menu tidak ditemukan.', 404);
}
