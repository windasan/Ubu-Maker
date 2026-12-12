import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
const secret = 'test-automation-secret-32-characters-minimum';
const props = new Map([['UBU_AUTOMATION_SECRET', secret]]),
  sent = [];
const context = {
  console,
  Date,
  JSON,
  Number,
  Set,
  Session: {getEffectiveUser: () => ({getEmail: () => 'ubu.maker@gmail.com'})},
  LockService: {getScriptLock: () => ({waitLock() {}, releaseLock() {}})},
  PropertiesService: {
    getScriptProperties: () => ({
      getProperty: k => props.get(k),
      setProperty: (k, v) => props.set(k, v),
    }),
  },
  MailApp: {getRemainingDailyQuota: () => 100, sendEmail: x => sent.push(x)},
  Utilities: {
    Charset: {UTF_8: 'UTF-8'},
    computeHmacSha256Signature: (text, key) =>
      Array.from(createHmac('sha256', key).update(text).digest()),
    formatDate: d => d.toISOString(),
    newBlob: (s, t, n) => ({content: s, type: t, name: n}),
  },
  ContentService: {
    MimeType: {JSON: 'json'},
    createTextOutput: s => ({setMimeType: () => JSON.parse(s)}),
  },
};
vm.createContext(context);
vm.runInContext(fs.readFileSync('public/automation/ubu-team.gs', 'utf8'), context);
const data = {
  action: 'recruitment-result',
  timestamp: Date.now(),
  nonce: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
  submissionId: 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',
  code: 'UV-01',
  name: 'Test candidate',
  recipients: ['one@example.test', 'two@example.test', 'three@example.test', 'four@example.test'],
  submittedAt: new Date().toISOString(),
  penalty: 5,
  result: {answer: 'Test only'},
  dashboardUrl: 'https://ubu.team/ubu-maker#recruitment',
};
const invoke = (v, bad = false) => {
  const payload = JSON.stringify(v);
  return context.doPost({
    postData: {
      contents: JSON.stringify({
        payload,
        signature: bad
          ? '0'.repeat(64)
          : createHmac('sha256', secret).update(payload).digest('hex'),
      }),
    },
  });
};
assert.equal(invoke(data, true).ok, false);
assert.equal(sent.length, 0);
assert.equal(invoke(data).ok, true);
assert.equal(sent.length, 1);
assert.equal(sent[0].to.split(',').length, 4);
assert.equal(sent[0].attachments[0].type, 'application/json');
assert(sent[0].body.includes('5 poin'));
assert.equal(invoke({...data, nonce: 'cccccccc-cccc-4ccc-cccc-cccccccccccc'}).ok, true);
assert.equal(sent.length, 1);
assert.equal(invoke({...data, recipients: ['one@example.test']}).ok, false);
assert.equal(invoke({...data, timestamp: Date.now() - 600000}).ok, false);
console.log(
  '10 email checks passed: signed payload, four recipients, attachment, penalty, deduplication and expired/invalid requests. No actual email sent.',
);
