import assessment from './web-ai-assessment.json';

const candidateId = 'f8c86391-6169-4deb-95ed-ab388da31ba0';
const internId = 'b1b09926-800d-42da-bf35-5a445284bf67';
const internEmployee = 'U03014';

export async function webAiAssessmentStatus(db: any, bucket: any, id: string) {
  if (id !== candidateId) return null;
  const candidate = await db
    .prepare("SELECT stage, json_extract(data,'$.cvKey') AS cv FROM hiring_candidates WHERE id=?")
    .bind(id)
    .first();
  if (!candidate) return null;
  const cvAttached = Boolean(candidate.cv && (await bucket?.head(candidate.cv)));
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS hiring_web_ai_submissions(candidate TEXT PRIMARY KEY, member TEXT NOT NULL, receipt TEXT NOT NULL, answers TEXT NOT NULL, created INTEGER NOT NULL)',
    )
    .run();
  const saved = await db
    .prepare('SELECT receipt,answers,created FROM hiring_web_ai_submissions WHERE candidate=?')
    .bind(id)
    .first();
  return {
    cvAttached,
    definition: assessment,
    enabled: cvAttached && ['shortlisted', 'interview', 'assessment'].includes(candidate.stage),
    submission: saved ? {...saved, answers: JSON.parse(saved.answers)} : null,
  };
}

export async function applicantWebAiAssessment(
  req: Request,
  path: string,
  body: any,
  actor: any,
  db: any,
  bucket: any,
  json: any,
  fail: any,
) {
  if (actor.id !== internId || actor.employee !== internEmployee) {
    if (path === 'web-ai-assessment/status' && req.method === 'GET') return json({assigned: false});
    return fail('Tes ini hanya tersedia untuk peserta yang ditugaskan.', 403);
  }
  const result = await webAiAssessmentStatus(db, bucket, candidateId);
  if (path === 'web-ai-assessment/status' && req.method === 'GET') {
    return json({
      assigned: !!result,
      enabled: result?.enabled || false,
      submission: result?.submission || null,
      definition: result?.enabled || result?.submission ? assessment : null,
    });
  }
  if (path !== 'web-ai-assessment/submit' || req.method !== 'POST')
    return fail('Tes tidak ditemukan.', 404);
  if (result?.submission) return json({receipt: result.submission.receipt});
  if (!result?.enabled) return fail('HR perlu melengkapi CV sebelum tes dibuka.', 409);
  if (body.confirm !== true)
    return fail('Konfirmasi penggunaan data dummy dan pemeriksaan jawaban.');
  const answers: Record<string, string> = {};
  for (const field of [...assessment.sections, ...assessment.work]) {
    const value = body.answers?.[field.id];
    if (typeof value !== 'string' || !value.trim() || value.length > 5000)
      return fail('Periksa jawaban untuk ' + field.title + '.');
    answers[field.id] = value.trim();
  }
  const receipt = 'WEB-AI-' + crypto.randomUUID().slice(0, 8).toUpperCase();
  // One submission per candidate, including concurrent retries.
  await db
    .prepare(
      'INSERT OR IGNORE INTO hiring_web_ai_submissions(candidate,member,receipt,answers,created) VALUES(?,?,?,?,?)',
    )
    .bind(candidateId, actor.id, receipt, JSON.stringify(answers), Math.floor(Date.now() / 1000))
    .run();
  const saved = await db
    .prepare('SELECT receipt FROM hiring_web_ai_submissions WHERE candidate=? AND member=?')
    .bind(candidateId, actor.id)
    .first();
  return json({receipt: saved.receipt});
}
