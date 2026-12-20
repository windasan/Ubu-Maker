import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHmac} from 'node:crypto';
const req = createRequire(import.meta.url);
const {build} = createRequire(req.resolve('vite/package.json'))('esbuild');
await build({
  entryPoints: ['lib/team-automation.ts'],
  outfile: '.sites-runtime/team-automation.mjs',
  bundle: true,
  format: 'esm',
  platform: 'node',
});
const {
  automationStatus,
  hrEmailStatus,
  recoveryPassword,
  sendRecoveryEmail,
  sendRegistrationEmail,
  sendInvitationEmail,
} = await import('../.sites-runtime/team-automation.mjs');
for (let i = 0; i < 1000; i++)
  assert.match(recoveryPassword(), /^(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])[A-Za-z0-9]{8}$/);
assert.equal(automationStatus({}).configured, false);
assert.equal(
  automationStatus({
    UBU_APPS_SCRIPT_URL: 'https://evil.test/exec',
    UBU_AUTOMATION_SECRET: 'x'.repeat(32),
  }).configured,
  false,
);
const config = {
  UBU_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/test/exec',
  UBU_AUTOMATION_SECRET: 'test-only-secret-12345678901234567890',
  UBU_HR_EMAIL_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/hr-test/exec',
  UBU_HR_EMAIL_SECRET: 'separate-hr-only-secret-12345678901234567890',
};
assert.equal(
  hrEmailStatus({
    UBU_APPS_SCRIPT_URL: config.UBU_APPS_SCRIPT_URL,
    UBU_AUTOMATION_SECRET: config.UBU_AUTOMATION_SECRET,
  }).configured,
  false,
);
let sent = [],
  cache = new Map(),
  locked = false,
  owner = 'ubu.maker@gmail.com';
