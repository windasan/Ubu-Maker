import {pbkdf2Sync} from 'node:crypto';
import assert from 'node:assert/strict';
import {candidateAssessment} from '../lib/candidate-assessment.js';
const demoPassword = 'LocalCandidateFixtureOnly-19!';
const demoSalt = 'synthetic-candidate-test-fixture';
const demoHash = pbkdf2Sync(demoPassword, demoSalt, 100000, 32, 'sha256').toString('hex');
const env = {
  CANDIDATE_ACCOUNTS: JSON.stringify([
    {code: 'UVDEMO', name: 'Demo Candidate', demo: true, salt: demoSalt, hash: demoHash},
  ]),
  SESSION_SECRET: 'test-only-secret',
  ASSESSMENT_CLOSES_AT: '2099-01-01',
};
const base = 'https://ubu.team/ubu-maker-to-be';
const req = (path, init = {}) => new Request(base + path, init);
const login = await candidateAssessment(
  req('/login', {
    method: 'POST',
    headers: {Origin: 'https://ubu.team'},
    body: new URLSearchParams({code: 'UVDEMO', password: demoPassword}),
  }),
  env,
);
assert.equal(login.status, 303);
const cookie = login.headers.get('set-cookie').split(';')[0];
const headers = {Cookie: cookie, Origin: 'https://ubu.team'};
const html = await (await candidateAssessment(req('', {headers}), env)).text();
assert(html.includes('MODE DEMO'));
assert(!html.includes('<b>Deadline:'));
const app = await (await candidateAssessment(req('/app.js', {headers}), env)).text();
new Function(app);
assert(app.includes('body:JSON.stringify({demo:true})'));
assert(!app.includes("textContent='Submit final tersimpan"));
const originalFetch = globalThis.fetch;
let network = 0;
globalThis.fetch = () => {
  network++;
  throw Error('No demo network allowed');
};
try {
  for (const body of [{demo: true}, {result: {code: 'UV-01', name: 'Spoof'}, submissionId: 'x'}]) {
    const r = await candidateAssessment(
      req('/submit', {method: 'POST', headers, body: JSON.stringify(body)}),
      env,
    );
    assert.equal(r.status, 200);
    assert.equal((await r.json()).demo, true);
  }
  assert.equal(network, 0);
} finally {
  globalThis.fetch = originalFetch;
}
const denied = await candidateAssessment(
  req('/submit', {method: 'POST', headers: {Origin: 'https://ubu.team'}, body: '{}'}),
  env,
);
assert.equal(denied.status, 401);
console.log(
  'Demo login, UI, no forwarding/storage, spoof isolation and unauthenticated access checks passed.',
);
