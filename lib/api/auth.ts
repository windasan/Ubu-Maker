import {
  json,
  fail,
  password,
  hash,
  random,
  constant,
  limited,
  member,
  log,
  safe,
  required,
  validPass,
  birth,
  db,
  now,
  E,
  Ctx,
  Route,
} from './_context';
import {ensureOrganization} from '../organization';
import {onboardingState, onboardingGate, completeOnboarding} from '../employee-onboarding';
import {
  privateProfile,
  isHR,
  editAllowed,
  readAllowed,
  savePrivate,
  validateID,
  storeID,
} from '../private-profile';
import {validateMedia, saveMedia, deleteMedia} from '../hr-media';
import {validateSignature, storeSignature, deleteSignature} from '../profile-signature';
import {sendRecoveryEmail, sendRegistrationEmail, automationStatus} from '../team-automation';

export const me: Route = {
  path: 'me',
  method: 'GET',
  handler: async ({req}: Ctx) => {
    await ensureOrganization(db());
    const u = await member(req);
    return json({
      member: u ? await safe(u) : null,
      ownerVerified:
        !!req.headers.get('oai-authenticated-user-id') &&
        req.headers.get('oai-authenticated-user-email')?.toLowerCase() === 'kunto2010@gmail.com',
    });
  },
};

export const login: Route = {
  path: 'login',
  method: 'POST',
  handler: async ({req, b}: Ctx) => {
    await limited(req, 'login', 10);
    const employee = String(b.employee || '')
      .trim()
      .toUpperCase();
    const u = await db()
      .prepare('SELECT * FROM members WHERE employee=? COLLATE NOCASE')
      .bind(employee)
      .first();
    const enrollment = u ? await onboardingState(u.id) : null;
    const temporary = !!enrollment && !enrollment.password_changed && !!enrollment.sent;
    const stored = (temporary ? enrollment.invite_hash : u?.password) || 'dummy:invalid';
    const test = await password(String(b.password || '').slice(0, 128), stored.split(':')[0]);
    if (
      !u ||
      u.status !== 'active' ||
      !constant(test, stored) ||
      (temporary && enrollment.expires <= now())
    )
      fail('Login gagal. Periksa Employee ID, password, atau masa berlaku undangan.', 401);
    const token = random(),
      ttl = temporary ? 1800 : 43200;
    await db()
      .prepare('INSERT INTO sessions VALUES (?,?,?)')
      .bind(await hash(token), u.id, now() + ttl)
      .run();
    return json({member: await safe(u)}, 200, {
      'Set-Cookie': `ubu_session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${ttl}`,
    });
  },
};

export const logout: Route = {
  path: 'logout',
  method: 'POST',
  handler: async ({req}: Ctx) => {
    const t = req.headers.get('cookie')?.match(/(?:^|;\s*)ubu_session=([^;]+)/)?.[1];
    if (t)
      await db()
        .prepare('DELETE FROM sessions WHERE token=?')
        .bind(await hash(t))
        .run();
    return json({ok: true}, 200, {
      'Set-Cookie': 'ubu_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0',
    });
  },
};

export const passwordChange: Route = {
  path: 'password/change',
  method: 'POST',
  auth: 'member',
  handler: async ({req, b, u}: Ctx) => {
    await limited(req, 'password-change', 6);
    const s = await onboardingState(u.id),
      current = String(b.currentPassword || '').slice(0, 128);
    const normal = constant(await password(current, u.password.split(':')[0]), u.password),
      temporary =
        !!s?.invite_hash &&
        s.expires > now() &&
        constant(await password(current, s.invite_hash.split(':')[0]), s.invite_hash);
    if (!normal && !temporary) fail('Password saat ini tidak sesuai.', 403);
    validPass(b.password);
    if (
      constant(await password(b.password, u.password.split(':')[0]), u.password) ||
      (s?.invite_hash &&
        constant(await password(b.password, s.invite_hash.split(':')[0]), s.invite_hash))
    )
      fail('Password baru harus berbeda dari password sebelumnya.');
    const next = await password(b.password);
    await db().batch([
      db().prepare('UPDATE members SET password=? WHERE id=?').bind(next, u.id),
      db().prepare('DELETE FROM sessions WHERE member=?').bind(u.id),
      db().prepare('DELETE FROM resets WHERE member=?').bind(u.id),
    ]);
    await db()
      .prepare(
        'UPDATE employee_onboarding SET password_changed=1,invite_hash=NULL,invite_token=NULL,expires=0 WHERE member=?',
      )
      .bind(u.id)
      .run();
    if (u.role === 'super_admin')
      await db()
        .prepare('INSERT OR IGNORE INTO limits(key,count,expires) VALUES (?,1,?)')
        .bind('kunto-password-setup-20261016', 4102444800)
        .run();
    await log(u, 'password.changed', u.id);
    return json({message: 'Password berhasil diubah. Silakan masuk kembali.'}, 200, {
      'Set-Cookie': 'ubu_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0',
    });
  },
};

