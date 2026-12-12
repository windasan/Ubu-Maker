import {api} from '../../../lib/ubu-api';
export const dynamic = 'force-dynamic';
export function GET(req: Request) {
  return api(req, new URL(req.url).pathname.replace('/api/', ''));
}
export function POST(req: Request) {
  return api(req, new URL(req.url).pathname.replace('/api/', ''));
}
