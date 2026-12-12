import fs from 'node:fs';
import path from 'node:path';
import type {Plugin} from 'vite';

// Frontend sources live outside public/ so that public/ only holds assets.
// They must keep answering at their current root URLs (/app.js, /maker.css, ...)
// because the prerendered pages, the service worker and the cache-busting
// query strings all reference them by path.
const GROUPS = ['public', 'maker', 'styles'];
const SERVABLE = /\.(js|css)$/;

const contentType = (name: string) =>
  name.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8';

export function frontendAssets(): Plugin {
  let root = process.cwd();
  let clientOutDir = '';

  const sources = () => {
    const found = new Map<string, string>();
    for (const group of GROUPS) {
      const dir = path.join(root, 'components', group);
      if (!fs.existsSync(dir)) continue;
      for (const name of fs.readdirSync(dir)) {
        if (!SERVABLE.test(name)) continue;
        found.set('/' + name, path.join(dir, name));
      }
    }
    return found;
  };

  return {
    name: 'ubu:frontend-assets',
    configResolved(config) {
      root = config.root;
      clientOutDir = path.resolve(root, config.environments.client.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url || '').split('?')[0];
        const file = sources().get(url);
        if (!file || !fs.existsSync(file)) return next();
        res.setHeader('Content-Type', contentType(url));
        res.setHeader('Cache-Control', 'no-cache');
        res.end(fs.readFileSync(file));
      });
    },
    writeBundle() {
      if (this.environment.name !== 'client') return;
      for (const [url, file] of sources()) {
        const target = path.join(clientOutDir, url.replace(/^\//, ''));
        fs.mkdirSync(path.dirname(target), {recursive: true});
        fs.copyFileSync(file, target);
      }
    },
  };
}