export const passwordForgot: Route = {
  path: 'password/forgot',
  method: 'POST',
  handler: async ({req, b}: Ctx) => {
    await limited(req, 'forgot', 5, 3600);
    if (!automationStatus(E()).configured)
      fail('Pemulihan email belum aktif. Hubungi HR untuk mengaktifkan pengiriman Ubu Maker.', 503);
    const email = String(b.email || '')
      .trim()
      .toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150)
      fail('Masukkan email yang terdaftar.');
    const message =
      'Jika email terdaftar dan akun aktif, instruksi pemulihan dikirim dari ubu.maker@gmail.com, dengan CC ke HR. Periksa inbox dan spam.';
    const u = await db()
      .prepare('SELECT * FROM members WHERE lower(email)=? AND status=?')
      .bind(email, 'active')
      .first();
    if (!u) return json({message});
    const enrollment = await onboardingState(u.id);
    if (enrollment && !enrollment.sent && !enrollment.password_changed && !enrollment.confirmed)
      return json({message});
    const key = 'forgot-member:' + u.id + ':' + Math.floor(now() / 900);
    const count = await db()
      .prepare(
        'INSERT INTO limits(key,count,expires) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count',
      )
      .bind(key, now() + 900)
      .first();
    if (count.count > 1) return json({message});
    const token = random(),
      digest = await hash(token);
    await db().batch([
      // Only the newest recovery link stays usable.
      db().prepare('DELETE FROM resets WHERE member=?').bind(u.id),
      db()
        .prepare('INSERT INTO resets VALUES (?,?,?)')
        .bind(digest, u.id, now() + 1800),
    ]);
    try {
      await sendRecoveryEmail(E(), u, token);
      await log(u, 'password.recovery.emailed', u.id);
    } catch {
      await db().prepare('DELETE FROM resets WHERE token=?').bind(digest).run();
      await db().prepare('DELETE FROM limits WHERE key=?').bind(key).run();
      fail('Email belum dapat dikirim. Silakan coba lagi atau hubungi HR.', 503);
    }
    return json({message});
  },
};

export const reset: Route = {
  path: 'reset',
  method: 'POST',
  handler: async ({req, b}: Ctx) => {
    await limited(req, 'reset', 8);
    const t = await hash(String(b.token || ''));
    const p = await password(validPass(b.password));
    const r = await db()
      .prepare('DELETE FROM resets WHERE token=? AND expires>? RETURNING member')
      .bind(t, now())
      .first();
    if (!r) fail('Kode reset tidak valid atau kedaluwarsa.');
    await db().batch([
      db().prepare('UPDATE members SET password=? WHERE id=?').bind(p, r.member),
      db().prepare('DELETE FROM sessions WHERE member=?').bind(r.member),
      db().prepare('DELETE FROM resets WHERE member=?').bind(r.member),
    ]);
    await db()
      .prepare(
        'UPDATE employee_onboarding SET password_changed=1,invite_hash=NULL,invite_token=NULL,expires=0 WHERE member=?',
      )
      .bind(r.member)
      .run();
    await log({id: r.member}, 'password.recovery.completed', r.member);
    return json({message: 'Password diperbarui. Silakan login kembali.'});
  },
};

