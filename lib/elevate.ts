import {defaultOwnerEmployee} from './data/identity-content';
import {staffNameSql} from './staff-category';
import variants from './bite-variants.json';
import pilotData from './bite-pilot.json';
import initial from './elevate-readings.json';
import programs from './bite-plans.json';
export type Lesson = {
  id: string;
  title: string;
  author: string;
  category: string;
  source: string;
  focus: string;
  minutes: number;
  application: string;
  questions: {prompt: string; options: string[]; correct: number; explanation: string}[];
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
const fail = (message: string, status = 400): never => {
  throw Object.assign(new Error(message), {status});
};
export function calendar(ms = Date.now(), offset = 7) {
  const d = new Date(ms + offset * 3600000),
    date = d.toISOString().slice(0, 10),
    day = (d.getUTCDay() + 6) % 7,
    week = new Date(Date.parse(date + 'T00:00:00Z') - day * 86400000).toISOString().slice(0, 10);
  return {date, week, day, minute: d.getUTCHours() * 60 + d.getUTCMinutes()};
}
export function shuffled<T>(items: T[], seed: string): T[] {
  let h = 2166136261;
  for (const c of seed) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    const j = (h >>> 0) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
export function grade(questions: Lesson['questions'], answers: any) {
  if (!Array.isArray(answers) || answers.length !== questions.length)
    fail('Periksa jumlah jawaban; gunakan kosong jika dilewati.');
  return answers.map((a: any, i: number) => {
    if (a === null) return 0;
    if (!Number.isInteger(a) || a < 0 || a >= questions[i].options.length)
      fail('Pilihan jawaban tidak valid.');
    return a === questions[i].correct ? 2 : 1;
  });
}
const pilotWeeks: Record<string, Lesson> = pilotData;
// A Friday entry stores its immutable v1 slot in lesson_id. Unsuffixed historical entries retain the original quiz.
export function assignedQuiz(lesson: Lesson, assignment: string, member: string): Lesson {
  const match = /^(.+)@v1:(\d+)$/.exec(assignment);
  if (!match || match[1] !== lesson.id) return lesson;
  const bank = [
    ...lesson.questions,
    ...(variants as Record<string, Lesson['questions']>)[lesson.id],
  ];
  const groups = [0, 1, 2].map(i => [i, i + 3, i + 6]);
  const packs = groups[0].flatMap(a => groups[1].flatMap(b => groups[2].map(c => [a, b, c])));
  const seed = lesson.id + ':v1',
    slot = Number(match[2]),
    ids = shuffled(packs, seed)[slot % packs.length];
  const questions = shuffled(ids, member + seed).map(id => {
    const q = bank[id],
      options = shuffled(q.options, member + seed + id);
    return {...q, options, correct: options.indexOf(q.options[q.correct])};
  });
  return {...lesson, questions};
}
const validDate = (x: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(x) &&
  Number.isFinite(Date.parse(x + 'T00:00:00Z')) &&
  new Date(x + 'T00:00:00Z').toISOString().slice(0, 10) === x;
async function plan(db: any, week: string) {
  const row = await db.prepare('SELECT * FROM elevate_weeks WHERE week=?').bind(week).first();
  if (row)
    return {
      week: row.week,
      title: row.title,
      startDate: row.start_date,
      lessons: JSON.parse(row.data) as Lesson[],
      updated: row.updated,
    };
  const preset =
    week === initial.week ? initial : (programs as Record<string, typeof initial>)[week];
  return preset ? {...preset, updated: 0} : null;
}
function assignments(lessons: Lesson[], member: string, week: string) {
  if (week === initial.week) {
    const readings = shuffled(lessons.slice(0, 3), member + ':' + week);
    return [undefined, undefined, ...readings];
  }
  return shuffled(lessons, member + ':' + week);
}
function publicLesson(l: Lesson, questions = false) {
  const {questions: qs, ...rest} = l;
  return {
    ...rest,
    ...(questions ? {questions: qs.map(({prompt, options}) => ({prompt, options}))} : {}),
  };
}
// Original office accounts use U01xxx and have an enabled reporting profile.
export const participantSource = `FROM members m
 LEFT JOIN hr_roster h ON h.member=m.id OR (h.member IS NULL AND h.employee=m.employee)
 LEFT JOIN report_people p ON p.member=m.id
 WHERE m.status='active' AND COALESCE(p.enabled,1)=1
 AND ((h.active=1 AND h.category IN ('Kantor','Internship'))
 OR (h.id IS NULL AND p.enabled=1 AND m.employee GLOB 'U01[0-9][0-9][0-9]'))`;
export async function biteParticipant(db: any, id: string) {
  return !!(await db
    .prepare('SELECT 1 ' + participantSource + ' AND m.id=?')
    .bind(id)
    .first());
}
async function roster(db: any) {
  return (
    await db
      .prepare(
        `SELECT m.id,${staffNameSql} AS nickname,m.employee,m.created,COALESCE(p.division,'') division ` +
          participantSource +
          ' ORDER BY m.nickname',
      )
      .all()
  ).results;
}
function result(entry: any, l: Lesson, showAnswers = false) {
  return {
    read: !!entry?.read_at,
    submitted: !!entry?.submitted,
    score: entry?.submitted ? entry.score : null,
    insight: entry?.insight || '',
    action: entry?.action || '',
    ...(entry?.submitted
      ? {
          answers: JSON.parse(entry.answers),
          feedback: l.questions.map((q, i) => ({
            correct: showAnswers ? q.correct : undefined,
            explanation: showAnswers ? q.explanation : undefined,
            points:
              JSON.parse(entry.answers)[i] === null
                ? 0
                : JSON.parse(entry.answers)[i] === q.correct
                  ? 2
                  : 1,
          })),
        }
      : {}),
  };
}
export async function elevate(
  req: Request,
  path: string,
  b: any,
  u: any,
  db: any,
  manager: boolean,
  ms = Date.now(),
) {
  if (!(await biteParticipant(db, u.id)))
    fail('My Bite tersedia untuk staf kantor dan intern aktif.', 403);
  const quizOffset = u.employee === defaultOwnerEmployee ? 3 : 7;
  const zone = quizOffset === 3 ? '+03:00' : '+07:00';
  const opening = 360,
    closing = 1080,
    deadline = quizOffset === 3 ? '18.00' : '18.00 WIB';
  const quiz = calendar(ms, quizOffset);
  const c = calendar(ms),
    sec = Math.floor(ms / 1000),
    url = new URL(req.url),
    method = req.method;
  const pilot = pilotWeeks[c.week],
    friday = new Date(Date.parse(c.week) + 4 * 86400000).toISOString().slice(0, 10);
  const reading = !!pilot && (c.day < 6 || c.minute < 1380);
  const isDaily = !!pilot && quiz.day === 4,
    reviewOpen = false,
    weekForReview = c.week;
  if (path.startsWith('elevate/review')) {
    const week = url.searchParams.get('week') || weekForReview;
    if (week !== weekForReview || !reviewOpen)
      fail('Evaluasi dibuka Jumat 15.00 WIB sampai Senin ' + deadline + '.', 403);
    const p = await plan(db, week);
    if (!p) fail('Belum ada evaluasi untuk pekan ini.', 404);
    const lessons = assignments(p!.lessons, u.id, week).filter((v): v is Lesson => !!v);
    const pool = lessons.flatMap(l => l.questions),
      questions = shuffled(pool, u.id + ':review:' + week).slice(0, 8);
    const date = week + '-review',
      id = u.id + ':' + date;
    if (method === 'POST' && b.week !== week) fail('Pekan telah berubah.', 409);
    if (path === 'elevate/review/start' && method === 'POST') {
      await db
        .prepare(
          'INSERT OR IGNORE INTO elevate_entries(id,member,date,week,lesson_id,read_at) VALUES(?,?,?,?,?,?)',
        )
        .bind(id, u.id, date, week, 'weekly', sec)
        .run();
    }
    const entry = await db.prepare('SELECT * FROM elevate_entries WHERE id=?').bind(id).first();
    if (path === 'elevate/review/submit' && method === 'POST') {
      if (!entry || entry.submitted)
        fail('Mulai evaluasi terlebih dahulu atau periksa hasil sebelumnya.', 409);
      const points = grade(questions, b.answers),
        score = points.reduce((a: number, v: number) => a + v, 0);
      if (
        !lessons.some(l => l.id === b.favorite) ||
        ![b.personal, b.villa].every(t => typeof t === 'string' && t.trim() && t.length <= 1500)
      )
        fail('Pilih bacaan favorit dan isi kedua insight (maksimal 1.500 karakter).');
      const r = await db
        .prepare(
          'UPDATE elevate_entries SET submitted=?,score=?,answers=?,lesson_id=?,insight=?,action=? WHERE id=? AND submitted IS NULL',
        )
        .bind(
          sec,
          score,
          JSON.stringify(b.answers),
          b.favorite,
          b.personal.trim(),
          b.villa.trim(),
          id,
        )
        .run();
      if (!r.meta.changes) fail('Evaluasi sudah dikirim.', 409);
      return json({score});
    }
    if (
      (path === 'elevate/review' && method === 'GET') ||
      (path === 'elevate/review/start' && method === 'POST')
    )
      return json({
        week,
        started: !!entry,
        submitted: !!entry?.submitted,
        score: entry?.score,
        books: lessons.map(l => ({id: l.id, title: l.title})),
        questions:
          entry && !entry.submitted
            ? questions.map(({prompt, options}) => ({prompt, options}))
            : [],
      });
    fail('Menu tidak ditemukan.', 404);
  }
  if (path === 'elevate/state' && method === 'GET') {
    const entry = await db
      .prepare('SELECT * FROM elevate_entries WHERE member=? AND date=?')
      .bind(u.id, friday)
      .first();
    const status = !reading
      ? 'unavailable'
      : quiz.day < 4
        ? 'upcoming'
        : quiz.day > 4
          ? 'closed'
          : quiz.minute < opening
            ? 'upcoming'
            : quiz.minute >= closing
              ? 'closed'
              : 'open';
    const lesson = reading ? (entry ? assignedQuiz(pilot, entry.lesson_id, u.id) : pilot) : null;
    const history = (
      await db
        .prepare(
          'SELECT date,score,submitted,insight,action FROM elevate_entries WHERE member=? AND week=? AND length(date)=10 ORDER BY date',
        )
        .bind(u.id, c.week)
        .all()
    ).results;
    return json({
      deadline,
      reviewOpen: reviewOpen && !!(await plan(db, weekForReview)),
      reviewWeek: weekForReview,
      date: c.date,
      week: c.week,
      serverNow: ms,
      opensAt: friday + 'T06:00:00' + zone,
      closesAt: friday + 'T18:00:00' + zone,
      status,
      manager,
      title: 'Level Up · Pengembangan diri',
      lesson: lesson
        ? publicLesson(lesson, !!entry?.read_at && (status === 'open' || status === 'closed'))
        : null,
      entry: lesson ? result(entry, lesson, status === 'closed') : null,
      history,
      scoreRules: {correct: 2, wrong: 1, blank: 0, max: 6},
    });
  }
  if (path === 'elevate/read' && method === 'POST') {
    if (!isDaily || quiz.minute < opening || quiz.minute >= closing)
      fail('Konfirmasi baca dibuka pukul 06.00 sampai ' + deadline + '.', 403);
    const lesson = pilot;
    if (b.lessonId !== lesson.id || b.date !== c.date || b.confirm !== true)
      fail('Periksa bacaan dan tanggal hari ini.');
    await db
      .prepare(
        "INSERT OR IGNORE INTO elevate_entries(id,member,date,week,lesson_id,read_at) SELECT ?,?,?,?,? || '@v1:' || COUNT(*),? FROM elevate_entries WHERE date=? AND lesson_id LIKE '%@v1:%'",
      )
      .bind(u.id + ':' + c.date, u.id, c.date, c.week, lesson.id, sec, c.date)
      .run();
    return json({ok: true});
  }
  if (path === 'elevate/submit' && method === 'POST') {
    if (!isDaily || quiz.minute < opening || quiz.minute >= closing)
      fail('Kuis dibuka pukul 06.00 sampai ' + deadline + '.', 403);
    const l = pilot;
    if (b.date !== c.date || b.lessonId !== l.id)
      fail('Bacaan atau tanggal berubah. Muat ulang halaman.');
    const entry = await db
      .prepare('SELECT * FROM elevate_entries WHERE member=? AND date=?')
      .bind(u.id, c.date)
      .first();
    if (!entry?.read_at) fail('Buka bacaan dan konfirmasikan sudah membaca terlebih dahulu.');
    if (entry.submitted) fail('Kuis hari ini sudah dikirim. Nilai tidak dapat diulang.', 409);
    const points = grade(assignedQuiz(l, entry.lesson_id, u.id).questions, b.answers),
      insight = String(b.insight || '').trim(),
      action = String(b.action || '').trim();
    if (insight.length > 1500 || action.length > 800) fail('Catatan terlalu panjang.');
    const update = await db
      .prepare(
        'UPDATE elevate_entries SET answers=?,score=?,submitted=?,insight=?,action=? WHERE id=? AND submitted IS NULL',
      )
      .bind(
        JSON.stringify(b.answers),
        points.reduce((a: number, x: number) => a + x, 0),
        sec,
        insight,
        action,
        entry.id,
      )
      .run();
    if (!update.meta.changes) fail('Jawaban sudah dikirim.', 409);
    return json({
      ok: true,
      score: points.reduce((a: number, x: number) => a + x, 0),
      points,
      message: 'Tersimpan. Pembahasan tersedia setelah pukul ' + deadline + '.',
    });
  }
  if (path === 'elevate/leaderboard' && method === 'GET') {
    const week = url.searchParams.get('week') || c.week;
    if (!validDate(week) || calendar(Date.parse(week + 'T00:00:00Z')).week !== week)
      fail('Pekan harus dimulai Senin.');
    const people = await roster(db),
      entries = (
        await db
          .prepare(
            "SELECT member,SUM(score) score,COUNT(submitted) completed,SUM(submitted-read_at) duration FROM elevate_entries WHERE week=? AND date=date(week,'+4 days') GROUP BY member",
          )
          .bind(week)
          .all()
      ).results;
    const totals = (
      await db
        .prepare(
          "SELECT member,SUM(score) score FROM elevate_entries WHERE date IN ('2026-11-13','2026-11-20','2026-11-27','2026-12-04') GROUP BY member",
        )
        .all()
    ).results;
    const rows = people
      .map((p: any) => {
        const r = entries.find((r: any) => r.member === p.id);
        return {
          pilotScore: Number(totals.find((t: any) => t.member === p.id)?.score || 0),
          name: p.nickname,
          employee: p.employee,
          mine: p.id === u.id,
          score: Number(r?.score || 0),
          duration: Number(r?.duration || 0),
          completed: Number(r?.completed || 0),
        };
      })
      .sort((a: any, b: any) => b.score - a.score || a.name.localeCompare(b.name));
    let rank = 0;
    rows.forEach((r: any, i: number) => {
      if (!i || r.score !== rows[i - 1].score) rank = i + 1;
      r.rank = rank;
    });
    return json({week, rows});
  }
  if (path === 'elevate/recap' && method === 'GET') {
    if (!manager) fail('Rekap hanya untuk HR, Nandar, dan Kunto.', 403);
    const date = url.searchParams.get('date') || c.date;
    if (!validDate(date) || date > c.date || date < '2026-11-11')
      fail('Pilih tanggal program sampai hari ini.');
    const day = calendar(Date.parse(date + 'T12:00:00+07:00')),
      p = await plan(db, day.week),
      people = await roster(db),
      entries = (
        await db.prepare('SELECT * FROM elevate_entries WHERE week=?').bind(day.week).all()
      ).results;
    const rows = people
      .filter((person: any) => person.created < Date.parse(date + 'T23:59:59+07:00') / 1000)
      .map((person: any) => {
        const quizDate = new Date(Date.parse(day.week) + 4 * 86400000).toISOString().slice(0, 10);
        const e = entries.find((r: any) => r.member === person.id && r.date === quizDate),
          lesson =
            p &&
            (p.lessons.find((v: Lesson) => v.id === e?.lesson_id) ||
              assignments(p.lessons, person.id, day.week)[day.day]),
          rr = entries.filter(
            (r: any) => r.member === person.id && r.date === quizDate && r.submitted,
          );
        const review = rr.find((r: any) => r.date.endsWith('-review'));
        return {
          ...person,
          weekly: review
            ? {
                score: review.score,
                favorite: p?.lessons.find((l: Lesson) => l.id === review.lesson_id)?.title,
                personal: review.insight,
                villa: review.action,
              }
            : null,
          lesson: pilotWeeks[day.week]?.title || lesson?.title || '',
          status: !pilotWeeks[day.week]
            ? 'Di luar uji coba'
            : day.day < 4
              ? 'Masa membaca'
              : e?.submitted
                ? 'Sudah mengerjakan'
                : e?.read_at
                  ? 'Sudah baca · belum kuis'
                  : 'Belum mengerjakan',
          score: e?.submitted ? e.score : null,
          submitted: e?.submitted || null,
          insight: e?.insight || '',
          action: e?.action || '',
          weekScore: rr.reduce((a: number, r: any) => a + r.score, 0),
          weekCompleted: rr.length,
        };
      });
    return json({
      date,
      week: day.week,
      rows,
      total: rows.length,
      completed: rows.filter((r: any) => r.submitted).length,
    });
  }
  if (path === 'elevate/weeks' && method === 'GET') {
    if (!manager) fail('Pengaturan bacaan hanya untuk HR, Nandar, dan Kunto.', 403);
    const week = url.searchParams.get('week') || c.week;
    if (!validDate(week) || calendar(Date.parse(week + 'T00:00:00Z')).week !== week)
      fail('Pilih tanggal Senin.');
    const p = await plan(db, week);
    return json({plan: p, template: {...initial, lessons: initial.lessons.slice(0, 5)}, week});
  }
  if (path === 'elevate/publish' && method === 'POST') {
    if (!manager) fail('Pengaturan bacaan hanya untuk HR, Nandar, dan Kunto.', 403);
    const week = String(b.week || ''),
      title = String(b.title || '').trim(),
      startDate = String(b.startDate || week);
    if (
      !validDate(week) ||
      calendar(Date.parse(week + 'T00:00:00Z')).week !== week ||
      week < c.week ||
      week > new Date(ms + 365 * 86400000).toISOString().slice(0, 10) ||
      !title ||
      title.length > 150 ||
      !validDate(startDate) ||
      startDate < week ||
      startDate >
        new Date(Date.parse(week + 'T00:00:00Z') + 6 * 86400000).toISOString().slice(0, 10)
    )
      fail('Periksa pekan, tanggal mulai, dan judul.');
    if (week === calendar(ms).week && (calendar(ms).day > 0 || calendar(ms).minute >= 360))
      fail(
        'Pekan berjalan sudah dikunci sejak Senin pukul 06.00 WIB. Atur bacaan untuk pekan berikutnya.',
        409,
      );
    if (
      !Array.isArray(b.lessons) ||
      b.lessons.length !== (week === '2026-12-28' ? 4 : 5) ||
      new Set(b.lessons.map((l: any) => l.id)).size !== b.lessons.length
    )
      fail('Setiap pekan memerlukan satu bacaan per hari kerja dengan ID unik.');
    for (const l of b.lessons) {
      if (
        !/^[a-zA-Z0-9_-]{1,60}$/.test(l.id) ||
        !l.title ||
        String(l.title).length > 180 ||
        !l.author ||
        String(l.author).length > 180 ||
        !l.category ||
        String(l.category).length > 120 ||
        !l.focus ||
        String(l.focus).length > 800 ||
        !l.application ||
        String(l.application).length > 4000 ||
        !Number.isInteger(l.minutes) ||
        l.minutes < 1 ||
        l.minutes > 120
      )
        fail('Periksa detail bacaan.');
      let source;
      try {
        source = new URL(l.source);
      } catch {
        fail('Link bacaan tidak valid.');
      }
      if (source!.protocol !== 'https:' || source!.username || source!.password)
        fail('Gunakan link bacaan HTTPS.');
      if (!Array.isArray(l.questions) || l.questions.length !== 3)
        fail('Setiap bacaan perlu tepat tiga pertanyaan.');
      for (const q of l.questions) {
        if (
          !q.prompt ||
          String(q.prompt).length > 500 ||
          !Array.isArray(q.options) ||
          q.options.length < 2 ||
          q.options.length > 5 ||
          q.options.some((o: any) => typeof o !== 'string' || !o.trim() || o.length > 250) ||
          !Number.isInteger(q.correct) ||
          q.correct < 0 ||
          q.correct >= q.options.length ||
          !q.explanation ||
          String(q.explanation).length > 800
        )
          fail('Periksa soal, opsi, kunci, dan pembahasan.');
      }
    }
    if (await db.prepare('SELECT id FROM elevate_entries WHERE week=? LIMIT 1').bind(week).first())
      fail(
        'Pekan ini sudah dimulai peserta. Materi dikunci agar skor tetap adil. Gunakan pekan berikutnya.',
        409,
      );
    const current = await plan(db, week);
    if (Number(b.expectedUpdated) !== Number(current?.updated || 0))
      fail('Materi telah diperbarui pengelola lain. Muat ulang.', 409);
    const sanitized = b.lessons.map((l: Lesson) => ({
      id: l.id,
      title: l.title,
      author: l.author,
      category: l.category,
      source: l.source,
      focus: l.focus,
      minutes: l.minutes,
      application: l.application,
      questions: l.questions.map(q => ({
        prompt: q.prompt,
        options: q.options,
        correct: q.correct,
        explanation: q.explanation,
      })),
    }));
    const inserted = await db
      .prepare(
        'INSERT INTO elevate_weeks(week,title,data,start_date,actor,updated) SELECT ?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM elevate_entries WHERE week=?) ON CONFLICT(week) DO UPDATE SET title=excluded.title,data=excluded.data,start_date=excluded.start_date,actor=excluded.actor,updated=excluded.updated WHERE elevate_weeks.updated=? AND NOT EXISTS(SELECT 1 FROM elevate_entries WHERE week=?)',
      )
      .bind(
        week,
        title,
        JSON.stringify(sanitized),
        startDate,
        u.id,
        ms,
        week,
        Number(b.expectedUpdated) || 0,
        week,
      )
      .run();
    if (!inserted.meta.changes)
      fail('Materi berubah atau sudah mulai dikerjakan. Muat ulang.', 409);
    return json({ok: true, message: 'Bacaan pekan ini diterbitkan.'});
  }
  fail('Menu Ubu Elevate tidak ditemukan.', 404);
}