const context = {
  console,
  Session: {getEffectiveUser: () => ({getEmail: () => owner})},
  PropertiesService: {
    getScriptProperties: () => ({getProperty: () => config.UBU_AUTOMATION_SECRET}),
  },
  Utilities: {
    Charset: {UTF_8: 'UTF-8'},
    computeHmacSha256Signature: (p, k) => [...createHmac('sha256', k).update(p).digest()],
  },
  CacheService: {getScriptCache: () => ({get: k => cache.get(k), put: (k, v) => cache.set(k, v)})},
  LockService: {
    getScriptLock: () => ({
      waitLock: () => {
        locked = true;
      },
      releaseLock: () => {
        locked = false;
      },
    }),
  },
  MailApp: {getRemainingDailyQuota: () => 100, sendEmail: x => sent.push(x)},
  ContentService: {
    MimeType: {JSON: 'json'},
    createTextOutput: text => ({setMimeType: () => JSON.parse(text)}),
  },
};
vm.createContext(context);
vm.runInContext(fs.readFileSync('public/automation/ubu-team.gs', 'utf8'), context);
const hrContext = {
  ...context,
  Session: {getEffectiveUser: () => ({getEmail: () => 'cyborged30s@gmail.com'})},
  PropertiesService: {getScriptProperties: () => ({getProperty: () => config.UBU_HR_EMAIL_SECRET})},
};
vm.createContext(hrContext);
vm.runInContext(fs.readFileSync('public/automation/ubu-hr-email.gs', 'utf8'), hrContext);
let envelope;
const originalFetch = globalThis.fetch;
try {
  globalThis.fetch = async (url, options) => {
    assert([config.UBU_APPS_SCRIPT_URL, config.UBU_HR_EMAIL_APPS_SCRIPT_URL].includes(url));
    envelope = JSON.parse(options.body);
    const result = (url === config.UBU_HR_EMAIL_APPS_SCRIPT_URL ? hrContext : context).doPost({
      postData: {contents: options.body},
    });
    return new Response(JSON.stringify(result));
  };
  await sendRecoveryEmail(
    config,
    {email: 'registered@example.test', nickname: 'Test'},
    'a'.repeat(64),
  );
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'registered@example.test');
  assert.equal(sent[0].cc, 'ubuvilla.hrd@gmail.com,ubu.maker@gmail.com');
  assert(sent[0].body.includes('#reset=' + 'a'.repeat(64)));
  assert.equal(locked, false);
  assert.equal(context.doPost({postData: {contents: JSON.stringify(envelope)}}).ok, false);
  assert.equal(sent.length, 1);
  assert.equal(
    context.doPost({postData: {contents: JSON.stringify({...envelope, signature: '0'.repeat(64)})}})
      .ok,
    false,
  );
  const sign = data => {
    const payload = JSON.stringify(data);
    return {
      postData: {
        contents: JSON.stringify({
          payload,
          signature: createHmac('sha256', config.UBU_AUTOMATION_SECRET)
            .update(payload)
            .digest('hex'),
        }),
      },
    };
  };
  const data = JSON.parse(envelope.payload);
  assert.equal(
    context.doPost(sign({...data, timestamp: Date.now() - 360000, nonce: crypto.randomUUID()})).ok,
    false,
  );
  assert.equal(
    context.doPost(
      sign({...data, email: 'x@example.test,y@example.test', nonce: crypto.randomUUID()}),
    ).ok,
    false,
  );
  assert.equal(
    context.doPost(sign({...data, resetUrl: 'https://evil.test/', nonce: crypto.randomUUID()})).ok,
    false,
  );
  owner = 'other@gmail.com';
  assert.equal(context.doPost(sign({...data, nonce: crypto.randomUUID()})).ok, false);
  assert.equal(sent.length, 1);
  owner = 'ubu.maker@gmail.com';
  await sendRegistrationEmail(config, {
    nickname: 'New member',
    employee: 'TEST-99',
    email: 'new@example.test',
    jobTitle: 'Operations',
  });
  assert.equal(sent.length, 2);
  assert.equal(sent[1].to, 'ubuvilla.hrd@gmail.com');
  assert(sent[1].body.includes('TEST-99'));
  assert(!sent[1].body.includes(data.password));
  await sendInvitationEmail(config, {
    email: 'pilot@example.test',
    nickname: 'Pilot',
    employee: 'U01034',
    password: 'Villa777',
    token: 'b'.repeat(64),
  });
  assert.equal(sent.length, 3);
  assert.equal(sent[2].to, 'pilot@example.test');
  assert(sent[2].body.includes('#verify=' + 'b'.repeat(64)));
  assert(sent[2].body.includes('24 jam'));
  assert(sent[2].body.includes('Villa777'));
  assert(sent[2].body.includes('https://ubu.team.cryed.cloud/ubu-maker#verify='));
  assert.equal(sent[2].replyTo, 'cyborged30s@gmail.com');
  assert.equal(
    hrContext.doPost({postData: {contents: JSON.stringify(envelope)}}).ok,
    true,
    'HR retry acknowledges an already sent nonce without duplicate mail',
  );
  assert.equal(sent.length, 3);
  const hrPayload = JSON.parse(envelope.payload);
  const signedHr = data => {
    const payload = JSON.stringify(data);
    return {
      postData: {
        contents: JSON.stringify({
          payload,
          signature: createHmac('sha256', config.UBU_HR_EMAIL_SECRET).update(payload).digest('hex'),
        }),
      },
    };
  };
  assert.equal(
    hrContext.doPost(
      signedHr({
        ...hrPayload,
        verifyUrl: 'https://evil.test/ubu-maker#verify=' + 'b'.repeat(64),
        nonce: crypto.randomUUID(),
      }),
    ).ok,
    false,
  );
  assert.equal(
    hrContext.doPost(
      signedHr({...hrPayload, action: 'password-recovery', nonce: crypto.randomUUID()}),
    ).ok,
    false,
  );
  hrContext.Session = {getEffectiveUser: () => ({getEmail: () => 'ubu.maker@gmail.com'})};
  assert.equal(hrContext.doPost(signedHr({...hrPayload, nonce: crypto.randomUUID()})).ok, false);
  assert.equal(sent.length, 3);
  globalThis.fetch = async () => new Response(JSON.stringify({ok: false}));
  await assert.rejects(() =>
    sendRecoveryEmail(config, {email: 'registered@example.test', nickname: 'Test'}, 'a'.repeat(64)),
  );
  console.log(
    'PASS: 8-character passwords, signed webhook, correct recipient and CC, sender account guard, replay/expiry/tampering checks, no false delivery success',
  );
} finally {
  globalThis.fetch = originalFetch;
}
