const sender = 'ubu.maker@gmail.com';
const cc = 'ubuvilla.hrd@gmail.com,ubu.maker@gmail.com';
const origin = 'https://ubu.team';
const endpointPattern = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;
export function hrEmailStatus(env: any) {
  return {
    sender: 'cyborged30s@gmail.com',
    configured:
      endpointPattern.test(env.UBU_HR_EMAIL_APPS_SCRIPT_URL || '') &&
      String(env.UBU_HR_EMAIL_SECRET || '').length >= 32 &&
      ['https://ubu.team', 'https://ubu.team.cryed.cloud'].includes(
        env.UBU_MAKER_ORIGIN || 'https://ubu.team.cryed.cloud',
      ),
  };
}
export function automationStatus(env: any) {
  return {
    provider: 'Google Apps Script',
    owner: sender,
    sender,
    cc,
    configured:
      endpointPattern.test(env.UBU_APPS_SCRIPT_URL || '') &&
      String(env.UBU_AUTOMATION_SECRET || '').length >= 32,
  };
}
function choose<T>(values: T[]): T {
  const size = values.length,
    limit = 256 - (256 % size);
  let byte;
  do {
    byte = crypto.getRandomValues(new Uint8Array(1))[0];
  } while (byte >= limit);
  return values[byte % size];
}
export function recoveryPassword() {
  const word = choose([
    'Villa',
    'Jogja',
    'Ceria',
    'Maju',
    'Bisa',
    'Hebat',
    'Ramah',
    'Damai',
    'Sukses',
    'Okup',
  ]);
  const numbers: Record<number, string[]> = {
    2: ['77', '88', '99', '11', '12', '23'],
    3: ['777', '888', '999', '123', '111'],
    4: ['1777', '1888', '1999', '1123', '7771', '8881'],
  };
  return word + choose(numbers[8 - word.length]);
}
export async function sendRecoveryEmail(
  env: any,
  member: {email: string; nickname: string},
  token: string,
) {
  if (!automationStatus(env).configured) throw Error('Apps Script not configured');
  const payload = JSON.stringify({
    action: 'password-recovery',
    timestamp: Date.now(),
    nonce: crypto.randomUUID(),
    email: member.email,
    nickname: member.nickname,
    password: recoveryPassword(),
    resetUrl: origin + '/ubu-maker#reset=' + token,
  });
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env.UBU_AUTOMATION_SECRET),
    {name: 'HMAC', hash: 'SHA-256'},
    false,
    ['sign'],
  );
  const signature = Array.from(
    new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload))),
    b => b.toString(16).padStart(2, '0'),
  ).join('');
  const response = await fetch(env.UBU_APPS_SCRIPT_URL, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({payload, signature}),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw Error('Email service unavailable');
  const result: any = await response.json();
  if (result.ok !== true || result.sender !== sender) throw Error('Email not confirmed');
}
export async function sendRegistrationEmail(
  env: any,
  member: {nickname: string; employee: string; email: string; jobTitle: string},
) {
  if (!automationStatus(env).configured) throw Error('Apps Script not configured');
  const payload = JSON.stringify({
    action: 'new-registration',
    timestamp: Date.now(),
    nonce: crypto.randomUUID(),
    ...member,
    teamUrl: origin + '/ubu-maker',
  });
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env.UBU_AUTOMATION_SECRET),
    {name: 'HMAC', hash: 'SHA-256'},
    false,
    ['sign'],
  );
  const signature = Array.from(
    new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload))),
    b => b.toString(16).padStart(2, '0'),
  ).join('');
  const response = await fetch(env.UBU_APPS_SCRIPT_URL, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({payload, signature}),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw Error('Email service unavailable');
  const result: any = await response.json();
  if (result.ok !== true || result.sender !== sender) throw Error('Email not confirmed');
}

export async function sendInvitationEmail(
  env: any,
  member: {
    email: string;
    nickname: string;
    employee: string;
    password: string;
    token: string;
    completed?: boolean;
  },
) {
  if (!hrEmailStatus(env).configured) throw Error('HR email Apps Script not configured');
  const hrOrigin = env.UBU_MAKER_ORIGIN || 'https://ubu.team.cryed.cloud';
  if (!['https://ubu.team', 'https://ubu.team.cryed.cloud'].includes(hrOrigin))
    throw Error('HR verification origin not allowed');
  const payload = JSON.stringify({
    action: member.completed ? 'employee-test' : 'employee-invitation',
    timestamp: Date.now(),
    nonce: crypto.randomUUID(),
    email: member.email,
    nickname: member.nickname,
    employee: member.employee,
    password: member.password,
    verifyUrl: hrOrigin + '/ubu-maker#verify=' + member.token,
  });
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env.UBU_HR_EMAIL_SECRET),
    {name: 'HMAC', hash: 'SHA-256'},
    false,
    ['sign'],
  );
  const signature = Array.from(
    new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload))),
    b => b.toString(16).padStart(2, '0'),
  ).join('');
  const response = await fetch(env.UBU_HR_EMAIL_APPS_SCRIPT_URL, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({payload, signature}),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw Error('Email unavailable');
  const result: any = await response.json();
  if (result.ok !== true || result.sender !== hrEmailStatus(env).sender)
    throw Error('HR email not confirmed');
}
