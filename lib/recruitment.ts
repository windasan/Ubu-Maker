import {studioReminders} from './creative-studio';
import {deliverBite} from './bite-push';
export const recruitmentView = (u: any) =>
  ['U01002', 'U01003', 'U01009', 'U01019'].includes(u.employee);
export const dueAt = Date.parse('2026-10-30T21:00:00+07:00');
export function latePenalty(at: number) {
  return Math.min(20, Math.max(0, Math.ceil((at - dueAt) / 86400000)) * 5);
}
export const candidates = [
  ['UV-01', 'Aldy Ahsandin'],
  ['UV-02', 'Ansori Riza Yogi'],
  ['UV-03', 'Rifandi Annas'],
  ['UV-04', 'Febri Arga Pratama'],
  ['UV-05', 'Widasadya'],
];
const maxima = [25, 20, 20, 15, 20];
const requiredAnswers = [
  'c0_triage',
  'c0_diagnosis',
  'c0_safety',
  'c1_qa',
  'c2_plan',
  'c2_measure',
  'c3_response',
  'c4_ticket',
  'c4_uat',
  'c4_handover',
];
const fail = (message: string, status = 400): never => {
  throw Object.assign(new Error(message), {status});
};
const json = (v: any, status = 200) =>
  new Response(JSON.stringify(v), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
const hex = (a: ArrayBuffer) =>
  Array.from(new Uint8Array(a), x => x.toString(16).padStart(2, '0')).join('');
async function sign(s: string, key: string) {
  const k = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(key),
    {name: 'HMAC', hash: 'SHA-256'},
    false,
    ['sign'],
  );
  return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(s)));
}
function equal(a: string, b: string) {
  let n = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    n |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return n === 0;
}
async function ensure(db: any) {
  await db.batch([
    db.prepare(
      "CREATE TABLE IF NOT EXISTS recruitment_submissions (code TEXT PRIMARY KEY, receipt TEXT NOT NULL UNIQUE, name TEXT NOT NULL, data TEXT NOT NULL, submitted_at INTEGER NOT NULL, penalty INTEGER NOT NULL, email_status TEXT NOT NULL DEFAULT 'pending', email_sent_at INTEGER)",
    ),
    db.prepare(
      'CREATE TABLE IF NOT EXISTS recruitment_reviews (code TEXT NOT NULL, reviewer TEXT NOT NULL, scores TEXT NOT NULL, note TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(code,reviewer))',
    ),
  ]);
}
async function recipients(db: any) {
  const rows = (
    await db
      .prepare(
        "SELECT employee,nickname,email FROM members WHERE employee IN ('U01002','U01003','U01009','U01019') AND status='active' ORDER BY employee",
      )
      .all()
  ).results;
  return rows.length === 4 &&
    new Set(rows.map((r: any) => r.email.toLowerCase())).size === 4 &&
    rows.every((r: any) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(r.email))
    ? rows
    : null;
}
async function emailJob(db: any, code: string) {
  const row = await db
    .prepare('SELECT * FROM recruitment_submissions WHERE code=?')
    .bind(code)
    .first();
  if (!row || row.email_status === 'sent') return null;
  const list = await recipients(db);
  if (!list) return null;
  return {
    action: 'recruitment-result',
    submissionId: row.receipt,
    code: row.code,
    name: row.name,
    submittedAt: new Date(row.submitted_at).toISOString(),
    penalty: row.penalty,
    dueAt: new Date(dueAt).toISOString(),
    recipients: list.map((r: any) => r.email),
    result: JSON.parse(row.data),
    dashboardUrl: 'https://ubu.team/ubu-maker#recruitment',
  };
}
async function notify(db: any, env: any, code: string) {
  if (env.RECRUITMENT_EMAIL_ENABLED !== 'true') return;
  const job = await emailJob(db, code);
  if (!job) return;
  if (
    !/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(
      env.UBU_APPS_SCRIPT_URL || '',
    ) ||
    String(env.UBU_AUTOMATION_SECRET || '').length < 32
  )
    return;
  try {
    const payload = JSON.stringify({...job, timestamp: Date.now(), nonce: crypto.randomUUID()});
    const r = await fetch(env.UBU_APPS_SCRIPT_URL, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({payload, signature: await sign(payload, env.UBU_AUTOMATION_SECRET)}),
      signal: AbortSignal.timeout(20000),
    });
    const v: any = await r.json();
    if (r.ok && v.ok === true && v.sender === 'ubu.maker@gmail.com')
      await db
        .prepare(
          "UPDATE recruitment_submissions SET email_status='sent',email_sent_at=? WHERE code=?",
        )
        .bind(Date.now(), code)
        .run();
  } catch {
    /* Saved result remains durable; Apps Script or reviewers may retry. */
  }
}
function receipt(row: any) {
  return {
    receipt: row.receipt,
    code: row.code,
    submittedAt: new Date(row.submitted_at).toISOString(),
    penalty: row.penalty,
    emailStatus: row.email_status,
    late: row.submitted_at > dueAt,
  };
}
export async function recruitmentBridge(req: Request, path: string, env: any) {
  const key =
    path === 'recruitment/receive' ? env.RECRUITMENT_BRIDGE_SECRET : env.UBU_AUTOMATION_SECRET;
  if (!key || String(key).length < 32) fail('Integrasi belum dikonfigurasi.', 503);
  if (req.method !== 'POST') fail('Metode tidak diizinkan.', 405);
  if (Number(req.headers.get('Content-Length') || 0) > 150000) fail('Data terlalu besar.', 413);
  const text = await req.text();
  if (new TextEncoder().encode(text).length > 150000) fail('Data terlalu besar.', 413);
  if (!equal(await sign(text, key), req.headers.get('X-Ubu-Signature') || ''))
    fail('Akses ditolak.', 403);
  let b: any;
  try {
    b = JSON.parse(text);
  } catch {
    fail('Data tidak valid.');
  }
  if (!Number.isFinite(b.timestamp) || Math.abs(Date.now() - b.timestamp) > 300000)
    fail('Permintaan kedaluwarsa.', 403);
  const db = env.DB;
  await ensure(db);
  if (path === 'recruitment/outbox') {
    if (b.action === 'ack') {
      if (typeof b.receipt !== 'string') fail('Receipt tidak valid.');
      await db
        .prepare(
          "UPDATE recruitment_submissions SET email_status='sent',email_sent_at=? WHERE receipt=?",
        )
        .bind(Date.now(), b.receipt)
        .run();
      return json({ok: true});
    }
    if (b.action !== 'list') fail('Aksi tidak valid.');
    const rows = (
      await db
        .prepare(
          "SELECT code FROM recruitment_submissions WHERE email_status='pending' ORDER BY submitted_at LIMIT 5",
        )
        .all()
    ).results;
    await deliverBite(db).catch(() => {});
    await studioReminders(db).catch(() => console.warn('Studio reminder dispatch unavailable'));
    const jobs = [];
    for (const r of rows) {
      const j = await emailJob(db, r.code);
      if (j) jobs.push(j);
    }
    return json({jobs});
  }
  if (b.action === 'health')
    return json({
      ok: true,
      recipientsReady: !!(await recipients(db)),
      appsScriptConfigured: !!env.UBU_APPS_SCRIPT_URL,
      dueAt: new Date(dueAt).toISOString(),
    });
  fail('Seleksi Web Administrator sudah ditutup dan diarsipkan.', 409);
  const c = candidates.find(c => c[0] === b.code);
  if (!c || !b.result || typeof b.result !== 'object' || Array.isArray(b.result))
    fail('Kandidat/data tidak valid.');
  if (!/^[a-f0-9-]{36}$/.test(b.submissionId || '')) fail('ID submit tidak valid.');
  const clean: any = {assessmentVersion: '1.1', code: c[0], name: c[1]};
  for (const [k, v] of Object.entries(b.result)) {
    if (
      (/^c[0-4]_[a-z]+$/.test(k) ||
        /^survey_[a-z]+$/.test(k) ||
        ['references', 'startedAt'].includes(k)) &&
      typeof v === 'string'
    ) {
      if (v.length > 6000) fail('Jawaban maksimal 6000 karakter per kolom.');
      clean[k] = v;
    }
  }
  if (requiredAnswers.some(k => !clean[k]?.trim()))
    fail('Lengkapi semua jawaban kasus sebelum submit.');
  const snapshot = b.result.previewSnapshot;
  if (
    !snapshot ||
    ['rooms', 'guests', 'price', 'period', 'link'].some(
      k => typeof snapshot[k] !== 'string' || snapshot[k].length > 300,
    )
  )
    fail('Simpan preview CMS sebelum submit.');
  clean.previewSnapshot = Object.fromEntries(
    ['rooms', 'guests', 'price', 'period', 'link'].map(k => [k, snapshot[k]]),
  );
  const at = Date.now();
  await db
    .prepare(
      'INSERT OR IGNORE INTO recruitment_submissions(code,receipt,name,data,submitted_at,penalty) VALUES (?,?,?,?,?,?)',
    )
    .bind(c[0], b.submissionId, c[1], JSON.stringify(clean), at, latePenalty(at))
    .run();
  await notify(db, env, c[0]);
  const row = await db
    .prepare('SELECT * FROM recruitment_submissions WHERE code=?')
    .bind(c[0])
    .first();
  return json({ok: true, ...receipt(row)});
}
export async function recruitment(req: Request, path: string, b: any, u: any, env: any) {
  if (!recruitmentView(u)) fail('Ringkasan khusus Vestika, Deany, Kunto, dan Nandar.', 403);
  const db = env.DB;
  await ensure(db);
  if (path === 'recruitment/summary' && req.method === 'GET') {
    const submitted = (
      await db
        .prepare(
          'SELECT code,receipt,name,data,submitted_at,penalty,email_status FROM recruitment_submissions',
        )
        .all()
    ).results;
    const reviews = (
      await db
        .prepare(
          'SELECT r.*,m.nickname reviewer_name FROM recruitment_reviews r JOIN members m ON m.id=r.reviewer',
        )
        .all()
    ).results;
    const rows = candidates.map(([code, name]) => {
      const s = submitted.find((r: any) => r.code === code),
        rs = reviews.filter((r: any) => r.code === code),
        mean = rs.length
          ? maxima.map(
              (_, i) =>
                rs.reduce((n: number, r: any) => n + JSON.parse(r.scores)[i], 0) / rs.length,
            )
          : null;
      const raw = mean ? mean.reduce((a: number, b: number) => a + b, 0) : null;
      const data = s ? JSON.parse(s.data) : {};
      return {
        code,
        name,
        submittedAt: s ? new Date(s.submitted_at).toISOString() : null,
        penalty: s?.penalty ?? null,
        emailStatus: s?.email_status ?? null,
        reviewerCount: rs.length,
        scores: mean,
        rawScore: raw,
        finalScore: raw === null ? null : Math.max(0, raw - (s?.penalty || 0)),
        survey: Object.fromEntries(
          ['salary', 'employment', 'days', 'hours', 'startdate', 'commitment'].map(k => [
            k,
            String(data['survey_' + k] || '').slice(0, 600),
          ]),
        ),
      };
    });
    const scored = rows.filter((r: any) => r.finalScore !== null);
    return json({
      rows,
      dueAt: new Date(dueAt).toISOString(),
      submitted: submitted.length,
      total: 5,
      reviewed: scored.length,
      meanFinal: scored.length
        ? scored.reduce((n: number, r: any) => n + r.finalScore, 0) / scored.length
        : null,
      recipients: await recipients(db),
      appsScriptConfigured: !!env.UBU_APPS_SCRIPT_URL,
    });
  }
  const code = String(b.code || new URL(req.url).searchParams.get('code') || '');
  if (!candidates.some(c => c[0] === code)) fail('Kode kandidat tidak valid.');
  const row = await db
    .prepare('SELECT * FROM recruitment_submissions WHERE code=?')
    .bind(code)
    .first();
  if (!row) fail('Kandidat belum submit.', 404);
  if (path === 'recruitment/detail' && req.method === 'GET')
    return json({
      result: JSON.parse(row.data),
      ...receipt(row),
      reviews: (
        await db
          .prepare(
            'SELECT r.*,m.nickname reviewerName FROM recruitment_reviews r JOIN members m ON m.id=r.reviewer WHERE r.code=?',
          )
          .bind(code)
          .all()
      ).results.map((r: any) => ({...r, scores: JSON.parse(r.scores)})),
      myReview:
        (await db
          .prepare('SELECT * FROM recruitment_reviews WHERE code=? AND reviewer=?')
          .bind(code, u.id)
          .first()) || null,
    });
  if (path === 'recruitment/score' && req.method === 'POST') {
    fail('Seleksi ini sudah diarsipkan; penilaian dikunci.', 409);
    if (
      !Array.isArray(b.scores) ||
      b.scores.length !== 5 ||
      b.scores.some((n: any, i: number) => !Number.isFinite(n) || n < 0 || n > maxima[i])
    )
      fail('Periksa skor setiap kasus.');
    if (typeof b.note !== 'string' || !b.note.trim() || b.note.length > 6000)
      fail('Isi bukti dan catatan reviewer (maksimal 6000 karakter).');
    await db.batch([
      db
        .prepare(
          'INSERT INTO recruitment_reviews(code,reviewer,scores,note,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(code,reviewer) DO UPDATE SET scores=excluded.scores,note=excluded.note,updated_at=excluded.updated_at',
        )
        .bind(code, u.id, JSON.stringify(b.scores), b.note.trim(), Date.now()),
      db
        .prepare('INSERT INTO audit VALUES (?,?,?,?,?)')
        .bind(crypto.randomUUID(), u.id, 'recruitment.scored', code, Math.floor(Date.now() / 1000)),
    ]);
    return json({ok: true});
  }
  if (path === 'recruitment/retry-email' && req.method === 'POST') {
    await notify(db, env, code);
    const r = await db
      .prepare('SELECT * FROM recruitment_submissions WHERE code=?')
      .bind(code)
      .first();
    return json({ok: true, ...receipt(r)});
  }
  fail('Tidak ditemukan.', 404);
}
