// @ts-check
// Shared runtime for every Ubu Maker view.
//
// This module owns the session state, the API client and the DOM helpers that
// used to be copy-pasted into each view file. Views import from here instead
// of reading globals off `window`.

/** @type {import('../../types/frontend').MakerSession} */
export const session = {
  me: null,
  previewKind: '',
  previewLocked: false,
  previewSubmitted: false,
};

/** @param {unknown} value */
export const esc = value =>
  String(value ?? '').replace(
    /[&<>"']/g,
    c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c] || c,
  );

/** @param {string} selector */
export const $ = selector => document.querySelector(selector);

/**
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {string} [text]
 * @param {HTMLElement} [parent]
 */
export const el = (tag, text, parent) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (parent) parent.append(node);
  return node;
};

/** @param {string} message @param {boolean} [error] */
export const status = (message, error = false) => {
  const node = $('#status');
  if (!node) return;
  node.textContent = message;
  node.className = error ? 'message error' : 'message';
};

/** @param {string} name @param {string} label @param {string} [type] @param {string} [attrs] */
export const input = (name, label, type = 'text', attrs = '') =>
  `<label>${label}<input name="${name}" type="${type}" required ${attrs}></label>`;

/** Simulator for the demo account. The shell installs it. */
/** @type {import('../../types/frontend').DemoSimulator | null} */
let demoSimulator = null;
/** @param {import('../../types/frontend').DemoSimulator} fn */
export const setDemoSimulator = fn => {
  demoSimulator = fn;
};

/**
 * @param {string} path
 * @param {import('../../types/frontend').ApiData} [data]
 * @param {{signal?: AbortSignal}} [options]
 * @returns {Promise<import('../../types/frontend').ApiResult>}
 */
export async function api(path, data, options = {}) {
  if (session.previewKind) {
    if (path === 'quiz/start') {
      const sample = await api('quiz/sample');
      return {...sample, locked: session.previewLocked, submitted: session.previewSubmitted};
    }
    if (path === 'quiz/lock') {
      session.previewLocked = true;
      return {};
    }
    if (path === 'quiz/submit') {
      session.previewSubmitted = true;
      return {};
    }
    if (data) throw Error('Mode preview hanya untuk melihat.');
    path = 'preview/' + session.previewKind + '/' + path;
  }
  if (session.me?.demo && path.startsWith('reports/')) {
    const simulated = demoSimulator?.(path, data);
    if (simulated) return simulated;
  }
  let r;
  try {
    r = await fetch('/api/' + path, {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: options.signal,
      ...(data
        ? {
            method: 'POST',
            ...(data instanceof FormData
              ? {body: data}
              : {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)}),
          }
        : {}),
    });
  } catch (cause) {
    throw Object.assign(
      new Error(
        navigator.onLine === false
          ? 'Tidak ada koneksi internet.'
          : 'Koneksi ke UbuMaker belum berhasil.',
      ),
      {kind: 'network', cause},
    );
  }
  let x;
  try {
    x = await r.json();
  } catch (cause) {
    throw Object.assign(
      new Error(
        r.status === 401
          ? 'Sesi Anda sudah berakhir. Silakan masuk kembali.'
          : 'Layanan UbuMaker belum memberi respons yang dapat dibaca.',
      ),
      {kind: 'response', status: r.status, cause},
    );
  }
  if (!r.ok)
    throw Object.assign(new Error(x?.error || 'Terjadi kesalahan pada layanan UbuMaker.'), {
      status: r.status,
    });
  return x;
}

/** @type {Map<string, import('../../types/frontend').View>} */
const views = new Map();
let routing = false;
let currentHash = '';
let navigationGuard = () => true;
let routeCleanup = () => {};
/** @type {((recovery: {kind: string; token: string}) => unknown) | null} */
let recoveryHandler = null;

/** @param {(recovery: {kind: string; token: string}) => unknown} handler */
export function setRecoveryHandler(handler) {
  recoveryHandler = handler;
}

/** @param {string} name @param {import('../../types/frontend').View['render']} render @param {import('../../types/frontend').View['allowed']} [allowed] */
export function registerView(name, render, allowed = () => true) {
  views.set(name, {render, allowed});
}

/** @param {string} name */
export const getView = name => views.get(name);
/** @param {() => boolean} guard */
export const setNavigationGuard = guard => {
  navigationGuard = guard;
};

/** @param {string} hash */
export function resolveRoute(hash) {
  if (/^#(?:verify|reset|activate)=/.test(hash)) return null;
  if (!hash.startsWith('#/')) return {name: 'dashboard', segments: []};
  try {
    const [name = 'dashboard', ...segments] = hash.slice(2).split('/').map(decodeURIComponent);
    return {name: name || 'dashboard', segments};
  } catch {
    return {name: '', segments: []};
  }
}

/** Remove recovery secrets before any network request or route rendering. */
export function consumeRecoveryToken() {
  if (location.hash.startsWith('#/')) return null;
  const params = new URLSearchParams(location.hash.slice(1));
  for (const kind of ['activate', 'verify', 'reset']) {
    const token = params.get(kind);
    if (token) {
      history.replaceState(null, '', location.pathname + location.search);
      return {kind, token};
    }
  }
  return null;
}

export async function renderRoute(guarded = false) {
  if (!routing) return;
  const route = resolveRoute(location.hash);
  if (!route) return;
  const host = $('#content');
  if (!host) return;
  if (!guarded && !navigationGuard()) {
    history.replaceState(null, '', location.pathname + location.search + currentHash);
    return;
  }
  currentHash = location.hash;
  routeCleanup();
  const view = getView(route.name);
  if (!session.me || !view || !view.allowed(session.me)) {
    host.innerHTML = !session.me
      ? '<h3>Silakan masuk kembali</h3><p>Sesi Anda telah berakhir.</p>'
      : !view
        ? '<h3>Halaman tidak ditemukan</h3><p>Pilih menu Ubu Maker untuk melanjutkan.</p>'
        : '<h3>Akses terbatas</h3><p>Akun Anda tidak memiliki akses ke halaman ini.</p>';
    return;
  }
  try {
    await view.render(route.segments);
  } catch (error) {
    status(error instanceof Error ? error.message : 'Halaman belum dapat dimuat.', true);
  }
}

/** @param {string} name @param {string[]} segments */
export function navigate(name, ...segments) {
  const hash = '#/' + [name, ...segments].map(encodeURIComponent).join('/');
  if (location.hash === hash) return renderRoute();
  if (!navigationGuard()) return;
  history.pushState(null, '', location.pathname + location.search + hash);
  return renderRoute(true);
}

/** @param {() => void} [cleanup] */
export function startRouter(cleanup) {
  if (cleanup) routeCleanup = cleanup;
  if (!routing) {
    window.addEventListener('hashchange', onHashChange);
    routing = true;
  }
  return renderRoute();
}

export function stopRouter() {
  routeCleanup();
  window.removeEventListener('hashchange', onHashChange);
  routing = false;
  navigationGuard = () => true;
}

function onHashChange() {
  const recovery = consumeRecoveryToken();
  if (recovery) {
    stopRouter();
    recoveryHandler?.(recovery);
    return;
  }
  void renderRoute();
}

/** @param {import('../../types/frontend').Member | null | undefined} member @param {import('../../types/frontend').Capability} name */
export const can = (member, name) => member?.caps?.includes(name) === true;
