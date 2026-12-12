import {elevate} from '../lib/elevate';
import {env} from 'cloudflare:workers';
export default {
  async fetch(req: Request) {
    try {
      const user = req.headers.get('x-user');
      if (!user) return new Response('{}', {status: 401});
      const u = {id: user, employee: user === 'owner' ? 'U01002' : 'U10001'};
      return await elevate(
        req,
        new URL(req.url).pathname.slice(1),
        req.method === 'POST' ? await req.json() : {},
        u,
        (env as any).DB,
        user === 'owner',
        Number(req.headers.get('x-now')),
      );
    } catch (e: any) {
      return new Response(JSON.stringify({error: e.message}), {status: e.status || 500});
    }
  },
};
