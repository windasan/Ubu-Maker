import {createRequire} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
const req = createRequire(import.meta.url);
const {build} = createRequire(req.resolve('vite/package.json'))('esbuild');
const {Miniflare} = createRequire(req.resolve('wrangler/package.json'))('miniflare');
await build({
  entryPoints: ['tests/api-entry.ts'],
  outfile: '.sites-runtime/reports-test.mjs',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  external: ['cloudflare:workers'],
});
const mf = new Miniflare({
  modules: true,
  scriptPath: '.sites-runtime/reports-test.mjs',
  compatibilityDate: '2026-05-15',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: ['DB'],
  r2Buckets: ['BUCKET'],
});
try {
  const db = await mf.getD1Database('DB');
  for (const file of fs
    .readdirSync('drizzle')
    .filter(x => x.endsWith('.sql'))
    .sort())
    for (const sql of fs
      .readFileSync('drizzle/' + file, 'utf8')
      .split('--> statement-breakpoint')
      .map(x => x.trim())
      .filter(Boolean))
      await db.prepare(sql).run();
  for (const [id, role, division, level] of [
    ['owner', 'super_admin', 'Management', 'chief'],
    ['alice', 'user', 'Operations', 'staff'],
    ['bob', 'user', 'Operations', 'staff'],
    ['other', 'user', 'Finance & Accounting', 'staff'],
    ['spv', 'user', 'Operations', 'spv'],
    ['hr', 'user', 'HR & GA', 'hr'],
    ['manager', 'user', 'Management', 'manager'],
    ['unassigned', 'user', '', 'staff'],
  ]) {
    await db
      .prepare('INSERT INTO members VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(id, id, id, id + '@example.test', '{}', 'unused', role, 'active', 1)
      .run();
    await db
      .prepare('INSERT INTO report_people VALUES (?,?,?,?,?)')
      .bind(id, division, level, null, 1)
      .run();
    const hash = Buffer.from(
      await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(id)),
    ).toString('hex');
    await db.prepare('INSERT INTO sessions VALUES (?,?,?)').bind(hash, id, 4102444800).run();
  }
  const call = async (path, data, id = 'alice') => {
    const multipart = data instanceof FormData;
    let body = data ? (multipart ? data : JSON.stringify(data)) : undefined,
      headers = {Cookie: 'ubu_session=' + id, Origin: 'https://ubu.test', 'cf-connecting-ip': id};
    if (data && !multipart) headers['Content-Type'] = 'application/json';
    if (multipart) {
      const req = new Request('https://ubu.test', {method: 'POST', body});
      headers['Content-Type'] = req.headers.get('content-type');
      body = new Uint8Array(await req.arrayBuffer());
    }
    const r = await mf.dispatchFetch('https://ubu.test/api/' + path, {
      method: data ? 'POST' : 'GET',
      headers,
      body,
    });
    const type = r.headers.get('content-type');
    return {
      status: r.status,
      body: type?.includes('json') ? await r.json() : await r.arrayBuffer(),
      cache: r.headers.get('cache-control'),
    };
  };
  // Rollout uses the imported source, skips ambiguous titles, and preserves manual assignment.
  for (const [id, name, title, existing] of [
    ['roster-finance', 'Rahma Fajri Yani', 'Finance', ''],
    ['roster-ambiguous', 'Deany Januarta Putra', 'Digital Marketing', ''],
    ['roster-manual', 'Vestika Riyanjani', 'HRD & Secretary', 'Management'],
  ]) {
    await db
      .prepare('INSERT INTO members VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(id, id, id, id + '@example.test', '{}', 'unused', 'user', 'active', 1)
      .run();
    await db
      .prepare('INSERT INTO employee_onboarding(employee,member,source) VALUES (?,?,?)')
      .bind(id, id, JSON.stringify({profile: {fullName: name, jobTitle: title}}))
      .run();
    if (existing)
      await db
        .prepare('INSERT INTO report_people VALUES (?,?,?,?,?)')
        .bind(id, existing, 'staff', null, 1)
        .run();
  }
  assert.equal(
    (
      await call(
        'reports/access',
        {member: 'hr', access: [{division: 'Operations', review: false}]},
        'owner',
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await call(
        'reports/access',
        {member: 'manager', access: [{division: 'Operations', review: false}]},
        'owner',
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await db
        .prepare('SELECT division FROM report_people WHERE member=?')
        .bind('roster-finance')
        .first()
    ).division,
    'Finance & Accounting',
  );
  assert.equal(
    (
      await db
        .prepare('SELECT enabled FROM report_people WHERE member=?')
        .bind('roster-ambiguous')
        .first()
    ).enabled,
    0,
  );
  assert.equal(
    (
      await db
        .prepare('SELECT division FROM report_people WHERE member=?')
        .bind('roster-manual')
        .first()
    ).division,
    'Management',
  );
  const initialCalendar = (await call('reports/config')).body.calendar;
  assert(initialCalendar.holidays.includes('2026-12-25'));
  assert(initialCalendar.holidays.includes('2027-01-05'));
  assert(!initialCalendar.holidays.includes('2026-12-24'));
  assert.equal(
    (await call('reports/compose', {notes: 'Inspeksi kamar selesai', date: '2026-10-16'})).status,
    503,
  );
  const payload = {
    tasks: [{task: 'Inspect room', result: '8 of 10 inspected', status: 'In Progress'}],
    reflection: 'Start earlier',
    tomorrow: 'Finish two rooms',
    lateReason: 'Backfill test',
    weekAchieved: '8 inspected',
    weekGap: '2 pending spare part',
    nextWeek: 'Complete maintenance',
  };
  assert.equal((await call('reports/config', null, 'bad')).status, 401);
  const unassignedDraft = await call(
    'reports/save',
    {date: '2026-10-09', version: 0, data: {tasks: [], quickNotes: 'Preserve unfinished notes'}},
    'unassigned',
  );
  assert.equal(unassignedDraft.status, 200);
  assert.equal(unassignedDraft.body.report.data.quickNotes, 'Preserve unfinished notes');
  assert.equal(
    (
      await call(
        'reports/save',
        {date: '2026-10-09', version: 1, submit: true, data: payload},
        'unassigned',
      )
    ).status,
    400,
  );
  await call(
    'reports/people',
    {member: 'unassigned', division: 'Operations', level: 'staff'},
    'owner',
  );
  const moved = await call(
    'reports/save',
    {date: '2026-10-09', version: 1, data: payload},
    'unassigned',
  );
  assert.equal(moved.body.report.division, 'Operations');
  const simple = await call(
    'reports/save',
    {
      date: '2026-10-08',
      version: 0,
      submit: true,
      data: {tasks: [{task: 'Follow up', result: 'Completed'}], lateReason: 'Backfill'},
    },
    'unassigned',
  );
  assert.equal(simple.status, 200);
  let result = await call('reports/save', {date: '2026-10-09', version: 0, data: payload});
  assert.equal(result.status, 200, JSON.stringify(result));
  let r = result.body.report;
  assert.equal(r.status, 'draft');
  assert.equal((await call('reports/detail?id=' + r.id, null, 'bob')).status, 403);
  assert.equal((await call('reports/detail?id=' + r.id, null, 'manager')).status, 403);
  assert.equal((await call('reports/save', {date: r.date, version: 0, data: payload})).status, 409);
  assert.equal(
    (
      await call('reports/save', {
        date: r.date,
        version: r.version,
        submit: true,
        data: {...payload, nextWeek: ''},
      })
    ).status,
    400,
  );
  r = (await call('reports/save', {date: r.date, version: r.version, submit: true, data: payload}))
    .body.report;
  assert.equal(r.status, 'submitted');
  assert.equal((await call('reports/detail?id=' + r.id, null, 'bob')).status, 403);
  assert.equal((await call('reports/detail?id=' + r.id, null, 'other')).status, 403);
  assert.equal((await call('reports/detail?id=' + r.id, null, 'manager')).status, 200);
  assert.equal(
    (await call('reports/action', {id: r.id, version: r.version, action: 'approve'})).status,
    403,
  );
  assert.equal(
    (await call('reports/action', {id: r.id, version: r.version, action: 'approve'}, 'bob')).status,
    403,
  );
  assert.equal(
    (await call('reports/action', {id: r.id, version: r.version, action: 'acknowledge'}, 'hr'))
      .status,
    403,
  );
  assert.equal(
    (await call('reports/save', {date: r.date, version: r.version, data: payload})).status,
    409,
  );
  r = (
    await call(
      'reports/action',
      {id: r.id, version: r.version, action: 'approve', comment: 'OK'},
      'spv',
    )
  ).body.report;
  assert.equal(r.status, 'approved');
  assert.equal(
    (await call('reports/action', {id: r.id, version: r.version - 1, action: 'acknowledge'}, 'hr'))
      .status,
    409,
  );
  r = (await call('reports/action', {id: r.id, version: r.version, action: 'acknowledge'}, 'hr'))
    .body.report;
  assert.equal(r.status, 'acknowledged');
  assert.equal(
    (await call('reports/action', {id: r.id, version: r.version, action: 'revision'}, 'spv'))
      .status,
    403,
  );
  r = (
    await call(
      'reports/action',
      {id: r.id, version: r.version, action: 'revision', comment: 'Add result evidence'},
      'spv',
    )
  ).body.report;
  assert.equal(r.status, 'revision');
  assert.equal(r.approved, null);
  assert.equal(r.acknowledged, null);
  r = (await call('reports/save', {date: r.date, version: r.version, submit: true, data: payload}))
    .body.report;
  assert.equal(r.status, 'submitted');
  const history = (await call('reports/detail?id=' + r.id)).body.events;
  assert.equal(history.length, 6);
  assert(history.some(e => e.action === 'acknowledge' && e.snapshot.acknowledged));
  const mon = {date: '2026-10-12', version: 0, submit: true, data: payload};
  assert.equal((await call('reports/save', mon)).status, 400);
  mon.data = {...payload, weekPlan: 'Finish 10 rooms', weekConfirmed: true};
  assert.equal((await call('reports/save', mon)).status, 200);
  assert.equal(
    (
      await call(
        'reports/people',
        {member: 'alice', division: 'Management', level: 'chief'},
        'alice',
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        'reports/people',
        {member: 'alice', division: 'Operations', level: 'staff', supervisor: 'alice'},
        'owner',
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await call(
        'reports/calendar',
        {holidays: ['2026-10-12'], reviewDays: [1, 2, 3, 4, 5]},
        'alice',
      )
    ).status,
    403,
  );
  assert.equal(
    (await call('reports/calendar', {holidays: ['2026-10-12'], reviewDays: [1, 2, 3, 4, 5]}, 'hr'))
      .status,
    200,
  );
  let bob = await call(
    'reports/save',
    {date: '2026-10-09', version: 0, submit: true, data: payload},
    'bob',
  );
  assert.equal(bob.status, 200);
  assert.equal(bob.body.report.review_due, Date.parse('2026-10-13T09:00:00+07:00') / 1000);
  const fd = new FormData();
  fd.append('data', '{}');
  fd.append(
    'photo',
    new Blob([new Uint8Array([255, 216, 255, ...Array(100).fill(0)])], {type: 'image/jpeg'}),
    'a.jpg',
  );
  const photo = await call('reports/photo', fd);
  assert.equal(photo.status, 200);
  const photoId = photo.body.id;
  assert.equal((await call('reports/photo/' + photoId)).status, 200);
  assert.equal((await call('reports/photo/' + photoId, null, 'bob')).status, 403);
  const withPhoto = await call('reports/save', {
    date: '2026-10-13',
    version: 0,
    submit: true,
    data: {...payload, photos: [photoId]},
  });
  assert.equal(withPhoto.status, 200);
  assert.equal((await call('reports/photo/' + photoId, null, 'bob')).status, 403);
  assert.equal((await call('reports/photo/' + photoId, null, 'spv')).status, 200);
  assert.equal((await call('reports/photo/' + photoId, null, 'other')).status, 403);
  assert.equal(
    (
      await call(
        'reports/save',
        {date: '2026-10-13', version: 0, data: {...payload, photos: [photoId]}},
        'bob',
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        'reports/hr-month',
        {member: 'alice', month: '2026-10', data: {expected: 10, presence: 10}},
        'alice',
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        'reports/hr-month',
        {member: 'alice', month: '2026-10', data: {expected: 10, presence: 10}},
        'hr',
      )
    ).status,
    200,
  );
  const k = (await call('reports/kpi?month=2026-10', null, 'hr')).body.rows.find(
    x => x.id === 'alice',
  );
  assert.equal(k.submitted, 3);
  assert.equal(k.coverage, 30);
  assert.equal(k.missing, 7);
  assert.equal(k.hr.presence, 10);
  assert.equal(k.hr.individualKpi, null);
  assert.equal(
    (await call('reports/kpi?month=2026-10', null, 'manager')).body.rows.find(x => x.id === 'alice')
      .hr,
    null,
  );
  assert(
    !(await call('reports/kpi?month=2026-10', null, 'spv')).body.rows.some(x => x.id === 'other'),
  );
  assert.equal((await call('reports/ai', {data: payload})).status, 503);

  // Continuing work retains one identity across days; routine work is excluded.
  const ongoing = {
    ...payload,
    tasks: [
      {
        taskId: 'project-room-001',
        kind: 'ongoing',
        task: 'Room renovation',
        result: 'Walls ready',
        status: 'In Progress',
        due: '2026-10-15',
      },
    ],
  };
  assert.equal(
    (await call('reports/save', {date: '2026-10-14', version: 0, submit: true, data: ongoing}))
      .status,
    200,
  );
  const next = {
    ...ongoing,
    tasks: [{...ongoing.tasks[0], result: 'Waiting materials', due: '2026-10-20'}],
  };
  assert.equal(
    (await call('reports/save', {date: '2026-10-15', version: 0, submit: true, data: next})).status,
    200,
  );
  const tasks = (await call('reports/progress')).body.tasks;
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].history.length, 2);
  assert.equal(tasks[0].result, 'Waiting materials');
  assert.equal(tasks[0].due, '2026-10-20');
  assert.equal((await call('reports/progress', null, 'bob')).body.tasks.length, 0);
  assert.equal((await call('reports/progress', null, 'spv')).body.tasks.length, 1);
  assert.equal(
    (
      await call('reports/save', {
        date: '2026-10-16',
        version: 0,
        data: {...ongoing, tasks: [ongoing.tasks[0], ongoing.tasks[0]]},
      })
    ).status,
    400,
  );
  // Finance remains isolated from peers and unrelated managers. HR Supervisor can read submitted reports for final approval.
  const finance = (
    await call(
      'reports/save',
      {date: '2026-10-14', version: 0, submit: true, data: ongoing},
      'other',
    )
  ).body.report;
  for (const who of ['alice', 'bob', 'spv', 'manager']) {
    assert.equal((await call('reports/detail?id=' + finance.id, null, who)).status, 403);
    assert(
      !(await call('reports/list?month=2026-10', null, who)).body.reports.some(
        r => r.id === finance.id,
      ),
    );
    assert(!(await call('reports/progress', null, who)).body.tasks.some(t => t.member === 'other'));
  }
  assert.equal(
    (
      await call(
        'reports/access',
        {member: 'manager', access: [{division: 'Finance & Accounting', review: true}]},
        'hr',
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        'reports/access',
        {member: 'manager', access: [{division: 'Finance & Accounting', review: false}]},
        'owner',
      )
    ).status,
    200,
  );
  assert.equal((await call('reports/detail?id=' + finance.id, null, 'manager')).status, 200);
  assert.equal(
    (
      await call(
        'reports/action',
        {id: finance.id, version: finance.version, action: 'approve'},
        'manager',
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        'reports/access',
        {member: 'manager', access: [{division: 'Finance & Accounting', review: true}]},
        'owner',
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await call(
        'reports/action',
        {id: finance.id, version: finance.version, action: 'approve'},
        'manager',
      )
    ).status,
    200,
  );
  await call('reports/access', {member: 'manager', access: []}, 'owner');
  assert.equal((await call('reports/detail?id=' + finance.id, null, 'manager')).status, 403);
  assert.equal((await call('reports/detail?id=' + finance.id, null, 'hr')).status, 200);
  const hrDashboard = (await call('reports/dashboard?date=2026-10-14', null, 'hr')).body;
  assert.equal(hrDashboard.members.find(x => x.id === 'other').readable, true);
  console.log(
    'PASS task continuity, duplicate prevention, routine exclusion, peer isolation, finance isolation, owner-only grants, read versus review grants and revocation.',
  );
  // The activity log is a private, super-admin-only view of existing audit sources.
  assert.equal((await call('activity-log', null, 'bad')).status, 401);
  for (const id of ['alice', 'spv', 'hr', 'manager'])
    assert.equal((await call('activity-log', null, id)).status, 403);
  const auditTime = Math.floor(Date.now() / 1000);
  for (let i = 0; i < 55; i++)
    await db
      .prepare('INSERT INTO audit VALUES (?,?,?,?,?)')
      .bind('audit-test-' + String(i).padStart(3, '0'), 'owner', 'villa.active', 'nara', auditTime)
      .run();
  const logQuery = 'activity-log?from=2000-01-01&to=2099-12-31';
  let logs = await call(logQuery + '&kind=account', null, 'owner');
  assert.equal(logs.status, 200, JSON.stringify(logs.body));
  assert.equal(logs.cache, 'private, no-store');
  assert.equal(logs.body.rows.length, 50);
  assert(logs.body.next);
  const page2 = await call(
    logQuery + '&kind=account&cursor=' + encodeURIComponent(logs.body.next),
    null,
    'owner',
  );
  assert(page2.body.rows.length >= 5);
  assert(!page2.body.rows.some(x => logs.body.rows.some(y => x.id === y.id)));
  assert.equal(page2.body.next, null);
  const reportLogs = await call(logQuery + '&kind=report', null, 'owner');
  assert(reportLogs.body.rows.some(x => x.action === 'approve'));
  assert(
    reportLogs.body.rows.every(x => x.kind === 'report' && !('snapshot' in x) && !('comment' in x)),
  );
  assert(!JSON.stringify(reportLogs.body).includes('Inspect room'));
  const settingLogs = await call(logQuery + '&kind=setting', null, 'owner');
  assert(settingLogs.body.rows.length > 0);
  assert(settingLogs.body.rows.every(x => !('before' in x) && !('after' in x)));
  assert.equal((await call(logQuery + '&q=zzznomatch', null, 'owner')).body.rows.length, 0);
  assert.equal((await call(logQuery + '&q=owner', null, 'owner')).status, 200);
  assert.equal((await call(logQuery + '&cursor=oops', null, 'owner')).status, 400);
  assert.equal((await call('activity-log?from=2026-02-30', null, 'owner')).status, 400);
  console.log(
    'PASS activity log: super-admin authorization, three audit sources, private no-store, filtering, stable pagination and no report text/secrets.',
  );
  const dash = await call('reports/dashboard?date=2026-10-09', null, 'manager');
  assert.equal(dash.status, 200);
  assert.deepEqual(Object.keys(dash.body.counts).sort(), ['hr', 'missing', 'spv', 'submitted']);
  assert.equal(dash.body.counts.submitted + dash.body.counts.missing, dash.body.members.length);
  assert.equal(
    (await call('reports/dashboard?date=2026-10-09', null, 'alice')).body.members.length,
    1,
  );
  assert(
    (await call('reports/dashboard?date=2026-10-09', null, 'spv')).body.members.every(
      x => x.division === 'Operations',
    ),
  );
  assert(
    (
      await call('reports/dashboard?date=2026-10-09&division=Operations', null, 'manager')
    ).body.members.every(x => x.division === 'Operations'),
  );
  assert(!JSON.stringify(dash.body).includes('Inspect room'));
  for (const employee of ['U01003', 'U01009', 'U01019']) {
    await db.prepare('UPDATE members SET employee=? WHERE id=?').bind(employee, 'bob').run();
    const summary = await call('reports/dashboard?date=2026-10-09', null, 'bob');
    assert(summary.body.members.length > 1);
    assert.equal((await call('reports/detail?id=' + r.id, null, 'bob')).status, 200);
    assert.equal((await call('reports/access', {member: 'bob', access: []}, 'bob')).status, 403);
  }
  console.log(
    'PASS reporting: draft privacy, division isolation, manager visibility, SPV approval, HR acknowledgment, self-approval denial, revision history, optimistic concurrency, Monday/Friday requirements, holiday deadline, photo isolation, HR KPI denominator and privacy.',
  );
} finally {
  await mf.dispose();
}
