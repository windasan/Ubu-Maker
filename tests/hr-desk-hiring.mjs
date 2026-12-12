import {createRequire} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const req = createRequire(import.meta.url),
  {build} = createRequire(req.resolve('vite/package.json'))('esbuild'),
  {Miniflare} = createRequire(req.resolve('wrangler/package.json'))('miniflare');
await build({
  entryPoints: ['tests/api-entry.ts'],
  outfile: '.sites-runtime/hr-desk-test.mjs',
  bundle: true,
  format: 'esm',
  external: ['cloudflare:workers'],
});
const mf = new Miniflare({
  modules: true,
  scriptPath: '.sites-runtime/hr-desk-test.mjs',
  compatibilityDate: '2026-05-15',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: ['DB'],
  r2Buckets: ['BUCKET'],
});
try {
  const db = await mf.getD1Database('DB');
  for (const f of fs
    .readdirSync('drizzle')
    .filter(f => f.endsWith('.sql'))
    .sort())
    for (const sql of fs
      .readFileSync('drizzle/' + f, 'utf8')
      .split('--> statement-breakpoint')
      .map(s => s.trim())
      .filter(Boolean))
      await db.prepare(sql).run();
  const staff = [
    ['U01002', 'Kunto', 'Management', 'chief'],
    ['U01003', 'Nandar', 'Management', 'chief'],
    ['U01009', 'Vestika', 'HR & GA', 'hr'],
    ['U01032', 'Shafira', 'HR & GA', 'staff'],
    ['HRNEXT', 'HR baru', 'HR', 'staff'],
    ['OUT', 'Office', 'Sales', 'staff'],
    ['HRI', 'HR intern', 'HR', 'intern'],
    ['TARGET', 'Pegawai Contoh', 'Tuan Rumah', 'staff'],
  ];
  for (const [id, name, division, level] of staff) {
    await db
      .prepare('INSERT INTO members VALUES(?,?,?,?,?,?,?,?,?)')
      .bind(
        id,
        name,
        id,
        id + '@example.test',
        JSON.stringify({fullName: name, phone: '+628123456789', nationalId: '1234567890123456'}),
        'unused',
        id === 'U01002' ? 'super_admin' : 'user',
        'active',
        1,
      )
      .run();
    await db
      .prepare('INSERT INTO sessions VALUES(?,?,?)')
      .bind(createHash('sha256').update(id).digest('hex'), id, 4102444800)
      .run();
    await db
      .prepare('INSERT INTO report_people(member,division,level,enabled) VALUES(?,?,?,1)')
      .bind(id, division, level)
      .run();
  }
  await db
    .prepare(
      "INSERT INTO hr_roster VALUES('R1','Pegawai Contoh','TARGET','TARGET','Villa full-operate','Villa Contoh','TARGET@example.test','628123456789',1,NULL)",
    )
    .run();
  await db
    .prepare(
      "INSERT INTO employee_onboarding(employee,member,source,confirmed,password_changed,invite_token,invite_hash,expires) VALUES('TARGET','TARGET','{}',1,1,'old','hash',4102444800)",
    )
    .run();
  await db.prepare("INSERT INTO profile_state(member,verified) VALUES('TARGET',1)").run();
  const call = async (id, path, data) => {
    const headers = {
      Cookie: 'ubu_session=' + id,
      Origin: 'https://ubu.test',
      'Content-Type': 'application/json',
    };
    let body = data ? JSON.stringify(data) : undefined;
    if (data instanceof FormData) {
      const encoded = new Request('https://ubu.test', {method: 'POST', body: data});
      headers['Content-Type'] = encoded.headers.get('content-type');
      body = await encoded.arrayBuffer();
    }
    const r = await mf.dispatchFetch('https://ubu.test/api/' + path, {
      method: data ? 'POST' : 'GET',
      headers,
      body,
    });
    return {status: r.status, data: await r.json()};
  };
  const ok = async p => {
    const r = await p;
    assert.equal(r.status, 200, JSON.stringify(r));
    return r.data;
  };
  for (const who of ['OUT', 'HRI']) assert.equal((await call(who, 'hr-desk/state')).status, 403);
  for (const who of ['U01009', 'U01032', 'HRNEXT'])
    assert.equal((await ok(call(who, 'me'))).member.directory.hrDesk, true);
  let detail = await ok(call('U01032', 'hr-desk/detail?id=R1'));
  assert.equal(detail.canEdit, true);
  let r = await ok(
    call('U01032', 'hr-desk/save', {
      id: 'R1',
      version: detail.version,
      data: {phone: '+62 831-5182-0307'},
      note: 'Nomor baru',
    }),
  );
  assert.equal(r.pending, true);
  assert.equal(
    (await db.prepare("SELECT phone FROM hr_roster WHERE id='R1'").first()).phone,
    '628123456789',
  );
  assert.equal(
    (await call('U01032', 'hr-desk/review', {id: r.id, approve: true, note: 'self'})).status,
    403,
  );
  assert.equal(
    (await call('U01003', 'hr-desk/review', {id: r.id, approve: true, note: 'management'})).status,
    403,
  );
  assert.equal((await ok(call('U01009', 'hr-desk/notifications'))).rows.length, 1);
  await ok(
    call('U01009', 'hr-desk/review', {
      id: r.id,
      approve: true,
      note: 'Cocok dengan konfirmasi staf',
    }),
  );
  assert.equal(
    (await call('U01009', 'hr-desk/review', {id: r.id, approve: true, note: 'replay'})).status,
    409,
  );
  assert.equal(
    (await db.prepare("SELECT phone FROM hr_roster WHERE id='R1'").first()).phone,
    '6283151820307',
  );
  const profile = JSON.parse(
    (await db.prepare("SELECT profile FROM members WHERE id='TARGET'").first()).profile,
  );
  assert.equal(profile.phone, '+6283151820307');
  assert.equal(profile.nationalId, '1234567890123456');
  assert.equal(
    (await db.prepare("SELECT verified FROM profile_state WHERE member='TARGET'").first()).verified,
    1,
  );
  assert.equal(
    (await db.prepare("SELECT invite_token FROM employee_onboarding WHERE member='TARGET'").first())
      .invite_token,
    null,
  );
  for (const who of ['U01002', 'U01003'])
    assert.equal((await ok(call(who, 'hr-desk/notifications'))).rows.length, 1);
  assert.equal(
    (
      await call('OUT', 'hr-desk/save', {
        id: 'R1',
        version: 1,
        data: {phone: '62888888888'},
        note: 'x',
      })
    ).status,
    403,
  );
  assert.equal(
    (await call('U01009', 'hr-work/phone', {id: 'R1', phone: '62888888888'})).status,
    409,
  );
  assert.equal(
    (
      await call('U01009', 'hr-desk/save', {
        id: 'R1',
        version: 0,
        data: {phone: '62888888888'},
        note: 'stale',
      })
    ).status,
    409,
  );
  // Source edits made outside the proposal workflow cannot be overwritten by stale approval.
  let sourceDetail = await ok(call('U01032', 'hr-desk/detail?id=R1'));
  let staleChange = await ok(
    call('U01032', 'hr-desk/save', {
      id: 'R1',
      version: sourceDetail.version,
      data: {unit: 'Usulan unit'},
      note: 'Uji bentrok sumber',
    }),
  );
  await db.prepare("UPDATE hr_roster SET unit='Unit baru dari sumber lain' WHERE id='R1'").run();
  assert.equal(
    (
      await call('U01009', 'hr-desk/review', {
        id: staleChange.id,
        approve: true,
        note: 'Usulan lama',
      })
    ).status,
    409,
  );
  await ok(
    call('U01009', 'hr-desk/review', {
      id: staleChange.id,
      approve: false,
      note: 'Data sumber berubah',
    }),
  );
  for (const [who, approve] of [
    ['hr', true],
    ['hr-team', false],
  ])
    assert.equal(
      (await ok(call('U01002', 'preview/' + who + '/hr-desk/state'))).access.approve,
      approve,
    );
  // Direct supervisor editing, removal of optional data, inactive and unverified records.
  r = await ok(
    call('U01009', 'hr-desk/save', {
      id: 'R1',
      version: 1,
      data: {phone: ''},
      active: false,
      note: 'Arsip pegawai',
    }),
  );
  assert.equal(r.pending, false);
  assert.equal(
    (await db.prepare("SELECT status FROM members WHERE id='TARGET'").first()).status,
    'disabled',
  );
  assert.equal(
    (await db.prepare("SELECT count(*) n FROM sessions WHERE member='TARGET'").first()).n,
    0,
  );
  detail = await ok(call('U01032', 'hr-desk/detail?id=R1'));
  assert.equal(detail.canEdit, true);
  assert.equal(detail.active, false);
  r = await ok(
    call('HRNEXT', 'hr-desk/save', {
      create: true,
      data: {name: 'Calon Contoh', category: 'Calon pegawai', phone: '08123456789'},
      active: false,
      note: 'Data awal calon',
    }),
  );
  assert.equal(r.pending, true);
  await ok(call('U01009', 'hr-desk/review', {id: r.id, approve: true, note: 'Disetujui'}));
  const ro = await db.prepare("SELECT * FROM hr_roster WHERE name='Calon Contoh'").first();
  assert.equal(ro.active, 0);
  assert.equal(ro.member, null);
  // Reject changes and stale-source detection.
  detail = await ok(call('U01032', 'hr-desk/detail?id=R1'));
  r = await ok(
    call('U01032', 'hr-desk/save', {
      id: 'R1',
      version: detail.version,
      data: {name: 'Perubahan salah'},
      note: 'usulan',
    }),
  );
  await ok(call('U01009', 'hr-desk/review', {id: r.id, approve: false, note: 'Periksa nama'}));
  assert.equal(
    (await db.prepare("SELECT name FROM hr_roster WHERE id='R1'").first()).name,
    'Pegawai Contoh',
  );
  // Roster-only record with a matching existing account resolves to one canonical employee.
  await db
    .prepare(
      "INSERT INTO members VALUES('LINK','Pegawai Link','LINK','link@example.test','{}','unused','user','disabled',1)",
    )
    .run();
  await db
    .prepare(
      "INSERT INTO hr_roster VALUES('RLINK','Pegawai Link','LINK',NULL,'Villa semi-operate','Contoh','','',0,NULL)",
    )
    .run();
  const linked = await ok(call('U01009', 'hr-desk/detail?id=LINK'));
  assert.equal(linked.id, 'RLINK');
  assert.equal(linked.hasAccount, true);
  await ok(
    call('U01009', 'hr-desk/save', {
      id: 'LINK',
      version: linked.version,
      data: {phone: '081234567890'},
      note: 'Lengkapi kontak',
    }),
  );
  assert.equal(
    (await db.prepare("SELECT member FROM hr_roster WHERE id='RLINK'").first()).member,
    'LINK',
  );
  // Recruiting, PDF upload, supervisor gate, protected CV, management approval and notifications.
  assert.equal((await call('OUT', 'hiring/state')).status, 403);
  let pos = await ok(
    call('U01009', 'hiring/position', {
      title: 'Manager Operasional',
      department: 'Operational',
      description: 'Posisi contoh',
    }),
  );
  const pdf = new FormData();
  pdf.set(
    'data',
    JSON.stringify({
      position: pos.id,
      data: {name: 'Kandidat Contoh', email: 'candidate@example.test', phone: '08123456789'},
      stage: 'screening',
      note: 'CV diperiksa',
    }),
  );
  pdf.set(
    'cv',
    new File(['%PDF-1.4\ncontoh dokumen PDF uji'], 'contoh.pdf', {type: 'application/pdf'}),
  );
  pdf.set('disc', pdf.get('cv'));
  const candidatePayload = JSON.parse(pdf.get('data'));
  Object.assign(candidatePayload.data, {
    english: 'English B2',
    languages: 'Bahasa Jawa',
    discStrengths: 'Komunikasi',
  });
  pdf.set('data', JSON.stringify(candidatePayload));
  for (const title of [
    'General Manager',
    'Web Developer dan Digital Improvement',
    'Housekeeping Supervisor',
  ])
    assert.equal(
      (await ok(call('U01009', 'hiring/state'))).positions.filter(p => p.title === title).length,
      1,
    );
  r = await ok(call('U01032', 'hiring/save', pdf));
  assert.equal(r.pending, true);
  assert.equal((await ok(call('U01009', 'hiring/state'))).candidates.length, 0);
  assert.equal(
    (
      await mf.dispatchFetch('https://ubu.test/api/hiring/cv?id=' + r.id, {
        headers: {Cookie: 'ubu_session=OUT'},
      })
    ).status,
    403,
  );
  await ok(call('U01009', 'hr-desk/review', {id: r.id, approve: true, note: 'CV disetujui'}));
  let hc = (await ok(call('U01009', 'hiring/state'))).candidates[0];
  assert.equal(hc.stage, 'screening');
  assert.equal(hc.name, 'Kandidat Contoh');
  const saved = (await ok(call('U01009', 'hiring/detail?id=' + hc.id))).candidate.data;
  assert.equal(saved.english, 'English B2');
  assert.equal(saved.languages, 'Bahasa Jawa');
  assert.equal(saved.discStrengths, 'Komunikasi');
  assert(!saved.discKey);
  assert.equal(
    (
      await mf.dispatchFetch('https://ubu.test/api/hiring/disc?id=' + hc.id, {
        headers: {Cookie: 'ubu_session=U01009'},
      })
    ).status,
    200,
  );
  let cvResponse = await mf.dispatchFetch('https://ubu.test/api/hiring/cv?id=' + hc.id, {
    headers: {Cookie: 'ubu_session=U01003'},
  });
  assert.equal(cvResponse.status, 200);
  assert.match(cvResponse.headers.get('content-disposition'), /attachment/);
  r = await ok(
    call('U01032', 'hiring/save', {
      id: hc.id,
      version: hc.version,
      position: pos.id,
      data: {},
      stage: 'shortlisted',
      note: 'Usulan shortlist',
    }),
  );
  await ok(
    call('U01009', 'hr-desk/review', {id: r.id, approve: true, note: 'Shortlist disetujui'}),
  );
  hc = (await ok(call('U01009', 'hiring/state'))).candidates[0];
  assert.equal(hc.stage, 'shortlisted');
  assert.equal(
    (
      await call('U01032', 'hiring/decision', {
        id: hc.id,
        version: hc.version,
        stage: 'approved',
        note: 'bypass',
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await call('U01003', 'hiring/decision', {
        id: hc.id,
        version: hc.version,
        stage: 'approved',
        note: 'premature',
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await call('U01009', 'hiring/save', {
        id: hc.id,
        version: hc.version,
        stage: 'approved',
        data: {},
        note: 'bypass',
      })
    ).status,
    403,
  );
  await ok(
    call('U01009', 'hiring/save', {
      id: hc.id,
      version: hc.version,
      stage: 'management_review',
      data: {notes: 'HR telah wawancara dan review'},
      note: 'Ajukan kepada Nandar',
    }),
  );
  hc = (await ok(call('U01009', 'hiring/state'))).candidates[0];
  await ok(
    call('U01003', 'hiring/decision', {
      id: hc.id,
      version: hc.version,
      stage: 'approved',
      note: 'Disetujui manajemen',
    }),
  );
  assert.equal(
    (
      await call('U01003', 'hiring/decision', {
        id: hc.id,
        version: hc.version,
        stage: 'approved',
        note: 'replay',
      })
    ).status,
    409,
  );
  assert(
    (await ok(call('U01002', 'hr-desk/notifications'))).rows.some(
      n => n.kind === 'hiring-decision',
    ),
  );
  // The existing detailed profile editor still works for supervisors and now notifies management.
  const legacy = {
    fullName: 'Legacy Example',
    birthPlace: 'Jogja',
    birthDate: '1990-01-01',
    nationalId: '1234567890123456',
    mobile: '081234567890',
    phone: '081234567890',
    address: 'Alamat contoh',
    gender: 'female',
    marital: 'single',
    spouse: null,
    children: [],
    jobTitle: 'Operations',
  };
  await db
    .prepare('INSERT INTO members VALUES(?,?,?,?,?,?,?,?,?)')
    .bind(
      'LEGACY',
      'Legacy',
      'LEGACY',
      'legacy@example.test',
      JSON.stringify(legacy),
      'unused',
      'user',
      'active',
      1,
    )
    .run();
  await db
    .prepare(
      "INSERT INTO hr_roster VALUES('RLEGACY','Legacy Example','LEGACY','LEGACY','Kantor','Operations','legacy@example.test','6281234567890',1,NULL)",
    )
    .run();
  await db.prepare("INSERT INTO profile_state(member) VALUES('LEGACY')").run();
  await db
    .prepare('INSERT INTO profile_unlocks VALUES(?,?,?)')
    .bind(createHash('sha256').update('U01009').digest('hex'), 'U01009', 4102444800)
    .run();
  await ok(
    call('U01009', 'profile', {
      ...legacy,
      member: 'LEGACY',
      version: 1,
      fullName: 'Legacy diperbarui',
      phone: '081333333333',
    }),
  );
  assert.equal(
    (await db.prepare("SELECT phone FROM hr_roster WHERE id='RLEGACY'").first()).phone,
    '6281333333333',
  );
  assert.equal(
    (
      await db
        .prepare(
          "SELECT count(*) n FROM hr_changes WHERE kind='employee-profile' AND target='LEGACY' AND status='approved'",
        )
        .first()
    ).n,
    1,
  );
  // Other recipients cannot mark someone else's notice as seen.
  let n = (await ok(call('U01002', 'hr-desk/notifications'))).rows[0];
  await ok(call('OUT', 'hr-desk/notification-read', {id: n.id}));
  assert.equal(
    (await db.prepare('SELECT seen FROM maker_notifications WHERE id=?').bind(n.id).first()).seen,
    0,
  );
  // Intern reporting assignments reuse the HR approval queue and route by reporting division.
  await db
    .prepare(
      "INSERT INTO hr_roster VALUES('RINT','Intern Contoh','INTERN','INTERN','Internship','','intern@example.test','',1,NULL)",
    )
    .run();
  for (const [id, division] of [
    ['INTERN', ''],
    ['MARKETING', 'Marketing'],
    ['CREATIVE', 'Creative & Content'],
  ]) {
    await db
      .prepare('INSERT INTO members VALUES(?,?,?,?,?,?,?,?,?)')
      .bind(id, id, id, id.toLowerCase() + '@example.test', '{}', 'unused', 'user', 'active', 1)
      .run();
    await db
      .prepare('INSERT INTO sessions VALUES(?,?,?)')
      .bind(createHash('sha256').update(id).digest('hex'), id, 4102444800)
      .run();
    if (division)
      await db
        .prepare("INSERT INTO report_people VALUES(?,?,'spv',NULL,1)")
        .bind(id, division)
        .run();
  }
  const internReport = {
    date: '2026-10-08',
    version: 0,
    submit: true,
    data: {tasks: [{task: 'Draft content', result: 'Outline ready'}], lateReason: 'Test'},
  };
  detail = await ok(call('U01032', 'hr-desk/detail?id=RINT'));
  assert(detail.reportDivisions.includes('Creative & Content'));
  const office = await ok(call('U01032', 'hr-desk/detail?id=R1'));
  assert.equal(
    (
      await call('U01032', 'hr-desk/save', {
        id: 'R1',
        version: office.version,
        reportDivision: 'Marketing',
        note: 'x',
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await call('U01032', 'hr-desk/save', {
        id: 'RINT',
        version: detail.version,
        reportDivision: 'Tuan Rumah',
        note: 'x',
      })
    ).status,
    400,
  );
  await ok(call('INTERN', 'reports/save', {...internReport, submit: false}));
  assert.equal((await call('U01032', 'reports/detail?id=INTERN:2026-10-08')).status, 403);
  r = await ok(
    call('U01032', 'hr-desk/save', {
      id: 'RINT',
      version: detail.version,
      reportDivision: 'Creative & Content',
      note: 'Penempatan intern',
    }),
  );
  assert.equal(r.pending, true);
  assert.equal((await ok(call('INTERN', 'reports/config'))).person.division, '');
  assert.equal((await call('INTERN', 'reports/save', {...internReport, version: 1})).status, 400);
  await ok(call('U01009', 'hr-desk/review', {id: r.id, approve: true, note: 'Setuju'}));
  assert.deepEqual(
    await db
      .prepare("SELECT division,level,enabled FROM report_people WHERE member='INTERN'")
      .first(),
    {division: 'Creative & Content', level: 'intern', enabled: 1},
  );
  const intern = {...internReport, version: 1};
  const sent = (await ok(call('INTERN', 'reports/save', intern))).report;
  assert.equal(sent.division, 'Creative & Content');
  assert.equal((await ok(call('CREATIVE', 'reports/detail?id=' + sent.id))).canReview, true);
  assert.equal((await call('MARKETING', 'reports/detail?id=' + sent.id)).status, 403);
  const copy = await ok(call('U01032', 'reports/detail?id=' + sent.id));
  assert.equal(copy.canReview, false);
  assert.equal(copy.canAck, false);
  assert.deepEqual(
    copy.events.map(event => event.action),
    ['submit'],
  );
  assert(
    (await ok(call('U01032', 'reports/list?month=2026-10'))).reports.some(
      report => report.id === sent.id,
    ),
  );
  const acknowledged = (
    await ok(
      call('CREATIVE', 'reports/action', {
        id: sent.id,
        version: sent.version,
        action: 'supervisor_acknowledge',
      }),
    )
  ).report;
  assert.equal(
    (
      await ok(
        call('U01009', 'reports/action', {
          id: sent.id,
          version: acknowledged.version,
          action: 'hr_approve',
        }),
      )
    ).report.status,
    'acknowledged',
  );
  detail = await ok(call('U01009', 'hr-desk/detail?id=RINT'));
  assert.equal(
    (
      await ok(
        call('U01009', 'hr-desk/save', {
          id: 'RINT',
          version: detail.version,
          reportDivision: 'Marketing',
          note: 'Rotasi intern',
        }),
      )
    ).pending,
    false,
  );
  assert.equal((await ok(call('INTERN', 'reports/config'))).person.division, 'Marketing');
  assert.equal((await call('MARKETING', 'reports/detail?id=' + sent.id)).status, 403);
  assert(
    (await ok(call('U01002', 'hr-desk/notifications'))).rows.some(n =>
      n.body.includes('Penugasan Daily Report: Marketing'),
    ),
  );
  console.log(
    'PASS HR: designated roles; inactive/verified/unverified edits; approval and rejection; no self-approval; phone/profile sync; invitation revocation; optional deletion; archive/session revocation; stale versions; notifications. PASS hiring: PDF private storage; candidate approval; shortlist; HR-to-management gate; final decision; replay protection.',
  );
} finally {
  await mf.dispose();
}