export const ownerReset: Route = {
  path: 'owner/reset',
  method: 'POST',
  handler: async ({req, b}: Ctx) => {
    if (
      !req.headers.get('oai-authenticated-user-id') ||
      req.headers.get('oai-authenticated-user-email')?.toLowerCase() !== 'kunto2010@gmail.com'
    )
      fail('Verifikasi pemilik diperlukan.', 403);
    const u = await db().prepare('SELECT * FROM members WHERE role=?').bind('super_admin').first();
    if (!u) fail('Registrasi Kunto terlebih dahulu.');
    await db().batch([
      db()
        .prepare('UPDATE members SET password=? WHERE id=?')
        .bind(await password(validPass(b.password)), u.id),
      db().prepare('DELETE FROM sessions WHERE member=?').bind(u.id),
      // An outstanding recovery link must not survive the password change.
      db().prepare('DELETE FROM resets WHERE member=?').bind(u.id),
    ]);
    return json({message: 'Password Kunto diperbarui. Silakan login.'});
  },
};

export const register: Route = {
  path: 'register',
  method: 'POST',
  handler: async (ctx: Ctx) => {
    if (ctx.path === 'register')
      fail('Akun disiapkan HR. Gunakan Verifikasi pertama dari email undangan.', 403);
    return registerProfile(ctx);
  },
};

export const profile: Route = {
  path: 'profile',
  method: 'POST',
  auth: 'member',
  handler: async (ctx: Ctx) => registerProfile(ctx),
};

