import {capabilityEmployees} from './capabilities';
import {hasCapability} from './capabilities';
import {webAiAssessmentStatus} from './web-ai-assessment';
import {env} from 'cloudflare:workers';
import {hrAccess, hrFail as fail, ensureHr, noticeStatements, hrSupervisors} from './hr-access';
const json = (v: any) =>
  Response.json(v, {
    headers: {'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow'},
  });
const now = () => Math.floor(Date.now() / 1000);
const stages = [
  'screening',
  'shortlisted',
  'interview',
  'assessment',
  'hr_review',
  'management_review',
  'approved',
  'rejected',
  'archived',
];
const text = (v: any, n = 500) =>
  String(v ?? '')
    .trim()
    .slice(0, n);
export async function ensureHiring(db: any) {
  await ensureHr(db);
  await db.batch([
    db.prepare(
      "CREATE TABLE IF NOT EXISTS hiring_positions(id TEXT PRIMARY KEY,title TEXT NOT NULL,department TEXT NOT NULL,description TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open',created INTEGER NOT NULL)",
    ),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS hiring_candidates(id TEXT PRIMARY KEY,position TEXT NOT NULL,data TEXT NOT NULL,stage TEXT NOT NULL DEFAULT 'screening',version INTEGER NOT NULL DEFAULT 1,created INTEGER NOT NULL,updated INTEGER NOT NULL)",
    ),
    ...['General Manager', 'Web Developer dan Digital Improvement', 'Housekeeping Supervisor'].map(
      (title, index) =>
        db
          .prepare(
            "INSERT OR IGNORE INTO hiring_positions(id,title,department,description,created) SELECT ?,?,'','',? WHERE NOT EXISTS(SELECT 1 FROM hiring_positions WHERE lower(trim(title))=lower(?))",
          )
          .bind('ubu-default-' + index, title, 3 - index, title),
    ),
    db.prepare(
      'CREATE TABLE IF NOT EXISTS hiring_events(id TEXT PRIMARY KEY,candidate TEXT NOT NULL,actor TEXT NOT NULL,stage TEXT NOT NULL,note TEXT NOT NULL,created INTEGER NOT NULL)',
    ),
  ]);
}
export async function applyCandidate(db: any, u: any, id: string, note: string) {
  await ensureHiring(db);
  if (!(await hrAccess(db, u)).approve) fail('Khusus HR Supervisor.', 403);
  const c = await db
    .prepare("SELECT * FROM hr_changes WHERE id=? AND kind='candidate' AND status='pending'")
    .bind(id)
    .first();
  if (!c) fail('Permintaan sudah ditangani.', 409);
  const old = await db.prepare('SELECT * FROM hiring_candidates WHERE id=?').bind(c.target).first();
  if (JSON.stringify(old || {}) !== c.before_data)
    fail('Data kandidat berubah; tolak dan ajukan ulang.', 409);
  const b = JSON.parse(c.payload),
    candidate = {...(old ? JSON.parse(old.data) : {}), ...b.data},
    position = b.position || old?.position,
    stage = b.stage || old?.stage || 'screening';
  if (!(await db.prepare('SELECT id FROM hiring_positions WHERE id=?').bind(position).first()))
    fail('Lowongan tidak ditemukan.', 404);
  const marker = crypto.randomUUID(),
    guard = "EXISTS(SELECT 1 FROM hr_changes WHERE id=? AND status='approved' AND marker=?)",
    time = now();
  const currentGuard = old
    ? ' AND EXISTS(SELECT 1 FROM hiring_candidates WHERE id=? AND version=?)'
    : ' AND NOT EXISTS(SELECT 1 FROM hiring_candidates WHERE id=?)';
  const statements = [
    db
      .prepare(
        "UPDATE hr_changes SET status='approved',reviewer=?,review_note=?,updated=?,marker=? WHERE id=? AND status='pending'" +
          currentGuard,
      )
      .bind(u.id, note, time, marker, c.id, c.target, ...(old ? [old.version] : [])),
  ];
  if (old)
    statements.push(
      db
        .prepare(
          'UPDATE hiring_candidates SET position=?,data=?,stage=?,version=version+1,updated=? WHERE id=? AND version=? AND ' +
            guard,
        )
        .bind(
          position,
          JSON.stringify(candidate),
          stage,
          time,
          c.target,
          old.version,
          c.id,
          marker,
        ),
    );
  else
    statements.push(
      db
        .prepare(
          'INSERT INTO hiring_candidates(id,position,data,stage,version,created,updated) SELECT ?,?,?,?,1,?,? WHERE ' +
            guard,
        )
        .bind(c.target, position, JSON.stringify(candidate), stage, time, time, c.id, marker),
    );
  statements.push(
    db
      .prepare('INSERT INTO hiring_events SELECT ?,?,?,?,?,? WHERE ' + guard)
      .bind(crypto.randomUUID(), c.target, u.id, stage, note, time, c.id, marker),
  );
  const results = await db.batch(statements);
  if (!results[0].meta.changes) fail('Permintaan sudah ditangani.', 409);
  await db.batch(
    await noticeStatements(
      db,
      await capabilityEmployees(db, 'hr_notify'),
      'hiring-update',
      stage === 'shortlisted'
        ? 'Kandidat masuk shortlist'
        : stage === 'management_review'
          ? 'Persetujuan manajemen diperlukan'
          : 'Data rekrutmen diperbarui',
      candidate.name + ' · ' + stage + '. Buka Ubu Maker to Be untuk rincian.',
      c.target,
    ),
  );
  return {
    ok: true,
    pending: false,
    id: c.target,
    message: 'Data kandidat tersimpan. Kunto dan Nandar menerima notifikasi.',
  };
}
export async function hiring(req: Request, path: string, b: any, files: FormData | null, u: any) {
  const e = env as any,
    db = e.DB;
  await ensureHiring(db);
  const a = await hrAccess(db, u),
    management = hasCapability(u, 'recruitment_edit'),
    canEdit = a.team || management,
    url = new URL(req.url);
  if (!a.view) fail('Khusus HR dan manajemen.', 403);
  if (path === 'hiring/state' && req.method === 'GET')
    return json({
      access: {...a, canEdit, management},
      positions: (await db.prepare('SELECT * FROM hiring_positions ORDER BY created DESC').all())
        .results,
      candidates: (
        await db
          .prepare(
            "SELECT id,position,stage,version,created,updated,json_extract(data,'$.name') name,json_extract(data,'$.email') email FROM hiring_candidates ORDER BY updated DESC",
          )
          .all()
      ).results,
      pending: (
        await db
          .prepare(
            "SELECT c.id,c.target,c.status,c.note,c.created,json_extract(c.payload,'$.data.name') name,m.nickname actor_name FROM hr_changes c LEFT JOIN members m ON m.id=c.actor WHERE c.kind='candidate' AND c.status='pending' ORDER BY c.created DESC",
          )
          .all()
      ).results,
    });
  if (path === 'hiring/position' && req.method === 'POST') {
    if (!a.team) fail('Lowongan dikelola HR.', 403);
    const title = text(b.title, 150);
    if (!title) fail('Nama posisi wajib diisi.');
    const id = crypto.randomUUID();
    await db
      .prepare(
        'INSERT INTO hiring_positions(id,title,department,description,created) VALUES(?,?,?,?,?)',
      )
      .bind(id, title, text(b.department, 100), text(b.description, 3000), now())
      .run();
    return json({ok: true, id});
  }
  if (path === 'hiring/position-status' && req.method === 'POST') {
    if (!a.approve) fail('Khusus HR Supervisor.', 403);
    if (!['open', 'closed', 'archived'].includes(b.status)) fail('Status tidak valid.');
    await db
      .prepare('UPDATE hiring_positions SET status=? WHERE id=?')
      .bind(b.status, text(b.id, 80))
      .run();
    return json({ok: true});
  }
  if (path === 'hiring/detail' && req.method === 'GET') {
    const c = await db
      .prepare('SELECT * FROM hiring_candidates WHERE id=?')
      .bind(url.searchParams.get('id') || '')
      .first();
    if (!c) fail('Kandidat tidak ditemukan.', 404);
    const d = JSON.parse(c.data);
    delete d.cvKey;
    delete d.discKey;
    return json({
      candidate: {...c, data: d},
      webAiAssessment: await webAiAssessmentStatus(db, e.BUCKET, c.id),
      events: (
        await db
          .prepare(
            'SELECT e.*,m.nickname actor_name FROM hiring_events e LEFT JOIN members m ON m.id=e.actor WHERE e.candidate=? ORDER BY e.created DESC',
          )
          .bind(c.id)
          .all()
      ).results,
    });
  }
  if (['hiring/cv', 'hiring/disc'].includes(path) && req.method === 'GET') {
    const id = url.searchParams.get('id') || '',
      c = await db.prepare('SELECT data FROM hiring_candidates WHERE id=?').bind(id).first();
    const pending = !c
      ? await db
          .prepare("SELECT payload FROM hr_changes WHERE id=? AND kind='candidate'")
          .bind(id)
          .first()
      : null;
    const field = path === 'hiring/disc' ? 'discKey' : 'cvKey';
    const key = c
      ? JSON.parse(c.data)[field]
      : pending
        ? JSON.parse(pending.payload).data?.[field]
        : null;
    if (!key) fail('CV belum tersedia.', 404);
    const f = await e.BUCKET.get(key);
    if (!f) fail('CV tidak ditemukan.', 404);
    return new Response(f.body, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition':
          'attachment; filename="' + (field === 'discKey' ? 'DISC' : 'CV') + '-kandidat.pdf"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "sandbox; default-src 'none'",
      },
    });
  }
  if (path === 'hiring/save' && req.method === 'POST') {
    if (!canEdit) fail('Khusus HR dan manajemen.', 403);
    const id = b.id ? text(b.id, 80) : crypto.randomUUID(),
      old = b.id
        ? await db.prepare('SELECT * FROM hiring_candidates WHERE id=?').bind(id).first()
        : null;
    if (b.id && !old) fail('Kandidat tidak ditemukan.', 404);
    if (old && b.version !== old.version) fail('Data berubah. Muat ulang.', 409);
    if (
      await db
        .prepare(
          "SELECT id FROM hr_changes WHERE kind='candidate' AND target=? AND status='pending'",
        )
        .bind(id)
        .first()
    )
      fail('Masih ada usulan perubahan yang menunggu HR Supervisor.', 409);
    const data: any = {};
    for (const [k, n] of Object.entries({
      name: 150,
      email: 180,
      phone: 30,
      education: 2000,
      experience: 4000,
      skills: 2000,
      english: 1500,
      languages: 1500,
      strengths: 2400,
      clarifications: 2400,
      discStrengths: 2400,
      discDevelopment: 2400,
      discQuestions: 2400,
      notes: 3000,
      cvText: 14000,
    }))
      if (b.data?.[k] !== undefined) data[k] = text(b.data[k], n);
    if (!data.name && !old) fail('Nama kandidat wajib diisi.');
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) fail('Email tidak valid.');
    if (data.phone) {
      data.phone = data.phone.replace(/[\s()+-]/g, '').replace(/^0/, '62');
      if (!/^[1-9]\d{7,14}$/.test(data.phone)) fail('Nomor HP tidak valid.');
    }
    const position = text(b.position || old?.position, 80);
    const pos = await db
      .prepare('SELECT * FROM hiring_positions WHERE id=?')
      .bind(position)
      .first();
    if (!pos) fail('Pilih lowongan.');
    if (!old && pos.status !== 'open') fail('Lowongan sudah ditutup.', 409);
    const stage = text(b.stage || old?.stage || 'screening', 30);
    if (!stages.includes(stage)) fail('Tahap tidak valid.');
    if (['management_review'].includes(stage) && !a.approve)
      fail('Pengajuan ke manajemen hanya oleh HR Supervisor setelah review HR.', 403);
    if (['approved'].includes(stage))
      fail('Keputusan diterima hanya melalui persetujuan manajemen.', 403);
    if (old?.stage === 'approved' && stage !== 'archived')
      fail('Kandidat telah diputuskan. Arsipkan untuk menutup data.', 409);
    const note = text(b.note, 1500);
    if (!note) fail('Isi catatan perubahan / hasil seleksi.');
    const change = crypto.randomUUID(),
      uploads: {key: string; file: File}[] = [];
    for (const kind of ['cv', 'disc']) {
      const file = files?.get(kind);
      if (!file) continue;
      if (!(file instanceof File) || file.size > 4000000 || file.size < 16)
        fail('PDF maksimal 4 MB.', 413);
      const pdf = file as File;
      if (new TextDecoder().decode(await pdf.slice(0, 5).arrayBuffer()) !== '%PDF-')
        fail('Gunakan dokumen PDF.');
      const key = 'recruitment/' + kind + '/' + id + '/' + crypto.randomUUID() + '.pdf';
      data[kind + 'Key'] = key;
      data[kind + 'Name'] = text(pdf.name, 180);
      uploads.push({key, file: pdf});
    }
    try {
      for (const upload of uploads)
        await e.BUCKET.put(upload.key, await upload.file.arrayBuffer(), {
          httpMetadata: {contentType: 'application/pdf'},
        });
      await db
        .prepare(
          'INSERT INTO hr_changes(id,kind,target,payload,before_data,version,actor,note,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?)',
        )
        .bind(
          change,
          'candidate',
          id,
          JSON.stringify({position, data, stage}),
          JSON.stringify(old || {}),
          old?.version || 0,
          u.id,
          note,
          now(),
          now(),
        )
        .run();
    } catch (err) {
      if (uploads.length) await e.BUCKET.delete(uploads.map(x => x.key));
      throw err;
    }
    if (a.approve) return json(await applyCandidate(db, u, change, note));
    await db.batch(
      await noticeStatements(
        db,
        await hrSupervisors(db),
        'hiring-review',
        'Usulan data kandidat',
        'Perubahan data / tahap seleksi menunggu persetujuan HR Supervisor.',
        change,
      ),
    );
    return json({
      ok: true,
      pending: true,
      id: change,
      message: 'Data kandidat diajukan untuk persetujuan Vestika / HR Supervisor.',
    });
  }
  if (path === 'hiring/decision' && req.method === 'POST') {
    if (!management && !a.owner) fail('Keputusan akhir oleh Nandar / Kunto.', 403);
    if (!['approved', 'rejected'].includes(b.stage)) fail('Pilih keputusan manajemen.');
    const note = text(b.note, 1500);
    if (!note) fail('Isi alasan keputusan.');
    const r = await db
      .prepare(
        "UPDATE hiring_candidates SET stage=?,version=version+1,updated=? WHERE id=? AND stage='management_review' AND version=? RETURNING id",
      )
      .bind(b.stage, now(), text(b.id, 80), b.version)
      .first();
    if (!r) fail('Kandidat belum diajukan HR atau sudah diputuskan.', 409);
    await db
      .prepare('INSERT INTO hiring_events VALUES(?,?,?,?,?,?)')
      .bind(crypto.randomUUID(), r.id, u.id, b.stage, note, now())
      .run();
    await db.batch(
      await noticeStatements(
        db,
        [...(await capabilityEmployees(db, 'hr_notify')), ...(await hrSupervisors(db))],
        'hiring-decision',
        'Keputusan seleksi karyawan',
        'Manajemen telah mencatat keputusan. Buka Ubu Maker to Be untuk melihat hasilnya.',
        r.id,
      ),
    );
    return json({ok: true, message: 'Keputusan manajemen tersimpan dan HR menerima notifikasi.'});
  }
  fail('Menu tidak ditemukan.', 404);
}
