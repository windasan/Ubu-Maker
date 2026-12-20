import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

export const generatedFiles = [
  'components/public/catalog.js',
  'lib/public-pages.json',
  'public/sitemap.xml',
  'public/robots.txt',
];
const before = generatedFiles.map(file => readFileSync(file));
execFileSync(process.execPath, ['scripts/prepare-public.cjs'], {stdio: 'inherit'});
for (const [i, file] of generatedFiles.entries()) {
  assert(before[i].equals(readFileSync(file)), `${file} is stale. Run pnpm prepare:public.`);
}
console.log('PASS generated catalog, pages, sitemap and robots are current');
