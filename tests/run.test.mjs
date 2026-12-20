import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// Legacy suites bundle to shared paths. Run each in a separate process and in
// sequence so Workers, D1 fixtures and environment settings stay isolated.
const unit = new Set([
  'api-routes.mjs',
  'public-routing.mjs',
  'observability.mjs',
  'candidate-demo.mjs',
  'recruitment-email.mjs',
  'staff-groups.mjs',
  'team-automation.mjs',
  'service-worker.mjs',
  'maker-frontend.mjs',
  'frontend-types.mjs',
  'attendance-script.mjs',
]);
const group = process.env.TEST_GROUP;
for (const file of readdirSync(new URL('.', import.meta.url)).sort()) {
  if (!file.endsWith('.mjs') || file.endsWith('.test.mjs') || file === 'build.mjs') continue;
  if (group === 'unit' && !unit.has(file)) continue;
  if (group === 'integration' && unit.has(file)) continue;
  test(file, {timeout: 180_000}, () => {
    const result = spawnSync(process.execPath, [fileURLToPath(new URL(file, import.meta.url))], {
      encoding: 'utf8',
      timeout: 170_000,
      env: {...process.env, CLOUDFLARE_CF_FETCH_ENABLED: 'false', WRANGLER_SEND_METRICS: 'false'},
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stdout + result.stderr);
  });
}
