import {candidateAssessment} from '../../lib/candidate-assessment';
import pages from '../../lib/public-pages.json';
import catalog from '../../lib/catalog.json';
import maker from '../../public/maker.html?raw';
import {env} from 'cloudflare:workers';
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const url = new URL(req.url),
    path = url.pathname;
  if (path === '/ubu-maker-to-be' || path.startsWith('/ubu-maker-to-be/'))
    return candidateAssessment(req, env);
  if (
    [
      'ubu-team.kunto2010.chatgpt.site',
      'ubu-hospitality-meeting-concept.kunto2010.chatgpt.site',
    ].includes(url.hostname)
  ) {
    url.protocol = 'https:';
    url.host = 'ubu.team';
    return Response.redirect(url, 308);
  }
  if (path.startsWith('/villa/')) {
    const p = catalog.find(p => p.id === path.slice(7));
    if (p) return Response.redirect(new URL(p.path + url.search, url.origin), 301);
  }
  if (path.length > 1 && path.endsWith('/'))
    return Response.redirect(new URL(path.slice(0, -1) + url.search, url.origin), 301);
  const privatePage = path === '/ubu-maker';
  let page = privatePage ? maker : (pages as Record<string, string>)[path];
  if (!page) return new Response('Not found', {status: 404});
  if (!privatePage) {
    const rows = await (env as any).DB.prepare('SELECT id FROM reviews WHERE status=?')
      .bind('inactive')
      .all();
    for (const row of rows.results) {
      const p = catalog.find(p => p.id === row.id);
      if (!p) continue;
      if (path === p.path)
        return new Response('Villa tidak tersedia. Hubungi Ubu untuk pilihan lain.', {
          status: 404,
          headers: {'X-Robots-Tag': 'noindex', 'Content-Type': 'text/plain; charset=utf-8'},
        });
      const escaped = p.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      page = page.replace(
        new RegExp('<article class="card"><a href="' + escaped + '">[\\s\\S]*?</article>', 'g'),
        '',
      );
    }
  }
  if (!privatePage)
    page = page.replace(
      /(<meta name="apple-mobile-web-app-title" content=")[^"]*/g,
      '$1Ubu Makers',
    );
  return new Response(page, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': privatePage ? 'private, no-store' : 'public, max-age=60',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Robots-Tag': privatePage ? 'noindex, nofollow' : 'index, follow',
    },
  });
}

export async function POST(req: Request) {
  if (new URL(req.url).pathname.startsWith('/ubu-maker-to-be/'))
    return candidateAssessment(req, env);
  return new Response('Not found', {status: 404});
}
