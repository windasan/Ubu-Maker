import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const {build} = createRequire(require.resolve('vite/package.json'))('esbuild');
await build({
  entryPoints: ['lib/api/_observability.ts'],
  outfile: '.sites-runtime/observability.mjs',
  format: 'esm',
  platform: 'node',
});
const {errorDetails} = await import('../.sites-runtime/observability.mjs');
const error = new Error('password=secret reset=token Authorization=Bearer nationalId=123');
error.stack =
  error.message +
  '\n    at handler (file:///worker.js:12:34)\n    at https://evil.test/file.js?token=secret:1:2\n    at secret(argument)';
assert.deepEqual(errorDetails(error), {frames: ['worker.js:12:34']});
assert.deepEqual(errorDetails(null), {frames: []});
console.log('PASS error logs retain source locations and omit messages, tokens and request data');
