import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
const mode = process.argv[2];
if (!['build', 'prepare', 'deploy', 'check'].includes(mode))
  throw new Error('Expected build, prepare, deploy, or check.');
// Public resource identifiers for this standalone Worker; secrets stay in Cloudflare.
const targetDefaults = JSON.parse(
  fs.readFileSync(new URL('../cloudflare.ubu-maker.json', import.meta.url), 'utf8'),
);
const databaseId = process.env.UBU_CF_D1_DATABASE_ID || targetDefaults.UBU_CF_D1_DATABASE_ID;
const databaseName = process.env.UBU_CF_D1_DATABASE_NAME || targetDefaults.UBU_CF_D1_DATABASE_NAME;
const bucketName = process.env.UBU_CF_R2_BUCKET || targetDefaults.UBU_CF_R2_BUCKET;
if (
  !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(databaseId) ||
  databaseId === '00000000-0000-4000-8000-000000000000' ||
  !/^[a-zA-Z0-9_-]{1,63}$/.test(databaseName) ||
  !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucketName) ||
  databaseName === 'site-creator-d1' ||
  bucketName === 'site-creator-r2'
)
  throw new Error(
    'Set UBU_CF_D1_DATABASE_ID, UBU_CF_D1_DATABASE_NAME and UBU_CF_R2_BUCKET for the standalone ubu-maker Worker. Development placeholders cannot be deployed.',
  );
function run(args) {
  const result = spawnSync(process.execPath, args, {cwd: root, stdio: 'inherit'});
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}
if (mode === 'build') run(['scripts/run-framework.mjs', 'build']);
const source = path.join(root, 'dist/server/wrangler.json');
if (!fs.existsSync(source))
  throw new Error('Build Vinext first; dist/server/wrangler.json is missing.');
const config = JSON.parse(fs.readFileSync(source, 'utf8'));
if (config.main !== 'index.js' || config.assets?.directory !== '../client' || !config.no_bundle)
  throw new Error(
    'Expected native Vinext output; OpenNext output cannot use this deployment path.',
  );
config.name = 'ubu-maker';
config.topLevelName = 'ubu-maker';
config.main = path.resolve(path.dirname(source), config.main);
config.assets.directory = path.resolve(path.dirname(source), config.assets.directory);
config.d1_databases = [{binding: 'DB', database_name: databaseName, database_id: databaseId}];
config.r2_buckets = [{binding: 'BUCKET', bucket_name: bucketName}];
config.vars = {UBU_MAKER_ORIGIN: 'https://' + targetDefaults.customDomain};
config.workers_dev = true;
config.preview_urls = false;
if (targetDefaults.customDomain)
  config.routes = [{pattern: targetDefaults.customDomain, custom_domain: true}];
delete config.dev;
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID || targetDefaults.CLOUDFLARE_ACCOUNT_ID;
if (accountId) {
  if (!/^[a-f0-9]{32}$/i.test(accountId)) throw new Error('Invalid CLOUDFLARE_ACCOUNT_ID.');
  config.account_id = accountId;
}
const target = path.join(root, '.sites-runtime/cloudflare-deploy/wrangler.json');
fs.mkdirSync(path.dirname(target), {recursive: true});
fs.writeFileSync(target, JSON.stringify(config, null, 2) + '\n');
if (mode === 'deploy' || mode === 'check') {
  const args = [
    '--import',
    './scripts/sites-env.mjs',
    './node_modules/wrangler/bin/wrangler.js',
    'deploy',
    '--config',
    target,
    '--keep-vars',
  ];
  if (mode === 'check') args.push('--dry-run', '--outdir', '.sites-runtime/cloudflare-dry');
  run(args);
} else console.log('Native Vinext deployment configuration prepared for ubu-maker (DB/BUCKET).');