async function registerProfile({req, b, files, u: actor}: Ctx) {
  let editing = actor;
  if (actor && b.member && b.member !== actor.id) {
    await onboardingGate(actor);
    if (!(await isHR(actor)))
      fail('Gunakan Kelola Data HR untuk mengajukan perubahan kepada HR Supervisor.', 403);
    editing = await db().prepare('SELECT * FROM members WHERE id=?').bind(String(b.member)).first();
    if (!editing) fail('Akun tidak ditemukan.', 404);
  }
  const onboardingRecord = editing ? await onboardingState(editing.id) : null;
  const firstConfirm =
    !!onboardingRecord && !onboardingRecord.confirmed && actor?.id === editing?.id;
  if (firstConfirm) {
    if (!onboardingRecord.password_changed) fail('Ganti password terlebih dahulu.', 403);
    if (b.confirmData !== true) fail('Konfirmasikan kebenaran data terlebih dahulu.');
    await db()
      .prepare('INSERT OR IGNORE INTO profile_state(member) VALUES (?)')
      .bind(editing.id)
      .run();
    const sessionToken =
      req.headers.get('cookie')?.match(/(?:^|;\s*)ubu_session=([^;]+)/)?.[1] || '';
    await db()
      .prepare(
        'INSERT INTO profile_unlocks VALUES (?,?,?) ON CONFLICT(session) DO UPDATE SET member=excluded.member,expires=excluded.expires',
      )
      .bind(await hash(sessionToken), actor.id, now() + 300)
      .run();
  }
  if (editing) {
    if (!firstConfirm) await editAllowed(req, actor, editing.id);
    b.nickname = editing.nickname;
    b.email = editing.email;
    b.employee = editing.employee;
  }
  await limited(req, 'register', 8, 3600);
  const nickname = required(b, 'nickname', 40);
  if (!/^[a-zA-Z0-9._ -]{2,40}$/.test(nickname))
    fail('Nickname hanya huruf, angka, spasi, titik, garis.');
  const email = required(b, 'email').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Email tidak valid.');
  const owner =
    nickname.toLowerCase() === 'kunto' &&
    email === 'kunto2010@gmail.com' &&
    !!req.headers.get('oai-authenticated-user-id') &&
    req.headers.get('oai-authenticated-user-email')?.toLowerCase() === email;
  if (nickname.toLowerCase() === 'kunto' && !owner && !editing)
    fail('Aktivasi Kunto memerlukan verifikasi pemilik melalui ChatGPT.', 403);
  const employee = required(b, 'employee', 50);
  if (!birth(b.birthDate)) fail('Tanggal lahir tidak valid.');
  if (
    !['male', 'female'].includes(b.gender) ||
    !['single', 'married', 'formerly_married'].includes(b.marital)
  )
    fail('Periksa jenis kelamin dan status perkawinan.');
  const children = Array.isArray(b.children) ? b.children : [];
  if (
    children.length > 20 ||
    children.some(
      (x: any) =>
        !x.name ||
        x.name.length > 100 ||
        !birth(x.birthDate) ||
        (x.gender && !['male', 'female'].includes(x.gender)),
    )
  )
    fail('Periksa data anak.');
  if (b.spouseBirthDate && !birth(b.spouseBirthDate)) fail('Tanggal lahir pasangan tidak valid.');
  const profile: any = {
    spouseBirthDate:
      b.marital === 'married'
        ? (b.spouseBirthDate ??
          (editing ? JSON.parse(editing.profile).spouseBirthDate : null) ??
          null)
        : null,
    joinDate: String(
      b.joinDate || (editing ? JSON.parse(editing.profile).joinDate : '') || '',
    ).slice(0, 10),
    religion: String(b.religion || (editing ? JSON.parse(editing.profile).religion : '') || '')
      .trim()
      .slice(0, 100),
    birthPlace: required(b, 'birthPlace', 100),
    mobile: required(b, 'mobile', 30),
    nationalId: required(b, 'nationalId', 16),
    fullName: required(b, 'fullName'),
    nickname,
    phone: required(b, 'phone', 30),
    birthDate: b.birthDate,
    address: required(b, 'address', 800),
    gender: b.gender,
    marital: b.marital,
    spouse: b.marital === 'married' ? required(b, 'spouse') : null,
    children,
    jobTitle: required(b, 'jobTitle', 100),
  };
  if (!/^\d{16}$/.test(profile.nationalId)) fail('Nomor KTP harus 16 digit.');
  profile.phone = profile.phone.replace(/[\s()-]/g, '').replace(/^\+?62/, '0');
  if (!/^08[0-9]{8,12}$/.test(profile.phone) && !/^\+[1-9][0-9]{7,14}$/.test(profile.phone))
    fail('WhatsApp harus 08… atau kode negara internasional, misalnya +974….');
  if (editing) {
    const old = JSON.parse(editing.profile);
    profile.preferredName = firstConfirm ? required(b, 'preferredName', 40) : old.preferredName;
    profile.employmentManaged = old.employmentManaged;
    if (old.employmentManaged) {
      profile.jobTitle = old.jobTitle;
      profile.joinDate = old.joinDate || profile.joinDate;
    }
    profile.officeLevel = old.officeLevel;
    profile.employeeStatus = old.employeeStatus;
    profile.contractEnd = old.contractEnd;
    profile.media = old.media;
    profile.idDocument = old.idDocument;
    profile.signature = old.signature;
    const signed = firstConfirm ? await validateSignature(b, files, profile.fullName) : null;
    const uploads: any[] = [];
    try {
      if (files?.get('idPhoto')) {
        profile.idDocument = await storeID(editing.id, await validateID(files.get('idPhoto')));
        uploads.push(profile.idDocument);
      }
      if (files?.get('portrait')) {
        const portrait = await validateID(files.get('portrait'));
        profile.media = {...(old.media || {}), photo: await storeID(editing.id, portrait)};
        uploads.push(profile.media.photo);
      }
      if (files?.get('voice')) {
        const checked = await validateMedia(files, {...b, gender: 'female'});
        const recorded = await saveMedia(E().BUCKET, editing.id, checked, b);
        profile.media = {...(profile.media || {}), ...recorded};
        uploads.push(recorded.voice);
        if (recorded.photo) uploads.push(recorded.photo);
      }
      if (firstConfirm && !profile.media?.voice)
        fail('Pilih satu pertanyaan dan lengkapi rekaman suara.');
      if (firstConfirm && !profile.idDocument)
        fail('Foto KTP diperlukan untuk konfirmasi pertama.');
      if (profile.gender === 'male' && !profile.media?.photo)
        fail('Pasfoto wajib untuk laki-laki.');
      if (signed) profile.signature = await storeSignature(editing.id, signed);
      await savePrivate(req, actor, editing, profile, b.version);
    } catch (e) {
      if (signed && profile.signature !== old.signature) await deleteSignature(profile.signature);
      for (const item of uploads) await E().BUCKET.delete(item.key);
      throw e;
    }
    if (signed && profile.signature !== old.signature) await deleteSignature(old.signature);
    if (profile.idDocument !== old.idDocument && old.idDocument?.key)
      await E().BUCKET.delete(old.idDocument.key);
    if (profile.media?.photo !== old.media?.photo && old.media?.photo?.key)
      await E().BUCKET.delete(old.media.photo.key);
    if (profile.media?.voice !== old.media?.voice && old.media?.voice?.key)
      await E().BUCKET.delete(old.media.voice.key);
    if (firstConfirm) {
      await completeOnboarding(editing.id);
      await log(actor, 'onboarding.confirmed', editing.id);
    }
    return json({
      member: await safe(editing),
      message: firstConfirm
        ? 'Verifikasi pertama tersimpan. HR akan meninjau data Anda.'
        : 'Data tersimpan.',
    });
  }
  const mediaFiles = await validateMedia(files, b),
    idFile = files?.get('idPhoto') ? await validateID(files.get('idPhoto')) : null;
  const pw = await password(validPass(b.password));
  const id = crypto.randomUUID();
  profile.media = await saveMedia(E().BUCKET, id, mediaFiles, b);
  try {
    if (idFile) profile.idDocument = await storeID(id, idFile);
    await db()
      .prepare(
        'INSERT INTO members(id,nickname,employee,email,profile,password,role,status,created) VALUES (?,?,?,?,?,?,?,?,?)',
      )
      .bind(
        id,
        nickname,
        employee,
        email,
        JSON.stringify(profile),
        pw,
        owner ? 'super_admin' : profile.jobTitle === 'Internship' ? 'user' : 'supervisor',
        owner ? 'active' : 'pending',
        now(),
      )
      .run();
  } catch (e) {
    await deleteMedia(E().BUCKET, profile.media);
    if (profile.idDocument?.key) await E().BUCKET.delete(profile.idDocument.key);
    fail('Registrasi gagal. Periksa nickname, email dan nomor pegawai.');
  }
  await log({id}, 'registration.email.pending', id);
  try {
    await sendRegistrationEmail(E(), {nickname, employee, email, jobTitle: profile.jobTitle});
    await log({id}, 'registration.email.sent', id);
  } catch {
    /* Registration is saved; super admin can resend the pending HR notice after activation. */
  }
  return json({
    message: owner
      ? 'Akun Kunto aktif. Silakan login dengan Employee ID dan password.'
      : 'Data tersimpan. Akun menunggu verifikasi HR/admin; setelah disetujui silakan login.',
  });
}

