import {createRequire} from 'node:module';
import vm from 'node:vm';
import path from 'node:path';
const require = createRequire(import.meta.url);
const {build} = createRequire(require.resolve('vite/package.json'))('esbuild');

// Bundle the real module graph, including cycles, into an isolated browser scope.
// The application itself is served as native ESM; this adapter is only for tests.
export async function loadMakerModules(names, context) {
  const contents = names
    .map(
      (name, i) => `import * as m${i} from ${JSON.stringify('./' + name + '.js')}; export {m${i}};`,
    )
    .join('\n');
  const result = await build({
    stdin: {contents, resolveDir: path.resolve('components/maker')},
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'MakerModules',
    external: ['/vendor/*'],
  });
  vm.runInContext(result.outputFiles[0].text, context);
  return Object.fromEntries(names.map((name, i) => [name, context.MakerModules['m' + i]]));
}
