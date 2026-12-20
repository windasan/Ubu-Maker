import {hasCapability, capabilityCondition} from './capabilities';
import {
  validateSignature,
  storeSignature,
  deleteSignature,
  signatureSummary,
  downloadSignature,
} from './profile-signature';
import {ensureHr} from './hr-access';
import {staffCategorySql, staffNameSql} from './staff-category';
import {env} from 'cloudflare:workers';
const E = () => env as any,
  db = () => E().DB,
  now = () => Math.floor(Date.now() / 1000);
const fail = (s: string, status = 400): never => {
  throw Object.assign(new Error(s), {status});
};
const json = (v: any) =>
  new Response(JSON.stringify(v), {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
const digest = async (s: string) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))),
    x => x.toString(16).padStart(2, '0'),
  ).join('');
async function session(req: Request) {
  return digest(req.headers.get('cookie')?.match(/(?:^|;\s*)ubu_session=([^;]+)/)?.[1] || '');
}
export async function isHR(u: any) {
  return (
    u.role === 'super_admin' ||
    !!(await db()
      .prepare(
        "SELECT member FROM report_people WHERE member=? AND (level='hr' OR (division='HR & GA' AND level IN ('spv','manager','general_manager'))) AND enabled=1",
      )
      .bind(u.id)
      .first())
  );
}
export async function profileState(id: string) {
  await db().prepare('INSERT OR IGNORE INTO profile_state(member) VALUES (?)').bind(id).run();
  return db().prepare('SELECT * FROM profile_state WHERE member=?').bind(id).first();
}
async function unlocked(req: Request, u: any) {
  return !!(await db()
    .prepare('SELECT session FROM profile_unlocks WHERE session=? AND member=? AND expires>?')
    .bind(await session(req), u.id, now())
    .first());
}
export async function readAllowed(req: Request, u: any, id: string) {
  if (
    (id !== u.id && !(await isHR(u)) && !hasCapability(u, 'hr_view')) ||
    !(await unlocked(req, u))
  )
    fail('Buka data pribadi dengan tanggal lahir terlebih dahulu.', 403);
}
export async function editAllowed(req: Request, u: any, id: string) {
  await readAllowed(req, u, id);
  const state = await profileState(id);
  if (state.verified && !(await isHR(u)))
    fail('Data sudah diverifikasi. Ajukan permintaan perubahan ke HR.', 403);
  return state;
}
export async function savePrivate(req: Request, u: any, target: any, profile: any, version: any) {
  await editAllowed(req, u, target.id);
  if (!Number.isInteger(version)) fail('Muat ulang profil sebelum menyimpan.', 409);
  const marker = crypto.randomUUID(),
    hr = await isHR(u),
    database = db(),
    guard = 'EXISTS (SELECT 1 FROM profile_state WHERE member=? AND marker=?)';
  const stmts = [
    database
      .prepare(
        'UPDATE profile_state SET version=version+1,marker=? WHERE member=? AND version=? AND (?=1 OR verified=0)',
      )
      .bind(marker, target.id, version, hr ? 1 : 0),
    database
      .prepare('UPDATE members SET profile=? WHERE id=? AND ' + guard)
      .bind(JSON.stringify(profile), target.id, target.id, marker),
    database
      .prepare('INSERT INTO audit(id,actor,action,target,created) SELECT ?,?,?,?,? WHERE ' + guard)
      .bind(crypto.randomUUID(), u.id, 'profile.update', target.id, now(), target.id, marker),
  ];
  const phone = String(profile.phone || '')
    .replace(/[\s()+-]/g, '')
    .replace(/^0/, '62');
  // Keep the contact used for invitations in sync for self-service and supervisor edits.
  stmts.push(
    database
      .prepare(
        "UPDATE hr_roster SET name=?,phone=? WHERE (member=? OR employee=?) AND category<>'Arsip duplikat' AND " +
          guard,
      )
      .bind(
        profile.fullName || target.nickname,
        phone,
        target.id,
        target.employee,
        target.id,
        marker,
      ),
  );
  if (String(JSON.parse(target.profile).phone || '') !== String(profile.phone || ''))
    stmts.push(
      database
        .prepare(
          'UPDATE employee_onboarding SET invite_token=NULL,invite_hash=NULL,expires=0,sent=0 WHERE member=? AND ' +
            guard,
        )
        .bind(target.id, target.id, marker),
    );
  if (hr) {
    await ensureHr(database);
    const simple = (p: any) =>
      Object.fromEntries(
        Object.entries(p)
          .filter(([k]) => !['media', 'idDocument', 'signature'].includes(k))
          .map(([k, v]) => [
            k === 'fullName' ? 'name' : k,
            typeof v === 'object' ? JSON.stringify(v) : v,
          ]),
      );
    const before = simple(JSON.parse(target.profile)),
      after = simple(profile);
    stmts.push(
      database
        .prepare(
          "INSERT INTO hr_changes(id,kind,target,payload,before_data,version,actor,status,reviewer,note,review_note,created,updated) SELECT ?,?,?,?,?,?,?,'approved',?,'Pembaruan profil rinci oleh HR Supervisor','Disimpan langsung oleh HR Supervisor',?,? WHERE " +
            guard,
        )
        .bind(
          crypto.randomUUID(),
          'employee-profile',
          target.id,
          JSON.stringify({data: after}),
          JSON.stringify({data: before}),
          version,
          u.id,
          u.id,
          now(),
          now(),
          target.id,
          marker,
        ),
    );
    stmts.push(
      database
        .prepare(
          `INSERT INTO maker_notifications(id,recipient,kind,title,body,target,created) SELECT lower(hex(randomblob(16))),m.id,'hr-update','Data HR diperbarui',?,?,? FROM members m WHERE ${capabilityCondition('hr_notify')} AND m.status='active' AND ` +
            guard,
        )
        .bind(
          (profile.fullName || target.nickname) + ' · Profil rinci diperbarui oleh HR Supervisor.',
          target.id,
          now(),
          target.id,
          marker,
        ),
    );
  }
  const r = await database.batch(stmts);
  if (r[0].meta.changes !== 1) fail('Profil telah berubah atau diverifikasi. Muat ulang.', 409);
  await database.prepare('DELETE FROM profile_unlocks WHERE member=?').bind(target.id).run();
}
export async function validateID(file: any) {
  if (!(file instanceof File) || file.size < 32 || file.size > 1000000)
    fail('Foto KTP diperlukan, maksimal 1 MB setelah kompresi.');
  const b = new Uint8Array(await file.slice(0, 3).arrayBuffer());
  if (file.type !== 'image/jpeg' || b[0] !== 255 || b[1] !== 216 || b[2] !== 255)
    fail('Gunakan foto KTP JPEG dari kamera/galeri.');
  return file;
}
export async function storeID(id: string, file: File) {
  const key = 'hr/' + id + '/id/' + crypto.randomUUID() + '.jpg';
  await E().BUCKET.put(key, await file.arrayBuffer(), {httpMetadata: {contentType: 'image/jpeg'}});
  return {key, type: 'image/jpeg', size: file.size};
}
export async function privateProfile(
  req: Request,
  path: string,
  b: any,
  files: FormData | null,
  u: any,
) {
  const hr = await isHR(u),
    url = new URL(req.url),
    id = String(b.member || url.searchParams.get('member') || u.id);
  const reviewer = hr || hasCapability(u, 'hr_view'),
    browse = reviewer;
  if (id !== u.id && !browse) fail('Khusus HR dan super admin.', 403);
  if (path === 'profile/status' && req.method === 'GET') {
    const s = await profileState(id);
    return json({
      verified: !!s.verified,
      version: s.version,
      canHR: hr,
      canBrowse: browse,
      unlocked: await unlocked(req, u),
      canEdit: hr || !s.verified,
    });
  }
  if (path === 'profile/unlock' && req.method === 'POST') {
    const sessionId = await session(req),
      key = 'profile-pin:' + u.id + ':' + Math.floor(now() / 900);
    const limit = await db()
      .prepare(
        'INSERT INTO limits VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count',
      )
      .bind(key, now() + 900)
      .first();
    if (limit.count > 6) fail('Terlalu banyak percobaan. Coba lagi dalam 15 menit.', 429);
    const dob = JSON.parse(u.profile).birthDate || '',
      expected = /^\d{4}-\d{2}-\d{2}$/.test(dob)
        ? dob.slice(8, 10) + dob.slice(5, 7) + dob.slice(2, 4)
        : '';
    if (!/^\d{6}$/.test(b.code) || !expected || b.code !== expected)
      fail('Tanggal lahir tidak sesuai. Jika belum tercatat, hubungi HR.', 403);
    await db()
      .prepare(
        'INSERT INTO profile_unlocks VALUES (?,?,?) ON CONFLICT(session) DO UPDATE SET member=excluded.member,expires=excluded.expires',
      )
      .bind(sessionId, u.id, now() + 300)
      .run();
    return json({ok: true});
  }
  if (path === 'profile/lock' && req.method === 'POST') {
    await db()
      .prepare('DELETE FROM profile_unlocks WHERE session=?')
      .bind(await session(req))
      .run();
    return json({ok: true});
  }
  if (path === 'profile/view' && req.method === 'GET') {
    await readAllowed(req, u, id);
    const t = await db().prepare('SELECT * FROM members WHERE id=?').bind(id).first();
    if (!t) fail('Akun tidak ditemukan.', 404);
    const p = JSON.parse(t.profile),
      s = await profileState(id);
    if (p.media)
      p.media = {photo: !!p.media.photo, voice: !!p.media.voice, question: p.media.question};
    p.idDocument = !!p.idDocument;
    p.signature = signatureSummary(p.signature);
    return json({
      member: {id: t.id, nickname: t.nickname, email: t.email, employee: t.employee, profile: p},
      verified: !!s.verified,
      version: s.version,
      canEdit: hr || (id === u.id && !s.verified),
      canHR: hr,
      canReview: reviewer,
    });
  }
  if (path === 'profile/signature' && req.method === 'GET') {
    await readAllowed(req, u, id);
    const t = await db().prepare('SELECT profile FROM members WHERE id=?').bind(id).first();
    return downloadSignature(t && JSON.parse(t.profile).signature);
  }
  if (path === 'profile/signature' && req.method === 'POST') {
    if (id !== u.id) fail('Tanda tangan harus ditambahkan sendiri oleh pemilik akun.', 403);
    await readAllowed(req, u, u.id);
    const p = JSON.parse(u.profile),
      s = await profileState(u.id);
    if (p.signature) fail('Tanda tangan sudah tersimpan. Hubungi HR jika perlu koreksi.', 409);
    if (b.version !== s.version) fail('Profil sudah berubah. Buka kembali profil.', 409);
    const sig = await storeSignature(
      u.id,
      await validateSignature(b, files, String(p.fullName || '')),
    );
    const marker = crypto.randomUUID();
    try {
      const r = await db().batch([
        db()
          .prepare(
            "UPDATE profile_state SET version=version+1,marker=? WHERE member=? AND version=? AND EXISTS(SELECT 1 FROM members WHERE id=? AND profile=? AND status='active')",
          )
          .bind(marker, u.id, s.version, u.id, u.profile),
        db()
          .prepare(
            "UPDATE members SET profile=json_set(profile,'$.signature',json(?)) WHERE id=? AND EXISTS(SELECT 1 FROM profile_state WHERE member=? AND marker=?)",
          )
          .bind(JSON.stringify(sig), u.id, u.id, marker),
        db()
          .prepare(
            'INSERT INTO audit SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM profile_state WHERE member=? AND marker=?)',
          )
          .bind(crypto.randomUUID(), u.id, 'profile.signature.saved', u.id, now(), u.id, marker),
      ]);
      if (!r[0].meta.changes) fail('Profil sudah berubah. Buka kembali profil.', 409);
    } catch (e) {
      await deleteSignature(sig);
      throw e;
    }
    return json({ok: true});
  }
  if (path === 'profile/id' && req.method === 'GET') {
    await readAllowed(req, u, id);
    const t = await db().prepare('SELECT profile FROM members WHERE id=?').bind(id).first(),
      meta = t && JSON.parse(t.profile).idDocument;
    if (!meta?.key) fail('Foto KTP belum ada.', 404);
    const f = await E().BUCKET.get(meta.key);
    if (!f) fail('Foto tidak ditemukan.', 404);
    return new Response(f.body, {
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  }
  if (path === 'profile/verify' && req.method === 'POST') {
    if (!reviewer) fail('Khusus HR dan super admin.', 403);
    await readAllowed(req, u, id);
    const initial = await db()
      .prepare('SELECT confirmed FROM employee_onboarding WHERE member=?')
      .bind(id)
      .first();
    if (!initial?.confirmed)
      fail('Karyawan harus menyelesaikan verifikasi awal terlebih dahulu.', 409);
    const target = await db().prepare('SELECT profile FROM members WHERE id=?').bind(id).first();
    if (!target) fail('Akun tidak ditemukan.', 404);
    const p = JSON.parse(target.profile);
    if (
      !p.birthDate ||
      !p.fullName ||
      !p.nationalId ||
      !p.idDocument ||
      (p.gender === 'male' && !p.media?.photo)
    )
      fail('Lengkapi profil dan foto KTP sebelum verifikasi.');
    await profileState(id);
    const marker = crypto.randomUUID(),
      r = await db().batch([
        db()
          .prepare(
            'UPDATE profile_state SET verified=1,version=version+1,marker=? WHERE member=? AND version=? AND verified=0',
          )
          .bind(marker, id, Number(b.version)),
        db()
          .prepare(
            'INSERT INTO audit SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM profile_state WHERE member=? AND marker=?)',
          )
          .bind(crypto.randomUUID(), u.id, 'profile.verified', id, now(), id, marker),
      ]);
    if (!r[0].meta.changes) fail('Profil sudah berubah. Muat ulang.', 409);
    return json({ok: true});
  }

  if (path === 'profile/review-ready' && req.method === 'POST') {
    if (!reviewer) fail('Khusus peninjau HR.', 403);
    await readAllowed(req, u, u.id);
    const rows = (
      await db()
        .prepare(
          "SELECT m.id,m.nickname,m.profile,s.version FROM members m JOIN employee_onboarding o ON o.member=m.id LEFT JOIN profile_state s ON s.member=m.id WHERE m.status='active' AND o.confirmed=1 AND coalesce(s.verified,0)=0",
        )
        .all()
    ).results;
    const reviewed: string[] = [],
      skipped: string[] = [];
    for (const t of rows) {
      const p = JSON.parse(t.profile);
      if (
        !p.birthDate ||
        !p.fullName ||
        !p.nationalId ||
        !p.idDocument ||
        (p.gender === 'male' && !p.media?.photo)
      ) {
        skipped.push(t.nickname);
        continue;
      }
      const state = await profileState(t.id),
        marker = crypto.randomUUID();
      const r = await db().batch([
        db()
          .prepare(
            "UPDATE profile_state SET verified=1,version=version+1,marker=? WHERE member=? AND version=? AND verified=0 AND EXISTS (SELECT 1 FROM employee_onboarding o JOIN members m ON m.id=o.member WHERE o.member=? AND o.confirmed=1 AND m.status='active')",
          )
          .bind(marker, t.id, state.version, t.id),
        db()
          .prepare(
            'INSERT INTO audit SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM profile_state WHERE member=? AND marker=?)',
          )
          .bind(crypto.randomUUID(), u.id, 'profile.verified', t.id, now(), t.id, marker),
      ]);
      if (r[0].meta.changes === 1) reviewed.push(t.nickname);
      else skipped.push(t.nickname);
    }
    return json({reviewed, skipped});
  }
  if (path === 'profile/requests' && req.method === 'GET') {
    if (hr) await readAllowed(req, u, u.id);
    const rows = await db()
      .prepare(
        `SELECT r.*,${staffNameSql} AS nickname FROM profile_requests r JOIN members m ON m.id=r.member ` +
          (hr ? '' : 'WHERE r.member=? ') +
          'ORDER BY r.created DESC LIMIT 200',
      )
      .bind(...(hr ? [] : [u.id]))
      .all();
    return json({rows: rows.results, canHR: hr, canReview: reviewer});
  }
  if (path === 'profile/request' && req.method === 'POST') {
    const note = String(b.note || '').trim();
    if (!note || note.length > 3000) fail('Isi catatan perubahan (maksimal 3000 karakter).');
    if (
      await db()
        .prepare("SELECT id FROM profile_requests WHERE member=? AND status='pending'")
        .bind(u.id)
        .first()
    )
      fail('Masih ada permintaan yang menunggu HR.');
    const requestId = crypto.randomUUID();
    await db().batch([
      db()
        .prepare("INSERT INTO profile_requests VALUES (?,?,?,'pending',?,?,NULL,'')")
        .bind(requestId, u.id, note, now(), now()),
      db()
        .prepare('INSERT INTO audit VALUES (?,?,?,?,?)')
        .bind(crypto.randomUUID(), u.id, 'profile.requested', u.id, now()),
    ]);
    return json({ok: true});
  }
  if (path === 'profile/resolve' && req.method === 'POST') {
    if (!hr) fail('Khusus HR dan super admin.', 403);
    if (!['done', 'rejected'].includes(b.status) || !String(b.response || '').trim())
      fail('Isi hasil penanganan HR.');
    const r = await db()
      .prepare(
        "UPDATE profile_requests SET status=?,response=?,actor=?,updated=? WHERE id=? AND status='pending' RETURNING member",
      )
      .bind(b.status, String(b.response).trim().slice(0, 3000), u.id, now(), String(b.id))
      .first();
    if (!r) fail('Permintaan telah ditangani.', 409);
    await db()
      .prepare('INSERT INTO audit VALUES (?,?,?,?,?)')
      .bind(crypto.randomUUID(), u.id, 'profile.request.' + b.status, r.member, now())
      .run();
    return json({ok: true});
  }
  if (path === 'profile/export' && req.method === 'GET') {
    if (!hr) fail('Ekspor hanya untuk HR dan Kunto.', 403);
    await readAllowed(req, u, u.id);
    const rows = await db()
      .prepare('SELECT employee,email,nickname,profile FROM members ORDER BY employee')
      .all();
    return json({
      rows: rows.results.map((r: any) => {
        const {media, idDocument, signature, ...profile} = JSON.parse(r.profile);
        return {
          employee: r.employee,
          email: r.email,
          nickname: r.nickname,
          ...profile,
          portrait: !!media?.photo,
          recording: !!media?.voice,
          ktp: !!idDocument,
        };
      }),
    });
  }
  if (path === 'profile/hr-list' && req.method === 'GET') {
    if (!browse) fail('Akses tidak diizinkan.', 403);
    await readAllowed(req, u, u.id);
    return json({
      canReview: reviewer,
      canExport: hr,
      members: (
        await db()
          .prepare(
            `SELECT ${staffCategorySql},m.id,${staffNameSql} AS nickname,m.employee,json_extract(m.profile,'$.fullName') fullName,m.status,coalesce(s.verified,0) verified,coalesce(o.confirmed,0) initialConfirmed FROM members m LEFT JOIN employee_onboarding o ON o.member=m.id LEFT JOIN profile_state s ON s.member=m.id ORDER BY m.nickname`,
          )
          .all()
      ).results.filter((r: any) => r.category !== 'Arsip duplikat'),
    });
  }
  fail('Tidak ditemukan.', 404);
}
