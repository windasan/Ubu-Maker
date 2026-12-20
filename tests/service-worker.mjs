import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const handlers = {},
  cached = [],
  writes = [],
  matches = [];
const context = {
  URL,
  self: {
    location: {origin: 'https://ubu.test'},
    addEventListener: (name, fn) => {
      handlers[name] = fn;
    },
    skipWaiting() {},
  },
  caches: {
    open: async () => ({
      addAll: async urls => {
        cached.push(...urls);
      },
      put: (...args) => {
        writes.push(args);
      },
    }),
    match: async request => {
      matches.push(request);
      return 'offline';
    },
  },
  fetch: async () => 'network',
};
vm.runInNewContext(readFileSync('public/sw.js', 'utf8'), context);
let installed;
handlers.install({
  waitUntil: promise => {
    installed = promise;
  },
});
await installed;
assert.deepEqual(cached, [
  '/offline.html',
  '/icons/makers-192.png',
  '/icons/makers-512.png',
  '/icons/makers-180.png',
]);
function fetchEvent(path, method = 'GET', mode = 'navigate') {
  let response;
  handlers.fetch({
    request: {url: new URL(path, 'https://ubu.test').href, method, mode},
    respondWith: value => {
      response = value;
    },
  });
  return response;
}
for (const path of [
  '/api/me',
  '/api/profile/view',
  '/api/media/id/photo',
  '/ubu-maker',
  '/ubu-maker#reset=sentinel',
  '/signin-with-chatgpt',
  '/callback',
]) {
  assert.equal(fetchEvent(path), undefined, path + ' must bypass service worker interception');
}
assert.equal(fetchEvent('/villas', 'POST'), undefined);
assert.equal(fetchEvent('https://other.test/icon.png'), undefined);
assert.equal(await fetchEvent('/villas'), 'network');
assert.equal(await fetchEvent('/icons/makers-192.png', 'GET', 'cors'), 'offline');
assert.equal(matches.length, 1);
assert.equal(writes.length, 0);
context.fetch = async () => {
  throw new Error('offline');
};
assert.equal(await fetchEvent('/villas'), 'offline');
assert.equal(matches.at(-1), '/offline.html');
console.log('PASS service worker caches only offline shell/icons and bypasses account/API traffic');
