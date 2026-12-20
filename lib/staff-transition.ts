import {defaultChiefEmployee} from './data/identity-content';
import {capabilityEmployees} from './capabilities';
import {hrAccess, hrFail as fail, noticeStatements} from './hr-access';
import {employeeSnapshot, ensureDesk} from './hr-desk';
import {ensureHiring} from './hiring';

const json = (data: any) => Response.json(data, {headers: {'Cache-Control': 'private, no-store'}});
const clean = (v: any, limit: number) =>
  String(v ?? '')
    .trim()
    .slice(0, limit);
const date = (v: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;
const unix = () => Math.floor(Date.now() / 1000);

async function officeID(db: any, requested: string) {
  if (requested && !/^U01\d{3}$/.test(requested))
    fail('Nomor pegawai kantor harus berformat U01xxx.');
  const result = await db
    .prepare(
      "SELECT employee FROM members WHERE employee GLOB 'U01[0-9][0-9][0-9]' UNION SELECT employee FROM hr_roster WHERE employee GLOB 'U01[0-9][0-9][0-9]'",
    )
    .all();
  const used = new Set(result.results.map((r: any) => r.employee));
  if (requested) {
    if (used.has(requested)) fail('Nomor pegawai sudah digunakan.', 409);
    return requested;
  }
  const next = Math.max(0, ...[...used].map((s: any) => Number(s.slice(3)))) + 1;
  if (next > 999) fail('Masukkan nomor pegawai kantor yang masih tersedia.', 409);
  return 'U01' + String(next).padStart(3, '0');
}

export async function staffTransition(
  req: Request,
  path: string,
  data: any,
  u: any,
  db: any,
  h: any,
) {
  if (req.method !== 'POST') fail('Metode tidak diizinkan.', 405);
  await ensureDesk(db);
  const access = await hrAccess(db, u);
  if (!access.approve)
    fail('Hanya Kunto atau HR Supervisor yang dapat menyiapkan akun pegawai.', 403);
  if (path === 'staff-transition/wa') return await whatsApp(data, db, h);
  const promote = path === 'staff-transition/promote',
    fromHiring = path === 'staff-transition/draft';
  if (!promote && !fromHiring) fail('Menu tidak ditemukan.', 404);
  const id = clean(data.id, 80),
    joinDate = clean(data.joinDate, 10),
    requested = clean(data.employee, 50).toUpperCase();
  if ((promote || joinDate) && !date(joinDate)) fail('Masukkan tanggal mulai bekerja yang valid.');
  const employee = await officeID(db, requested),
    member = crypto.randomUUID(),
    roster = crypto.randomUUID(),
    stamp = unix();
  let name = '',
    email = '',
    phone = '',
    prior: any = null,
    profile: any = {},
    position = '',
    division = '',
    candidate: any = null;
  if (promote) {
    prior = await employeeSnapshot(db, id);
    if (!prior.member || prior.protected || !prior.active || prior.data.category !== 'Internship')
      fail('Hanya akun internship aktif yang dapat dialihkan.', 409);
    if (prior.member === u.id) fail('Akun ini tidak dapat dialihkan.', 403);
    if (
      await db
        .prepare("SELECT id FROM hr_changes WHERE target=? AND status='pending'")
        .bind(prior.id)
        .first()
    )
      fail('Selesaikan persetujuan HR yang masih menunggu untuk pegawai ini.', 409);
    const old = JSON.parse(prior.m.profile);
    name = prior.data.name;
    email = prior.data.email;
    phone = prior.data.phone;
    const {media, idDocument, signature, officeLevel, employeeStatus, contractEnd, ...copied} = old;
    profile = copied;
    position = clean(data.jobTitle, 100) || 'Karyawan';
    const previous = await db
      .prepare('SELECT division,supervisor,level,enabled FROM report_people WHERE member=?')
      .bind(prior.member)
      .first();
    division =
      previous?.enabled && ['intern', 'staff'].includes(previous.level) ? previous.division : '';
    prior.assignment = previous;
  } else {
    if (!access.owner) fail('Penyiapan akun dari keputusan rekrutmen ini khusus pemilik.', 403);
    await ensureHiring(db);
    candidate = await db
      .prepare(
        'SELECT c.*,p.title,p.department FROM hiring_candidates c JOIN hiring_positions p ON p.id=c.position WHERE c.id=?',
      )
      .bind(id)
      .first();
    if (
      !candidate ||
      candidate.version !== data.version ||
      !['approved', 'management_review'].includes(candidate.stage)
    )
      fail('Periksa keputusan dan versi kandidat terlebih dahulu.', 409);
    if (
      await db
        .prepare('SELECT id FROM hr_roster WHERE source=?')
        .bind('hiring:' + candidate.id)
        .first()
    )
      fail('Profil kandidat ini sudah pernah disiapkan.', 409);
    const contact = JSON.parse(candidate.data);
    name = clean(contact.name, 130);
    email = clean(contact.email, 180);
    phone = clean(contact.phone, 30);
    position = candidate.title;
    division = /^general manager$/i.test(position) ? 'Management' : candidate.department;
  }
  email = email.toLowerCase();
  phone = phone.replace(/[\s()+-]/g, '').replace(/^0/, '62');
  if (!name || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || !/^\d{8,15}$/.test(phone))
    fail('Periksa nama, email dan WhatsApp pada catatan HR.');
  if (
    email &&
    (await db
      .prepare('SELECT id FROM members WHERE lower(email)=? AND id<>?')
      .bind(email, prior?.member || '')
      .first())
  )
    fail('Email sudah terhubung ke akun lain.', 409);
  const level = fromHiring && /^general manager$/i.test(position) ? 'general_manager' : 'staff';
  const source = fromHiring ? 'hiring:' + candidate.id : 'promotion:' + prior.member;
  const supervisor =
    level === 'general_manager'
      ? (
          await db
            .prepare("SELECT id FROM members WHERE employee=? AND status='active'")
            .bind(defaultChiefEmployee)
            .first()
        )?.id
      : prior?.assignment?.supervisor;
  profile = {
    ...profile,
    nickname: employee,
    fullName: name,
    preferredName: profile.preferredName || name.split(/\s+/)[0],
    phone: '+' + phone,
    mobile: profile.mobile || '+' + phone,
    jobTitle: position,
    joinDate,
    employeeStatus: 'Karyawan',
    officeLevel: level === 'general_manager' ? 'Manager' : undefined,
    employmentManaged: true,
  };
  const memberEmail = email || member + '@no-email.invalid';
  const batch = [];
  let guard = '1=1',
    params: any[] = [];
  if (prior) {
    const marker = crypto.randomUUID(),
      archiveEmail = prior.member + '@no-email.invalid',
      note = 'Peralihan internship ke karyawan mulai ' + joinDate + ' · ID baru ' + employee + '.';
    batch.push(
      db
        .prepare(
          "INSERT INTO employment_status(id,active,reason,note,version,updated,actor,marker) SELECT ?,0,'Internship selesai',?,1,?,?,? WHERE EXISTS(SELECT 1 FROM members WHERE id=? AND status='active' AND email=? AND profile=?) AND EXISTS(SELECT 1 FROM hr_roster WHERE id=? AND active=1 AND category='Internship' AND member=?) ON CONFLICT(id) DO UPDATE SET active=0,reason=excluded.reason,note=excluded.note,version=employment_status.version+1,updated=excluded.updated,actor=excluded.actor,marker=excluded.marker",
        )
        .bind(
          prior.id,
          note,
          stamp,
          u.id,
          marker,
          prior.member,
          prior.m.email,
          prior.m.profile,
          prior.id,
          prior.member,
        ),
    );
    guard = 'EXISTS(SELECT 1 FROM employment_status WHERE id=? AND marker=?)';
    params = [prior.id, marker];
    batch.push(
      db
        .prepare("UPDATE members SET status='disabled',email=? WHERE id=? AND " + guard)
        .bind(archiveEmail, prior.member, ...params),
    );
    batch.push(
      db
        .prepare("UPDATE hr_roster SET active=0,email='' WHERE id=? AND " + guard)
        .bind(prior.id, ...params),
    );
    for (const table of ['sessions', 'resets', 'profile_unlocks'])
      batch.push(
        db
          .prepare('DELETE FROM ' + table + ' WHERE member=? AND ' + guard)
          .bind(prior.member, ...params),
      );
    batch.push(
      db
        .prepare(
          'UPDATE employee_onboarding SET invite_token=NULL,invite_hash=NULL,expires=0,sent=0 WHERE member=? AND ' +
            guard,
        )
        .bind(prior.member, ...params),
    );
    batch.push(
      db
        .prepare('UPDATE report_people SET enabled=0 WHERE member=? AND ' + guard)
        .bind(prior.member, ...params),
    );
    batch.push(
      db
        .prepare(
          "INSERT INTO employment_events(id,target,member,active,reason,note,actor,created) SELECT ?,?,?,0,'Internship selesai',?,?,? WHERE " +
            guard,
        )
        .bind(crypto.randomUUID(), prior.id, prior.member, note, u.id, stamp, ...params),
    );
    batch.push(
      db
        .prepare(
          "INSERT INTO audit(id,actor,action,target,created) SELECT ?,?,'member.login.disabled',?,? WHERE " +
            guard,
        )
        .bind(crypto.randomUUID(), u.id, prior.member, stamp, ...params),
    );
  } else {
    guard =
      "EXISTS(SELECT 1 FROM hiring_candidates WHERE id=? AND version=? AND stage IN ('approved','management_review'))";
    params = [candidate.id, candidate.version];
  }
  const ready = batch.length;
  batch.push(
    db
      .prepare(
        "INSERT INTO members(id,nickname,employee,email,profile,password,role,status,created) SELECT ?,?,?,?,?,?,'user','active',? WHERE " +
          guard,
      )
      .bind(
        member,
        employee,
        employee,
        memberEmail,
        JSON.stringify(profile),
        await h.password(h.random()),
        stamp,
        ...params,
      ),
  );
  batch.push(
    db
      .prepare(
        "INSERT INTO hr_roster(id,name,employee,member,category,unit,email,phone,active,source) SELECT ?,?,?,?,'Kantor',?,?,?,1,? WHERE " +
          guard,
      )
      .bind(roster, name, employee, member, division || '', email, phone, source, ...params),
  );
  batch.push(
    db
      .prepare(
        'INSERT INTO employee_onboarding(employee,member,source) SELECT ?,?,? WHERE ' + guard,
      )
      .bind(
        employee,
        member,
        JSON.stringify({
          employee,
          nickname: profile.preferredName,
          email,
          profile,
          warnings: joinDate ? [] : ['Tanggal mulai bekerja belum dicatat HR.'],
        }),
        ...params,
      ),
  );
  if ((promote && division) || level === 'general_manager')
    batch.push(
      db
        .prepare(
          'INSERT INTO report_people(member,division,level,supervisor,enabled) SELECT ?,?,?,?,1 WHERE ' +
            guard,
        )
        .bind(member, division, level, supervisor || null, ...params),
    );
  batch.push(
    db
      .prepare('INSERT INTO audit(id,actor,action,target,created) SELECT ?,?,?,?,? WHERE ' + guard)
      .bind(
        crypto.randomUUID(),
        u.id,
        promote ? 'employment.converted' : 'employee.draft.created',
        member,
        stamp,
        ...params,
      ),
  );
  const result = await db.batch(batch);
  if (result[ready].meta.changes !== 1) fail('Data sumber berubah. Muat ulang dan coba lagi.', 409);
  const notices = await noticeStatements(
    db,
    await capabilityEmployees(db, 'hr_notify'),
    'hr-update',
    'Akun UbuMaker disiapkan',
    name + ' · ' + position + ' · verifikasi profil masih menunggu.',
    roster,
  );
  if (notices.length) await db.batch(notices);
  return json({
    ok: true,
    id: roster,
    employee,
    message: promote
      ? 'Akun intern dinonaktifkan; akun karyawan ' + employee + ' siap diundang.'
      : 'Profil draf ' + employee + ' tersedia di Office; belum ada undangan yang dikirim.',
  });
}

async function whatsApp(data: any, db: any, h: any) {
  const r = await db
    .prepare(
      "SELECT r.*,o.expires,o.invite_token,o.confirmed,o.password_changed FROM hr_roster r JOIN members m ON m.id=r.member JOIN employee_onboarding o ON o.member=r.member WHERE r.id=? AND r.active=1 AND m.status='active' AND r.category='Kantor'",
    )
    .bind(clean(data.id, 80))
    .first();
  if (!r || r.confirmed || r.password_changed || !/^\d{8,15}$/.test(r.phone))
    fail('Akun belum siap, sudah terverifikasi, atau nomor WhatsApp belum valid.', 409);
  const stamp = unix();
  if (data.confirm === true) {
    const ok = await db
      .prepare(
        'UPDATE employee_onboarding SET sent=?,expires=? WHERE member=? AND expires<0 AND invite_token=? AND confirmed=0 AND password_changed=0',
      )
      .bind(stamp, stamp + 172800, r.member, clean(data.version, 128))
      .run();
    if (!ok.meta.changes) fail('Draf sudah berubah atau sudah aktif.', 409);
    return json({ok: true});
  }
  if (r.expires > stamp && data.replace !== true) fail('Undangan sebelumnya masih berlaku.', 409);
  const token = h.random(),
    version = await h.hash(token);
  const saved = await db
    .prepare(
      'UPDATE employee_onboarding SET expires=?,sent=0,invite_hash=?,invite_token=? WHERE member=? AND expires=? AND invite_token IS ? AND confirmed=0 AND password_changed=0',
    )
    .bind(-stamp, 'whatsapp-activation', version, r.member, r.expires, r.invite_token)
    .run();
  if (!saved.meta.changes) fail('Draf berubah. Muat ulang daftar.', 409);
  const message =
    'Halo ' +
    r.name +
    ', selamat bergabung sebagai UbuMaker di Ubu Villa Indonesia!\n\nSilakan buka tautan pribadi berikut untuk mengaktifkan akun Anda.\nhttps://ubu.team/ubu-maker#activate=' +
    token +
    '\n\nID pegawai: ' +
    r.employee +
    '\n\nBuat password pribadi pada tautan itu, lalu masuk, periksa dan lengkapi data profil, centang konfirmasi, lalu tanda tangani sebelum menyimpan. Anda bisa menggambar dengan jari/stylus, mengunggah PNG/JPG/PDF, atau mengetik nama lengkap.\n\nUndangan berlaku 48 jam setelah diaktifkan oleh HR. Mohon jangan teruskan pesan ini. Terima kasih!';
  return json({message, phone: r.phone, version});
}
