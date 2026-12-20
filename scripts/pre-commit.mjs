import {execFileSync} from 'node:child_process';
import {readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';

const generated = [
  'components/public/catalog.js',
  'lib/public-pages.json',
  'public/sitemap.xml',
  'public/robots.txt',
];
const staged = execFileSync('git', ['diff', '--cached', '--name-only', '-z'], {
  encoding: 'utf8',
}).split('\0');
const publicChanged = staged.some(
  file =>
    file.startsWith('components/public/') ||
    file.startsWith('components/styles/') ||
    file.startsWith('scripts/prepare-public') ||
    file === 'scripts/catalog-source.cjs' ||
    file === 'lib/catalog.json' ||
    file === 'lib/blog-posts.json' ||
    generated.includes(file),
);
if (publicChanged) {
  execFileSync(process.execPath, ['scripts/check-generated.mjs'], {stdio: 'inherit'});
  // Also compare the index: a developer may have generated the output but
  // forgotten to stage it, or staged an earlier version.
  for (const file of generated) {
    const index = execFileSync('git', ['show', ':' + file]);
    if (!index.equals(readFileSync(file)))
      throw new Error(`Stage the current generated file: ${file}`);
  }
  // Generate again using only staged sources, so partially staged frontend
  // changes cannot accidentally commit HTML for a different source revision.
  const temporary = mkdtempSync(path.join(tmpdir(), 'ubu-staged-'));
  try {
    const inputs = [
      'scripts/prepare-public.cjs',
      'scripts/catalog-source.cjs',
      'lib/catalog.json',
      'lib/blog-posts.json',
      ...['catalog', 'app', 'portal', 'upgrade', 'compact'].map(
        name => `components/public/${name}.js`,
      ),
    ];
    for (const file of inputs) {
      mkdirSync(path.dirname(path.join(temporary, file)), {recursive: true});
      writeFileSync(path.join(temporary, file), execFileSync('git', ['show', ':' + file]));
    }
    mkdirSync(path.join(temporary, 'public'), {recursive: true});
    execFileSync(process.execPath, ['scripts/prepare-public.cjs'], {
      cwd: temporary,
      stdio: 'ignore',
    });
    for (const file of generated) {
      if (
        !execFileSync('git', ['show', ':' + file]).equals(readFileSync(path.join(temporary, file)))
      ) {
        throw new Error(`Generated output does not match staged sources: ${file}`);
      }
    }
  } finally {
    rmSync(temporary, {recursive: true, force: true});
  }
}
