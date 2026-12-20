import {spawnSync} from 'node:child_process';
const group = process.argv[2] || 'all';
if (!['all', 'unit', 'integration'].includes(group)) throw new Error('Unknown test group');
const result = spawnSync(
  process.execPath,
  ['--test', '--test-concurrency=1', 'tests/run.test.mjs'],
  {
    stdio: 'inherit',
    env: {...process.env, TEST_GROUP: group},
  },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
