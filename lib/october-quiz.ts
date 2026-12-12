import {staffNameSql} from './staff-category';
import data from './october-quiz.json';
import {followups} from './october-followups';
const sets: Record<string, number[]> = data.sets;
export async function octoberQuiz(
  req: Request,
  path: string,
  b: any,
  u: any,
  db: any,
  json: any,
  fail: any,
) {
  const now = Date.now(),
    owner = u.employee === 'U01002' && u.role === 'super_admin';
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS quiz_oct26(member TEXT PRIMARY KEY,started INTEGER NOT NULL,locked INTEGER,answers TEXT,score INTEGER,submitted INTEGER,extra TEXT)',
    )
    .run();
  await db.prepare('CREATE TABLE IF NOT EXISTS quiz_oct26_shared(member TEXT PRIMARY KEY)').run();
  if (path === 'quiz/meeting' && req.method === 'GET') {
    if (!['U01001', 'U01003', 'U01002'].includes(u.employee))
      fail('Khusus Rahmat Hidayat, Nandar, dan Kunto.', 403);
    const result = await db
      .prepare(
        `SELECT ${staffNameSql} AS nickname,m.employee,q.extra FROM quiz_oct26_shared s JOIN quiz_oct26 q ON q.member=s.member JOIN members m ON m.id=s.member ORDER BY m.nickname`,
      )
      .all();
    return json({
      rows: result.results.map((r: any) => ({
        name: r.nickname,
        extra: (followups[r.employee] || []).map((f, i) => ({
          label: f.label,
          value: JSON.parse(r.extra)[i],
        })),
      })),
    });
  }
  const questions = (sets[u.employee] || []).map(id => data.bank[id - 1]),
    fields = followups[u.employee] || [];
  if (path === 'quiz/summary' && req.method === 'GET') {
    if (!owner) fail('Khusus Kunto.', 403);
    const result = await db
      .prepare(
        `SELECT m.employee,${staffNameSql} AS nickname,q.started,q.locked,q.submitted,q.score,q.extra,q.answers FROM members m LEFT JOIN quiz_oct26 q ON q.member=m.id WHERE m.status=? ORDER BY q.submitted IS NULL,q.score DESC,(q.locked-q.started),m.nickname`,
      )
      .bind('active')
      .all();
    return json({
      rows: result.results
        .filter((r: any) => sets[r.employee])
        .map((r: any) => ({
          name: r.nickname,
          employee: r.employee,
          started: r.started,
          submitted: r.submitted,
          total: sets[r.employee].length,
          score: r.submitted ? r.score : null,
          ms: r.submitted ? r.locked - r.started : null,
          answers: r.submitted
            ? JSON.parse(r.answers).map((a: number, i: number) => {
                const q = data.bank[sets[r.employee][i] - 1];
                return {label: q.prompt, value: q.options[a], correct: a === q.key};
              })
            : [],
          extra: r.submitted
            ? (followups[r.employee] || []).map((f, i) => ({
                label: f.label,
                value: JSON.parse(r.extra)[i] ?? 'Belum dilengkapi',
              }))
            : [],
        })),
    });
  }
  if (now > Date.parse('2026-11-11T08:00:00+07:00'))
    fail(
      'Pengisian kuis ditutup pada 11 November 2026 pukul 08.00 WIB. Rapat 11 November 2026.',
      409,
    );
  if (!questions.length || u.status !== 'active') fail('Tidak terdaftar sebagai peserta.', 403);
  if (
    req.method !== 'POST' ||
    b.mobileApp !== true ||
    !/Android|iPhone|iPod|Mobile/i.test(req.headers.get('user-agent') || '')
  )
    fail('Buka dari ikon Ubu Maker di HP.', 403);
  if (path === 'quiz/start')
    await db
      .prepare('INSERT OR IGNORE INTO quiz_oct26(member,started) VALUES (?,?)')
      .bind(u.id, now)
      .run();
  const row = await db.prepare('SELECT * FROM quiz_oct26 WHERE member=?').bind(u.id).first();
  if (!row) fail('Mulai kuis terlebih dahulu.', 409);
  const complete = !!row.submitted && JSON.parse(row.extra || '[]').length === fields.length;
  if (path === 'quiz/start')
    return json({
      questions: questions.map(({prompt, options}) => ({prompt, options})),
      fields,
      previousExtra: complete ? [] : JSON.parse(row.extra || '[]'),
      locked: !!row.locked,
      submitted: complete,
    });
  if (path === 'quiz/lock') {
    if (
      !Array.isArray(b.answers) ||
      b.answers.length !== questions.length ||
      b.answers.some((n: any) => !Number.isInteger(n) || n < 0 || n > 3)
    )
      fail('Jawab semua ' + questions.length + ' soal.');
    const answers = JSON.stringify(b.answers);
    await db
      .prepare('UPDATE quiz_oct26 SET locked=?,answers=?,score=? WHERE member=? AND locked IS NULL')
      .bind(now, answers, questions.filter((q, i) => q.key === b.answers[i]).length, u.id)
      .run();
    const saved = await db
      .prepare('SELECT answers FROM quiz_oct26 WHERE member=?')
      .bind(u.id)
      .first();
    if (saved.answers !== answers) fail('Pilihan telah dikunci di sesi lain.', 409);
    return json({ok: true});
  }
  if (path === 'quiz/submit') {
    if (!row.locked) fail('Lengkapi semua soal terlebih dahulu.', 409);
    if (complete) return json({ok: true});
    if (!Array.isArray(b.extra) || b.extra.length !== fields.length)
      fail('Lengkapi pertanyaan rapat.');
    fields.forEach((f, i) => {
      const v = b.extra[i];
      if (typeof v !== 'string' || !v.trim() || v.length > 2500) fail('Periksa isian ' + (i + 1));
      if (v === 'Belum tersedia') return;
      if (
        ['number', 'percent', 'stars'].includes(f.type) &&
        (!Number.isFinite(Number(v)) ||
          Number(v) < 0 ||
          (f.type === 'percent' && Number(v) > 100) ||
          (f.type === 'stars' && ![1, 2, 3, 4, 5].includes(Number(v))))
      )
        fail('Periksa angka.');
      if (
        ['count', 'change'].includes(f.type) &&
        (!/^-?\d+$/.test(v) ||
          !Number.isSafeInteger(Number(v)) ||
          (f.type === 'count' && Number(v) < 0))
      )
        fail('Masukkan bilangan bulat.');
      if (f.choices && !f.choices.includes(v)) fail('Pilihan tidak valid.');
    });
    if (u.employee === 'U01031' && new Set([b.extra[0], b.extra[2], b.extra[4]]).size !== 3)
      fail('Pilih tiga villa yang berbeda.');
    await db.batch([
      db
        .prepare(
          'UPDATE quiz_oct26 SET submitted=COALESCE(submitted,?),extra=? WHERE member=? AND (submitted IS NULL OR extra=?)',
        )
        .bind(now, JSON.stringify(b.extra), u.id, row.extra),
      db.prepare('INSERT OR IGNORE INTO quiz_oct26_shared(member) VALUES (?)').bind(u.id),
    ]);
    return json({ok: true});
  }
  fail('Tidak ditemukan.', 404);
}