export const privateProfileRoute: Route = {
  prefix: 'profile/',
  auth: 'member',
  handler: async ({req, path, b, files, u}: Ctx) => privateProfile(req, path, b, files, u),
};

export const mediaGet: Route = {
  prefix: 'media/',
  method: 'GET',
  auth: 'member',
  handler: async ({req, path, u}: Ctx) => {
    const [, id, kind, extra] = path.split('/');
    if (extra || !['photo', 'voice'].includes(kind)) fail('Tidak ditemukan.', 404);
    await readAllowed(req, u, id);
    const target = await db().prepare('SELECT profile FROM members WHERE id=?').bind(id).first();
    const meta = target && JSON.parse(target.profile).media?.[kind];
    if (!meta?.key) fail('Media belum tersedia.', 404);
    const object = await E().BUCKET?.get(meta.key);
    if (!object) fail('Media belum tersedia.', 404);
    return new Response(object.body, {
      headers: {
        'Content-Type': meta.type,
        'Content-Length': String(object.size),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  },
};

export const mediaPost: Route = {
  path: 'media',
  method: 'POST',
  auth: 'member',
  handler: async ({req, b, files, u}: Ctx) => {
    await editAllowed(req, u, u.id);
    await limited(req, 'media', 12, 3600);
    const profile = JSON.parse(u.profile),
      old = profile.media;
    const checked = await validateMedia(files, {...b, gender: profile.gender});
    profile.media = await saveMedia(E().BUCKET, u.id, checked, b);
    try {
      await savePrivate(req, u, u, profile, b.version);
    } catch (e) {
      await deleteMedia(E().BUCKET, profile.media);
      throw e;
    }
    await deleteMedia(E().BUCKET, old);
    await log(u, 'media.update', u.id);
    return json({member: await safe({...u, profile: JSON.stringify(profile)})});
  },
};

export const preferredName: Route = {
  path: 'preferred-name',
  method: 'POST',
  auth: 'member',
  handler: async ({b, u}: Ctx) => {
    const name = required(b, 'name', 40);
    await db()
      .prepare("UPDATE members SET profile=json_set(profile,'$.preferredName',?) WHERE id=?")
      .bind(name, u.id)
      .run();
    return json({ok: true});
  },
};
