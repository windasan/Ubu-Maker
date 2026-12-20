import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const req = createRequire(import.meta.url);
const {build} = createRequire(req.resolve('vite/package.json'))('esbuild');

// The route table is pure, but it lives behind the workers binding. Bundle it
// with a stub so the table can be checked without a runtime.
const stub = {
  name: 'cloudflare-workers-stub',
  setup(build) {
    build.onResolve({filter: /^cloudflare:workers$/}, args => ({
      path: args.path,
      namespace: 'stub',
    }));
    build.onLoad({filter: /.*/, namespace: 'stub'}, () => ({
      contents: 'export const env = {};',
      loader: 'js',
    }));
  },
};

fs.mkdirSync('.sites-runtime', {recursive: true});
await build({
  entryPoints: ['lib/api/_router.ts'],
  outfile: '.sites-runtime/api-routes-test.mjs',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  plugins: [stub],
});
const {resolve, EARLY_ROUTES, ROUTES, NO_GATE} =
  await import('../.sites-runtime/api-routes-test.mjs');

const key = route => [route.prefix ?? route.path, route.method ?? 'ANY'].join(' ');

/**
 * Every route, in dispatch order, with the path and method that reach it and
 * the key of the route that must answer.
 */
const expected = [
  ['web-ai-assessment/applicant', 'POST', 'web-ai-assessment/ ANY'],
  ['owner-review/list', 'GET', 'owner-review/ ANY'],
  ['maintenance/list', 'GET', 'maintenance/ ANY'],
  ['creative/board', 'GET', 'creative/ ANY'],
  ['hr-desk/board', 'GET', 'hr-desk/ ANY'],
  ['hiring/positions', 'GET', 'hiring/ ANY'],
  ['staff-transition/list', 'GET', 'staff-transition/ ANY'],
  ['hr-work/dashboard', 'GET', 'hr-work/ ANY'],
  ['onboarding/list', 'GET', 'onboarding/ ANY'],
  ['attendance/state', 'GET', 'attendance/ ANY'],
  ['preview/hr/me', 'GET', 'preview/ GET'],
  ['notifications/subscribe', 'POST', 'notifications/subscribe ANY'],
  ['elevate/push', 'POST', 'elevate/push ANY'],
  ['elevate/list', 'GET', 'elevate/ ANY'],
  ['employee-card/me', 'GET', 'employee-card/ ANY'],
  ['surveys/list', 'GET', 'surveys/ ANY'],
  ['organization/state', 'GET', 'organization/state ANY'],
  ['chief/list', 'GET', 'chief/ ANY'],
  ['quiz/list', 'GET', 'quiz/ ANY'],
  ['preferred-name', 'POST', 'preferred-name POST'],
  ['home-visits', 'POST', 'home-visits POST'],
  ['profile/status', 'GET', 'profile/ ANY'],
  ['activity-log', 'GET', 'activity-log GET'],
  ['reports/list', 'GET', 'reports/ ANY'],
  ['recruitment/list', 'GET', 'recruitment/ ANY'],
  ['automation/status', 'GET', 'automation/status GET'],
  ['automation/retry', 'POST', 'automation/retry POST'],
  ['password/forgot', 'POST', 'password/forgot POST'],
  ['nicknames', 'GET', 'nicknames GET'],
  ['me', 'GET', 'me GET'],
  ['register', 'POST', 'register POST'],
  ['profile', 'POST', 'profile POST'],
  ['media/abc/photo', 'GET', 'media/ GET'],
  ['media', 'POST', 'media POST'],
  ['login', 'POST', 'login POST'],
  ['password/change', 'POST', 'password/change POST'],
  ['logout', 'POST', 'logout POST'],
  ['reset', 'POST', 'reset POST'],
  ['employees', 'GET', 'employees GET'],
  ['employees/access', 'POST', 'employees/access POST'],
  ['team', 'GET', 'team GET'],
  ['team/update', 'POST', 'team/update POST'],
  ['team/reset', 'POST', 'team/reset POST'],
  ['owner/reset', 'POST', 'owner/reset POST'],
  ['catalog', 'GET', 'catalog GET'],
  ['catalog', 'POST', 'catalog POST'],
  ['chat', 'POST', 'chat POST'],
];

for (const [path, method, wanted] of expected) {
  const hit = resolve(path, method);
  assert.ok(hit, `${method} ${path} must match a route`);
  assert.equal(key(hit.route), wanted, `${method} ${path} must reach ${wanted}`);
}

// The table order is the dispatch order.
assert.deepEqual(
  [...EARLY_ROUTES, ...ROUTES].map(key),
  expected.map(([, , wanted]) => wanted),
  'the route table order is the dispatch order',
);

// A method that a route does not accept must not match it.
assert.equal(resolve('catalog', 'PUT'), null, 'an unknown method must not match');
assert.equal(resolve('me', 'POST'), null, 'me only answers GET');
assert.equal(resolve('unknown/path', 'GET'), null, 'an unknown path must not match');
assert.equal(resolve('profile', 'GET'), null, 'profile only answers POST');

// The gate whitelist is the contract for members who are still onboarding.
assert.deepEqual(
  [...NO_GATE].sort(),
  [
    'catalog',
    'chat',
    'login',
    'logout',
    'me',
    'nicknames',
    'owner/reset',
    'password/change',
    'password/forgot',
    'profile',
    'register',
    'reset',
  ],
  'the paths that skip the onboarding gate',
);

// The routes that answer before the gate.
assert.deepEqual(
  EARLY_ROUTES.map(r => r.prefix),
  [
    'web-ai-assessment/',
    'owner-review/',
    'maintenance/',
    'creative/',
    'hr-desk/',
    'hiring/',
    'staff-transition/',
    'hr-work/',
    'onboarding/',
  ],
  'the routes that answer before the onboarding gate',
);

console.log('api routes: ' + expected.length + ' routes resolved as expected');
