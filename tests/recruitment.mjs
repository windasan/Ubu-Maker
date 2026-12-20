import {createRequire} from 'node:module';
import {createHmac} from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const req = createRequire(import.meta.url),
  {build} = createRequire(req.resolve('vite/package.json'))('esbuild'),
  {Miniflare} = createRequire(req.resolve('wrangler/package.json'))('miniflare');
await build({
  stdin: {
    contents: `import {env} from 'cloudflare:workers';import {recruitment,recruitmentBridge,latePenalty} from './lib/recruitment';export default {async fetch(r){try{const p=new URL(r.url).pathname.slice(1);if(p==='penalty')return Response.json({penalty:latePenalty(Number(new URL(r.url).searchParams.get('at')))});if(['recruitment/receive','recruitment/outbox'].includes(p))return await recruitmentBridge(r,p,env);const b=r.method==='POST'?await r.json():{};return await recruitment(r,p,b,{id:r.headers.get('x-reviewer')||'one',employee:r.headers.get('x-employee')||'U01002'},env)}catch(e){return Response.json({error:e.message},{status:e.status||500})}}}`,
    resolveDir: process.cwd(),
  },
  outfile: '.sites-runtime/recruitment-test.mjs',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  external: ['cloudflare:workers'],
});
const secret = 'test-bridge-secret-long-enough-not-production',
  auto = 'test-automation-secret-long-enough-for-tests';
const mf = new Miniflare({
  modules: true,
  scriptPath: '.sites-runtime/recruitment-test.mjs',
  compatibilityDate: '2026-05-15',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: ['DB'],
  bindings: {RECRUITMENT_BRIDGE_SECRET: secret, UBU_AUTOMATION_SECRET: auto},
});
let n = 0;
const check = (a, b) => {
  assert.deepEqual(a, b);
  n++;
};
try {
  const db = await mf.getD1Database('DB');
  for (const file of fs
    .readdirSync('drizzle')
    .filter(x => x.endsWith('.sql'))
    .sort())
    for (const sql of fs
      .readFileSync('drizzle/' + file, 'utf8')
      .split('--> statement-breakpoint')
      .map(s => s.trim())
      .filter(Boolean))
      await db.prepare(sql).run();
  for (const [i, employee] of ['U01002', 'U01003', 'U01009', 'U01019'].entries())
    await db
      .prepare('INSERT INTO members VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(
        ['one', 'two', 'three', 'four'][i],
        'Reviewer ' + i,
        employee,
        'reviewer' + i + '@example.test',
        '{}',
        'unused',
        'user',
        'active',
        1,
      )
      .run();
  const call = async (path, b, headers = {}) => {
    const r = await mf.dispatchFetch('https://ubu.test/' + path, {
      method: b ? 'POST' : 'GET',
      headers: {'Content-Type': 'application/json', ...headers},
      ...(b ? {body: JSON.stringify(b)} : {}),
    });
    return {status: r.status, body: await r.json()};
  };
  const signed = async (path, b, key = secret) => {
    const text = JSON.stringify(b);
    return call(path, b, {'X-Ubu-Signature': createHmac('sha256', key).update(text).digest('hex')});
  };
  const due = Date.parse('2026-10-30T14:00:00Z');
  for (const [at, expected] of [
    [due - 1, 0],
    [due, 0],
    [due + 1, 5],
    [due + 86400000, 5],
    [due + 86400001, 10],
    [due + 4 * 86400000, 20],
    [due + 8 * 86400000, 20],
  ])
    check((await call('penalty?at=' + at)).body.penalty, expected);
  check((await call('recruitment/summary', null, {'x-employee': 'U99999'})).status, 403);
  check((await call('recruitment/receive', {timestamp: Date.now()})).status, 403);
  check(
    (await signed('recruitment/receive', {action: 'health', timestamp: Date.now() - 600000}))
      .status,
    403,
  );
  const answer = {};
  for (const k of [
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
  ])
    answer[k] = 'Test answer ' + k;
  answer.previewSnapshot = {
    rooms: '2',
    guests: '4',
    price: '1250000',
    period: '1–30 November 2026',
    link: '/booking?villa=sim-selatan',
  };
  answer.name = 'Fake override';
  answer.survey_salary = 'Test salary';
  const b = {
    timestamp: Date.now(),
    code: 'UV-01',
    submissionId: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
    result: answer,
  };
  let r = await signed('recruitment/receive', {...b, result: {}});
  check(r.status, 409);
  r = await signed('recruitment/receive', b);
  check(r.status, 409);
  check((await db.prepare('SELECT count(*) n FROM recruitment_submissions').first()).n, 0);
  // Read-only archive fixtures replace the now-closed ingestion endpoint.
  const receipt = b.submissionId;
  await db
    .prepare(
      'INSERT INTO recruitment_submissions(code,receipt,name,data,submitted_at,penalty) VALUES (?,?,?,?,?,?)',
    )
    .bind(
      'UV-01',
      receipt,
      'Aldy Ahsandin',
      JSON.stringify({...answer, name: 'Aldy Ahsandin', code: 'UV-01'}),
      Date.now(),
      0,
    )
    .run();
  r = await signed('recruitment/receive', {
    ...b,
    submissionId: 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',
    result: {...answer, c0_triage: 'Changed'},
  });
  check(r.status, 409);
  r = await call('recruitment/detail?code=UV-01');
  check(r.body.result.name, 'Aldy Ahsandin');
  check(r.body.result.c0_triage, answer.c0_triage);
  r = await call('recruitment/summary');
  check(r.body.submitted, 1);
  check(r.body.rows.length, 5);
  check(r.body.rows[0].rawScore, null);
  check(r.body.recipients.length, 4);
  for (const scores of [
    [26, 20, 20, 15, 20],
    [25, 20, 20, 15, 20],
  ]) {
    check(
      (await call('recruitment/score', {code: 'UV-01', scores, note: 'Archive is locked'})).status,
      409,
    );
  }
  check((await db.prepare('SELECT count(*) n FROM recruitment_reviews').first()).n, 0);
  for (const [reviewer, scores] of [
    ['one', [25, 20, 20, 15, 20]],
    ['two', [15, 10, 10, 5, 10]],
  ]) {
    await db
      .prepare('INSERT INTO recruitment_reviews VALUES (?,?,?,?,?)')
      .bind('UV-01', reviewer, JSON.stringify(scores), 'Historical evidence', 1)
      .run();
  }
  r = await call('recruitment/summary');
  check(r.body.rows[0].rawScore, 75);
  check(r.body.rows[0].reviewerCount, 2);
  r = await signed('recruitment/outbox', {action: 'list', timestamp: Date.now()}, auto);
  check(r.body.jobs.length, 1);
  check(r.body.jobs[0].recipients.length, 4);
  check(
    (await signed('recruitment/outbox', {action: 'ack', receipt, timestamp: Date.now()}, auto))
      .status,
    200,
  );
  r = await call('recruitment/summary');
  check(r.body.rows[0].emailStatus, 'sent');
  console.log(
    n +
      ' recruitment checks passed: deadline boundaries, four-account scope, closed ingestion/scoring, preserved archive answers/reviews and signed email outbox.',
  );
} finally {
  await mf.dispose();
}
