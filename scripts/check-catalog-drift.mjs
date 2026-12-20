import assert from 'node:assert/strict';
import fs from 'node:fs';
import {catalogSource} from './catalog-source.cjs';

const catalog = JSON.parse(fs.readFileSync('lib/catalog.json', 'utf8'));
assert.equal(
  fs.readFileSync('components/public/catalog.js', 'utf8'),
  catalogSource(catalog),
  'Catalog is stale. Run pnpm prepare:public.',
);
console.log(`PASS catalog generated from ${catalog.length} canonical entries`);
