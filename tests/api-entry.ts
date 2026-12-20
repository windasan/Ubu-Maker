import {api} from '../lib/api/_router';
import {env} from 'cloudflare:workers';
const realNow = Date.now;
export default {
  async fetch(request: Request) {
    // Historical quiz tests need a stable clock. This entry is bundled only
    // for isolated tests; the application entry has no clock override.
    const testNow = (env as {TEST_NOW?: string}).TEST_NOW;
    Date.now = testNow ? () => Number(testNow) : realNow;
    return await api(request, new URL(request.url).pathname.replace('/api/', ''));
  },
};
