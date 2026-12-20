import {candidateAssessment} from '../../lib/candidate-assessment';
import pages from '../../lib/public-pages.json';
import catalog from '../../lib/catalog.json';
import maker from '../../public/maker.html?raw';
import {env} from 'cloudflare:workers';
import {publicError} from '../../lib/public-response';
import {errorDetails} from '../../lib/api/_observability';
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  try {
    return await publicPage(req);
  } catch (error) {
    const requestId = crypto.randomUUID();
    console.error(JSON.stringify({requestId, route: 'public', ...errorDetails(error)}));
    return publicError(500, false, requestId);
  }
}

async function publicPage(req: Request) {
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
  if (!page) return publicError(404);
  const inactive = new Set<string>();
  if (!privatePage) {
    const rows = await (env as any).DB.prepare('SELECT id FROM reviews WHERE status=?')
      .bind('inactive')
      .all();
    for (const row of rows.results) {
      inactive.add(row.id);
      const p = catalog.find(p => p.id === row.id);
      if (!p) continue;
      if (path === p.path) return publicError(404, true);
    }
  }
  if (!privatePage)
    page = page.replace(
      /(<meta name="apple-mobile-web-app-title" content=")[^"]*/g,
      '$1Ubu Makers',
    );
  const response = new Response(page, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': privatePage ? 'private, no-store' : 'public, max-age=60',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Robots-Tag': privatePage ? 'noindex, nofollow' : 'index, follow',
    },
  });
  if (privatePage || !inactive.size) return response;
  return new HTMLRewriter()
    .on('[data-villa-id]', {
      element(element) {
        if (inactive.has(element.getAttribute('data-villa-id') || '')) element.remove();
      },
    })
    .transform(response);
}

export async function POST(req: Request) {
  if (new URL(req.url).pathname.startsWith('/ubu-maker-to-be/'))
    return candidateAssessment(req, env);
  return new Response('Not found', {status: 404});
}
