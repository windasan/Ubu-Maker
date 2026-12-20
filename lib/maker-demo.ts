const accounts = {
  'DEMO-OFFICE': {
    label: 'Office Staff',
    category: 'Office',
    division: 'Operasional',
    level: 'staff',
  },
  'DEMO-TUANRUMAH': {
    label: 'Tuan Rumah',
    category: 'Tuan rumah',
    division: 'Housekeeping',
    level: 'staff',
  },
  'DEMO-INTERN': {
    label: 'Intern',
    category: 'Internship',
    division: 'Web & Digital Improvement',
    level: 'intern',
  },
};

export const demoIds = Object.keys(accounts);
const now = () => Math.floor(Date.now() / 1000);
const cookie = (value: string, ttl: number) =>
  `ubu_session=${value}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${ttl}`;

async function ensureDemo(db: any) {
  await db.batch([
    db.prepare(
      'CREATE TABLE IF NOT EXISTS maker_demo_accounts(employee TEXT PRIMARY KEY, password TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1)',
    ),
    db.prepare(
      'CREATE TABLE IF NOT EXISTS maker_demo_sessions(token TEXT PRIMARY KEY, employee TEXT NOT NULL, version INTEGER NOT NULL, expires INTEGER NOT NULL)',
    ),
  ]);
}

function demoMember(employee: string) {
  const {label, category, division, level} = accounts[employee as keyof typeof accounts];
  const nickname = 'Demo ' + label;
  const organization = {
    label,
    category,
    division,
    department: division,
    level,
    enabled: true,
    canAssign: false,
  };
  return {
    id: employee,
    employee,
    role: 'user',
    nickname,
    preferred: nickname,
    demo: true,
    caps: [],
    organization,
    directory: {},
    biteParticipant: employee !== 'DEMO-TUANRUMAH',
  };
}

export async function makerDemo(req: Request, path: string, body: any, db: any, methods: any) {
  const {json, fail, password, hash, random, constant, validPass, limited, auth, log} = methods;
  const token = req.headers
    .get('cookie')
    ?.match(/(?:^|;\s*)ubu_session=(d\.[a-f0-9]{64})(?:;|$)/)?.[1];
  const employee = String(body.employee || '')
    .trim()
    .toUpperCase();

  if (path === 'team/demo-password' && req.method === 'POST') {
    const owner = await auth(req, ['super_admin']);
    if (!demoIds.includes(employee)) fail('Pilih akun demo.', 400);
    await ensureDemo(db);
    await db
      .prepare(
        'INSERT INTO maker_demo_accounts(employee,password) VALUES(?,?) ON CONFLICT(employee) DO UPDATE SET password=excluded.password,version=version+1',
      )
      .bind(employee, await password(validPass(body.password)))
      .run();
    await log(owner, 'demo.password.changed', employee);
    return json({
      message: 'Password demo diperbarui. Semua sesi lama untuk akun ini telah berakhir.',
    });
  }

  if (path === 'login' && req.method === 'POST' && demoIds.includes(employee)) {
    await limited(req, 'login', 10);
    await ensureDemo(db);
    const stored = await db
      .prepare('SELECT password,version FROM maker_demo_accounts WHERE employee=?')
      .bind(employee)
      .first();
    const verifier = stored?.password;
    if (!verifier) fail('Login gagal. Periksa Employee ID dan password.', 401);
    const attempt = await password(
      String(body.password || '').slice(0, 128),
      verifier.split(':')[0],
    );
    if (!constant(attempt, verifier)) fail('Login gagal. Periksa Employee ID dan password.', 401);
    const value = 'd.' + random(),
      ttl = 28800;
    await db.batch([
      db.prepare('DELETE FROM maker_demo_sessions WHERE expires<=?').bind(now()),
      db
        .prepare('INSERT INTO maker_demo_sessions VALUES(?,?,?,?)')
        .bind(await hash(value), employee, stored?.version || 0, now() + ttl),
    ]);
    return json({member: demoMember(employee)}, 200, {'Set-Cookie': cookie(value, ttl)});
  }

  if (!token || path === 'login') return null;
  const digest = await hash(token);
  await ensureDemo(db);
  if (path === 'logout' && req.method === 'POST') {
    await db.prepare('DELETE FROM maker_demo_sessions WHERE token=?').bind(digest).run();
    return json({ok: true}, 200, {'Set-Cookie': cookie('', 0)});
  }
  const session = await db
    .prepare(
      'SELECT s.employee FROM maker_demo_sessions s LEFT JOIN maker_demo_accounts a ON a.employee=s.employee WHERE s.token=? AND s.expires>? AND s.version=COALESCE(a.version,0)',
    )
    .bind(digest, now())
    .first();
  if (path === 'me' && req.method === 'GET')
    return json({member: session ? demoMember(session.employee) : null, ownerVerified: false});
  if (!session) fail('Sesi demo berakhir. Silakan login kembali.', 401);
  if (req.method !== 'GET')
    fail('Aksi ini memakai data produksi dan terkunci pada akun demo.', 403);

  const demo = demoMember(session.employee),
    person = {...demo, name: demo.nickname, status: 'active', ...demo.organization};
  const url = new URL(req.url);
  const day = new Date().toLocaleDateString('en-CA', {timeZone: 'Asia/Jakarta'});
  switch (path) {
    case 'profile/status':
      return json({canBrowse: false, canHR: false});
    case 'hr-desk/notifications':
      return json({rows: []});
    case 'hr-work/state':
      return json({manager: false, villaSender: false, roster: [], assignments: []});
    case 'reports/config':
      return json({
        person,
        divisions: [person.division],
        levels: [person.level],
        canAdmin: false,
        canHR: false,
        canKPI: false,
      });
    case 'reports/people':
      return json({people: [person]});
    case 'reports/dashboard':
      return json({
        date: url.searchParams.get('date') || day,
        members: [{...person, status: 'missing'}],
        counts: {submitted: 0, missing: 1, spv: 0, hr: 0},
      });
    case 'reports/list':
      return json({reports: []});
    case 'reports/progress':
      return json({tasks: []});
    case 'reports/context':
      return json({recent: []});
    case 'maintenance/state':
      return json({policy: null, villas: {}, eligible: false});
    case 'elevate/state':
      return json({
        deadline: '18.00',
        history: [],
        status: 'unavailable',
        title: 'My Bite · Demo',
        opensAt: day + 'T06:00:00+07:00',
        closesAt: day + 'T18:00:00+07:00',
        serverNow: Date.now(),
      });
    case 'elevate/leaderboard':
      return json({rows: []});
    case 'surveys/state':
      return json({forms: [], reports: {}});
    case 'organization/state':
      return json({
        context: demo.organization,
        policy: {departments: [person.division]},
        levelLabels: {staff: 'Tim', intern: 'Intern'},
        people: [person],
        canAssign: false,
      });
    default:
      fail('Menu ini memerlukan akun kerja. Akun demo memakai data simulasi.', 403);
  }
}
