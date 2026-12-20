import {createRequire} from 'node:module';
import {readFileSync, readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {getTableConfig} from 'drizzle-orm/sqlite-core';

const require = createRequire(import.meta.url);
const {build} = createRequire(require.resolve('vite/package.json'))('esbuild');
const {Miniflare} = createRequire(require.resolve('wrangler/package.json'))('miniflare');
await build({
  entryPoints: ['db/schema.ts'],
  outfile: '.sites-runtime/schema.mjs',
  bundle: true,
  format: 'esm',
  platform: 'node',
  packages: 'external',
});
const schema = await import('../.sites-runtime/schema.mjs');
const mf = new Miniflare({
  modules: true,
  script: 'export default {fetch(){return new Response("ok")}}',
  compatibilityDate: '2026-05-15',
  d1Databases: ['DB', 'UPGRADE'],
});
const statements = file =>
  readFileSync('drizzle/' + file, 'utf8')
    .split('--> statement-breakpoint')
    .map(s => s.trim())
    .filter(Boolean);
async function apply(db, file) {
  for (const sql of statements(file)) await db.prepare(sql).run();
}
try {
  const db = await mf.getD1Database('DB');
  for (const file of readdirSync('drizzle')
    .filter(f => f.endsWith('.sql'))
    .sort())
    await apply(db, file);
  const actual = (
    await db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name <> '_cf_METADATA'",
      )
      .all()
  ).results;
  const tables = Object.values(schema).map(getTableConfig);
  assert.deepEqual(actual.map(t => t.name).sort(), tables.map(t => t.name).sort());
  for (const table of tables) {
    const columns = (await db.prepare(`PRAGMA table_info("${table.name}")`).all()).results;
    assert.deepEqual(
      columns.map(c => c.name),
      table.columns.map(c => c.name),
      table.name,
    );
    for (const [i, column] of table.columns.entries()) {
      const actual = columns[i];
      assert.equal(actual.type.toLowerCase(), column.getSQLType(), `${table.name}.${column.name}`);
      // Legacy SQLite TEXT PRIMARY KEY permits null; Drizzle models primary
      // keys as required. The migration preserves the original SQLite DDL.
      if (!column.primary)
        assert.equal(!!actual.notnull, column.notNull, `${table.name}.${column.name} nullability`);
      const composite = table.primaryKeys.some(pk => pk.columns.includes(column));
      assert.equal(
        !!actual.pk,
        column.primary || composite,
        `${table.name}.${column.name} primary key`,
      );
    }
    const indexes = (await db.prepare(`PRAGMA index_list("${table.name}")`).all()).results;
    for (const index of table.indexes) {
      const found = indexes.find(i => i.name === index.config.name);
      assert(found, `${table.name}: missing ${index.config.name}`);
      assert.equal(!!found.unique, index.config.unique);
      assert.equal(!!found.partial, !!index.config.where);
    }
  }
  // Upgrade a database that an older handler has already initialized, with
  // real rows present. Reapplying the additive migration must retain them.
  const upgrade = await mf.getD1Database('UPGRADE');
  await apply(upgrade, '0008_runtime_schema.sql');
  await upgrade.prepare("INSERT INTO hr_person_details VALUES ('sentinel','{}')").run();
  await upgrade.prepare("INSERT INTO quiz_oct26_shared VALUES ('sentinel')").run();
  await apply(upgrade, '0008_runtime_schema.sql');
  assert.equal((await upgrade.prepare('SELECT count(*) n FROM hr_person_details').first()).n, 1);
  assert.equal((await upgrade.prepare('SELECT count(*) n FROM quiz_oct26_shared').first()).n, 1);
  assert(
    !/\b(?:DROP|ALTER|DELETE|UPDATE)\b/i.test(
      readFileSync('drizzle/0008_runtime_schema.sql', 'utf8'),
    ),
  );
  console.log(
    `PASS ${tables.length} Drizzle tables, columns, keys/indexes and additive runtime upgrade`,
  );
} finally {
  await mf.dispose();
}
