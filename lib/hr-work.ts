import {hasCapability} from './capabilities';
import {submitEmployee} from './hr-desk';
import {department} from './organization';
import {canEmployment, employmentTarget, setEmployment, employmentReasons} from './employment';
import {staffNameSql} from './staff-category';
import {env} from 'cloudflare:workers';
import {onboardingGate} from './employee-onboarding';
import {recoveryPassword, sendInvitationEmail, hrEmailStatus} from './team-automation';
import digests from './hr-import-digests.json';
const categories = [
  'Kantor',
  'Villa full-operate',
  'Villa semi-operate',
  'Villa full dan semi-operate',
  'Internship',
  'Lainnya',
];
const scopes = ['Penjualan villa', 'Organisasi UVI'];
const now = () => Math.floor(Date.now() / 1000);
function fail(message: string, status = 400): never {
  throw Object.assign(new Error(message), {status});
}
const json = (v: any) => Response.json(v, {headers: {'Cache-Control': 'private, no-store'}});
function clean(v: any, max: number) {
  return String(v ?? '')
    .trim()
    .slice(0, max);
}
function invitationOrigin() {
  const origin = (env as any).UBU_MAKER_ORIGIN || 'https://ubu.team.cryed.cloud';
  if (!['https://ubu.team', 'https://ubu.team.cryed.cloud'].includes(origin))
    fail('Alamat aplikasi belum dikonfigurasi oleh pengelola.', 503);
  return origin;
}
function whatsappNumber(value: string) {
  const phone = clean(value, 30)
    .replace(/[\s()+-]/g, '')
    .replace(/^0/, '62');
  if (!/^[1-9]\d{7,14}$/.test(phone)) fail('Periksa nomor WhatsApp di Data HR.', 409);
  return phone;
}
async function register(
  db: any,
  input: any,
  h: any,
  source: string | null = null,
  existing: any = null,
) {
  const name = clean(input.name, 130),
    employee = clean(input.employee, 50).toUpperCase(),
    category = clean(input.category, 60),
    unit = clean(input.unit, 100),
    email = clean(input.email, 180).toLowerCase(),
    phone = clean(input.phone, 30)
      .replace(/[\s()+-]/g, '')
      .replace(/^0/, '62'),
    active = input.active !== false;
  if (
    !name ||
    !categories.includes(category) ||
    (employee && !/^[A-Z0-9_-]{2,50}$/.test(employee)) ||
    (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
    (phone && !/^[1-9]\d{7,14}$/.test(phone))
  )
    fail('Periksa nama, kategori, nomor pegawai, email dan WhatsApp.');
  const id = existing?.id || crypto.randomUUID();
  const records: any[] = [];
  if (
    !existing &&
    (await db
      .prepare('SELECT id FROM hr_roster WHERE lower(name)=lower(?) AND category=? AND unit=?')
      .bind(name, category, unit)
      .first())
  )
    fail('Pegawai sudah tercatat.', 409);
  let member = null;
  if (employee && active) {
    if (
      await db
        .prepare("SELECT id FROM members WHERE employee=? OR (?<>'' AND lower(email)=?)")
        .bind(employee, email, email)
        .first()
    )
      fail('Nomor pegawai atau email sudah terkait akun. HR perlu mencocokkan identitas.', 409);
    member = crypto.randomUUID();
    const nick = employee,
      profile = {
        fullName: name,
        preferredName: name.split(' ')[0],
        jobTitle: category,
        phone: phone ? '+' + phone : '',
        mobile: phone ? '+' + phone : '',
        employeeStatus: category,
      };
    records.push(
      db
        .prepare(
          'INSERT INTO members(id,nickname,employee,email,profile,password,role,status,created) VALUES(?,?,?,?,?,?,?,?,?)',
        )
        .bind(
          member,
          nick,
          employee,
          email || member + '@no-email.invalid',
          JSON.stringify(profile),
          await h.password(h.random()),
          'user',
          'active',
          now(),
        ),
    );
    records.push(
      db
        .prepare('INSERT INTO employee_onboarding(employee,member,source) VALUES(?,?,?)')
        .bind(
          employee,
          member,
          JSON.stringify({employee, nickname: employee, email, profile, warnings: []}),
        ),
    );
  }
  if (existing)
    records.push(
      db
        .prepare('UPDATE hr_roster SET employee=?,member=?,phone=? WHERE id=? AND member IS NULL')
        .bind(employee, member, phone, id),
    );
  else
    records.push(
      db
        .prepare(
          'INSERT INTO hr_roster(id,name,employee,member,category,unit,email,phone,active,source) VALUES(?,?,?,?,?,?,?,?,?,?)',
        )
        .bind(
          id,
          name,
          employee || null,
          member,
          category,
          unit,
          email,
          phone,
          active ? 1 : 0,
          source,
        ),
    );
  await db.batch(records);
  return {id, member, employee, email, name, active, category};
}
async function invite(db: any, r: any, h: any, wa = false) {
  if (!r.member || !r.active || (!wa && !r.email) || (wa && !r.phone))
    fail('Lengkapi nomor pegawai dan kontak aktif dahulu.');
  const row = await db
    .prepare(
      'SELECT o.*,m.status FROM employee_onboarding o JOIN members m ON m.id=o.member WHERE o.member=?',
    )
    .bind(r.member)
    .first();
  if (!row || row.status !== 'active' || row.confirmed || row.password_changed)
    fail('Akun tidak memerlukan verifikasi awal.', 409);
  if (!wa && !hrEmailStatus(env).configured)
    fail('Email verifikasi belum diaktifkan oleh pengelola. Undangan belum dikirim.', 503);
  const origin = wa ? invitationOrigin() : '',
    phone = wa ? whatsappNumber(r.phone) : '';
  const token = h.random(),
    expires = now() + 86400,
    password = wa ? '' : recoveryPassword();
  // A WhatsApp invitation carries only the activation link: the member sets
  // their own password, so no temporary password is created that could travel
  // inside a chat message or a URL. The email channel sends both through Apps
  // Script, so the browser never sees them.
  const inviteHash = wa ? 'whatsapp-activation' : await h.password(password);
  const locked = await db
    .prepare(
      'UPDATE employee_onboarding SET expires=?,invite_token=?,invite_hash=? WHERE member=? AND expires<=? AND confirmed=0 AND password_changed=0 RETURNING employee',
    )
    .bind(expires, await h.hash(token), inviteHash, r.member, now())
    .first();
  if (!locked) fail('Undangan masih berlaku.', 409);
  try {
    if (!wa)
      await sendInvitationEmail(env, {
        email: r.email,
        nickname: r.name.split(/\s+/)[0].slice(0, 40),
        employee: r.employee,
        token,
        password,
      });
  } catch {
    await db
      .prepare(
        'UPDATE employee_onboarding SET expires=0,invite_token=NULL,invite_hash=NULL WHERE member=? AND expires=?',
      )
      .bind(r.member, expires)
      .run();
    fail('Layanan email belum mengonfirmasi pengiriman.', 503);
  }
  await db
    .prepare('UPDATE employee_onboarding SET sent=? WHERE member=?')
    .bind(now(), r.member)
    .run();
  return wa
    ? {
        draft:
          'https://wa.me/' +
          phone +
          '?text=' +
          encodeURIComponent(
            'Halo ' +
              r.name +
              ', silakan aktifkan akun pribadi Ubu Maker dalam 24 jam. ID ' +
              r.employee +
              '. ' +
              origin +
              '/ubu-maker#activate=' +
              token +
              '. Buat password pribadi Anda sendiri di tautan tersebut.',
          ),
      }
    : {sent: true};
}
export async function hrWork(req: Request, path: string, b: any, h: any) {
  const db = (env as any).DB,
    post = req.method === 'POST';
  if (path === 'hr-work/import' && post) {
    const digest = await h.hash(String(b.payload || ''));
    if (!(digests as string[]).includes(digest) || Date.now() > Date.parse('2026-11-14T00:00:00Z'))
      fail('Impor tidak tersedia.', 403);
    const {record} = JSON.parse(b.payload);
    const existing = await db
      .prepare('SELECT * FROM hr_roster WHERE source=?')
      .bind(digest)
      .first();
    const r = existing || (await register(db, record, h, digest));
    if (record.category === 'Internship' && record.active) {
      const state = await db
        .prepare('SELECT sent,confirmed FROM employee_onboarding WHERE member=?')
        .bind(r.member)
        .first();
      if (!state?.sent && !state?.confirmed) await invite(db, r, h);
    }
    return json({ok: true});
  }
  const u = await h.auth(req);
  await onboardingGate(u);
  const manager = await canEmployment(u);
  const assignment = await db
    .prepare('SELECT division,level,enabled FROM report_people WHERE member=?')
    .bind(u.id)
    .first();
  const hrTeam =
    !!assignment?.enabled &&
    department(assignment.division) === 'HR' &&
    assignment.level !== 'intern';
  const rosterAccess = manager || hrTeam;

  if (path === 'hr-work/status' && post) return json(await setEmployment(db, u, b, fail));
  if (path === 'hr-work/status-detail' && !post) {
    if (!manager) fail('Khusus HR, Nandar dan Kunto.', 403);
    const t = await employmentTarget(db, new URL(req.url).searchParams.get('id') || '');
    if (!t) fail('Pegawai tidak ditemukan.', 404);
    const history = (
      await db
        .prepare(
          'SELECT active,reason,note,created FROM employment_events WHERE target=? ORDER BY created DESC LIMIT 20',
        )
        .bind(t.key)
        .all()
    ).results;
    return json({
      id: t.key,
      active: t.active,
      version: t.version,
      reason: t.reason,
      note: t.note,
      history,
      reasons: employmentReasons,
      canChange: !t.m || (t.m.id !== u.id && t.m.role !== 'super_admin'),
    });
  }
  const villaSender = hasCapability(u, 'villa_sender');
  if (post && ['hr-work/villa-draft', 'hr-work/villa-confirm'].includes(path)) {
    if (!villaSender) fail('Akses undangan villa terbatas.', 403);
    const r = await db
      .prepare(
        "SELECT r.*,o.expires,o.confirmed,o.password_changed,o.invite_token,o.employee onboarding_employee,m.status member_status FROM hr_roster r LEFT JOIN employee_onboarding o ON o.member=r.member LEFT JOIN members m ON m.id=r.member WHERE r.id=? AND r.category LIKE 'Villa %' AND r.active=1",
      )
      .bind(clean(b.id, 50))
      .first();
    if (r && !r.member)
      fail('Siapkan akun pegawai terlebih dahulu sebelum membuat undangan WhatsApp.', 409);
    if (
      !r ||
      !r.onboarding_employee ||
      r.member_status !== 'active' ||
      r.confirmed ||
      r.password_changed ||
      !r.phone
    )
      fail('Periksa status akun dan nomor WhatsApp.', 409);
    if (path === 'hr-work/villa-confirm') {
      const sent = now();
      const update = await db
        .prepare(
          'UPDATE employee_onboarding SET sent=?,expires=? WHERE member=? AND expires<0 AND invite_token=? AND confirmed=0 AND password_changed=0',
        )
        .bind(sent, sent + 172800, r.member, clean(b.version, 128))
        .run();
      if (!update.meta.changes) fail('Draf sudah berubah. Muat ulang daftar.', 409);
      return json({ok: true});
    }
    if (r.expires > now() && !b.replace) fail('Undangan sebelumnya masih berlaku.', 409);
    const origin = invitationOrigin(),
      phone = whatsappNumber(r.phone);
    const token = h.random(),
      version = await h.hash(token);
    const saved = await db
      .prepare(
        'UPDATE employee_onboarding SET expires=?,sent=0,invite_hash=?,invite_token=? WHERE member=? AND expires=? AND invite_token IS ? AND confirmed=0 AND password_changed=0',
      )
      .bind(-now(), 'whatsapp-activation', version, r.member, r.expires, r.invite_token)
      .run();
    if (!saved.meta.changes) fail('Draf berubah. Muat ulang daftar.', 409);
    const message =
      'Halo ' +
      r.name +
      ' 👋\nHR UVI mengundang Anda untuk verifikasi akun Ubu Makers.\n\nID pegawai: ' +
      r.employee +
      '\nTautan pribadi: ' +
      origin +
      '/ubu-maker#activate=' +
      token +
      '\n\nUndangan berlaku 48 jam sejak pengiriman dikonfirmasi HR. Buka tautan, masukkan ID pegawai dan buat password pribadi Anda sendiri, lalu masuk untuk melengkapi verifikasi. Mohon simpan pesan ini untuk Anda sendiri. Terima kasih!';
    return json({
      message,
      version,
      url: 'https://wa.me/' + phone + '?text=' + encodeURIComponent(message),
    });
  }
  if (path === 'hr-work/state' && !post) {
    const assignments = (
      await db
        .prepare(
          "SELECT a.*,m.nickname,json_extract(m.profile,'$.fullName') name FROM platform_audits a JOIN members m ON m.id=a.assignee WHERE ?=1 OR a.assignee=? ORDER BY a.updated DESC",
        )
        .bind(manager ? 1 : 0, u.id)
        .all()
    ).results;
    const roster =
      rosterAccess || villaSender
        ? (
            await db
              .prepare(
                "SELECT r.id,r.name,r.employee,r.member,r.category,r.unit,r.email,r.phone,r.active,o.sent,o.confirmed,o.password_changed,o.expires,CASE WHEN o.expires<0 THEN o.invite_token END version FROM hr_roster r LEFT JOIN employee_onboarding o ON o.member=r.member WHERE r.category<>'Arsip duplikat' AND (?=1 OR r.category LIKE 'Villa %') ORDER BY r.category,r.name",
              )
              .bind(rosterAccess ? 1 : 0)
              .all()
          ).results
        : [];
    const people = rosterAccess
      ? (
          await db
            .prepare(
              `SELECT m.id,m.employee,${staffNameSql} name FROM members m JOIN employee_onboarding o ON o.member=m.id LEFT JOIN hr_roster r ON r.member=m.id WHERE m.status='active' AND (r.category IS NULL OR r.category IN ('Kantor','Internship')) ORDER BY name`,
            )
            .all()
        ).results
      : [];
    return json({
      manager: rosterAccess,
      canEmployment: manager,
      villaSender,
      emailConfigured: hrEmailStatus(env).configured,
      roster,
      people,
      assignments: assignments.map((a: any) => ({...a, mine: a.assignee === u.id})),
    });
  }
  if (path === 'hr-work/respond' && post) {
    const items = b.items;
    if (
      !Array.isArray(items) ||
      items.length !== 4 ||
      items.some(
        i =>
          !['Memenuhi', 'Perlu perbaikan', 'Belum diuji'].includes(i.rating) ||
          !clean(i.evidence, 1200) ||
          (i.rating !== 'Memenuhi' &&
            (!clean(i.plan, 1200) || !clean(i.owner, 100) || !/^\d{4}-\d\d-\d\d$/.test(i.target))),
      )
    )
      fail('Lengkapi temuan, bukti, dan rencana perbaikan.');
    const r = await db
      .prepare(
        "UPDATE platform_audits SET response=?,status='Selesai',updated=? WHERE id=? AND assignee=? AND status='Ditugaskan'",
      )
      .bind(JSON.stringify(items), now(), clean(b.id, 50), u.id)
      .run();
    if (!r.meta.changes) fail('Tugas tidak tersedia.', 409);
    return json({ok: true});
  }
  if (!rosterAccess) fail('Khusus HR, Nandar dan Kunto.', 403);
  if (path === 'hr-work/assign' && !manager)
    fail('Penugasan audit hanya untuk HR Supervisor.', 403);
  if (path === 'hr-work/create' && post)
    return json(
      await submitEmployee(db, u, {create: true, data: b, note: 'Penambahan pegawai melalui HR'}),
    );
  if (path === 'hr-work/complete-id' && post) {
    if (!manager) fail('Penyiapan akun oleh HR Supervisor setelah data disetujui.', 403);
    const r = await db
      .prepare('SELECT * FROM hr_roster WHERE id=? AND member IS NULL AND active=1')
      .bind(clean(b.id, 50))
      .first();
    if (!r || !b.employee) fail('Pilih pegawai yang masih menunggu nomor.');
    return json(
      await register(
        db,
        {...r, employee: r.employee || b.employee, phone: b.phone || r.phone},
        h,
        null,
        r,
      ),
    );
  }
  if (path === 'hr-work/phone' && post)
    fail('Gunakan Kelola Data HR untuk memperbarui WhatsApp dengan persetujuan dan riwayat.', 409);
  if (path === 'hr-work/invite' && post) {
    const r = await db.prepare('SELECT * FROM hr_roster WHERE id=?').bind(clean(b.id, 50)).first();
    if (!r) fail('Pegawai tidak ditemukan.', 404);
    if (r.category.startsWith('Villa ') && !r.email) fail('Gunakan menu undangan staf villa.', 403);
    return json(await invite(db, r, h, !r.email));
  }
  if (path === 'hr-work/assign' && post) {
    const who = await db
      .prepare(
        "SELECT m.id FROM members m JOIN employee_onboarding o ON o.member=m.id LEFT JOIN hr_roster r ON r.member=m.id WHERE m.id=? AND m.status='active' AND (r.category IS NULL OR r.category IN ('Kantor','Internship'))",
      )
      .bind(clean(b.assignee, 50))
      .first();
    if (!who || !scopes.includes(b.scope) || !/^\d{4}-\d\d-\d\d$/.test(b.due))
      fail('Periksa penerima, platform dan tenggat.');
    await db
      .prepare('INSERT INTO platform_audits VALUES(?,?,?,?,?,?,?,?,?)')
      .bind(
        crypto.randomUUID(),
        who.id,
        u.id,
        b.scope,
        b.due,
        clean(b.brief, 1200),
        '[]',
        'Ditugaskan',
        now(),
      )
      .run();
    return json({ok: true});
  }
  fail('Menu tidak ditemukan.', 404);
}
