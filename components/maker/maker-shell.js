import {esc, navigate} from './core.js';
import {makerIcon} from './maker-icons.js';

const nav = [
  ['home', 'Beranda', 'home', 'dashboard'],
  ['tasks', 'Tugas', 'tasks', 'daily'],
  ['workspace', 'Ruang Kerja', 'grid', 'workspace'],
  ['notifications', 'Notifikasi', 'bell', 'notifications'],
  ['account', 'My Profile', 'user', 'profile'],
];
const quick = [
  ['attendance', 'Presensi', 'attendance', 'attendance'],
  ['daily', 'Laporan Harian', 'report', 'daily'],
  ['ubu-elevate', 'My Bite', 'heart', 'elevate'],
  ['oct-quiz', 'Kuis & Survei', 'award', 'quiz'],
  ['hr-desk', 'Data HR', 'team', 'hr-desk'],
  ['hr-work', 'Pegawai & Audit', 'team', 'hr-work'],
  ['creative-board', 'Studio Kreatif', 'grid', 'creative'],
];
const routeNames = {
  dashboard: 'Beranda',
  daily: 'Tugas · Daily Report',
  workspace: 'Ruang Kerja',
  notifications: 'Notifikasi',
  profile: 'My Profile',
  attendance: 'Presensi',
  organization: 'Struktur & Akses',
  maintenance: 'Maintenance & Renovasi',
  elevate: 'My Bite',
  quiz: 'Kuis & Survei',
  'hr-work': 'Pegawai & Audit',
  'hr-desk': 'Data HR',
  hiring: 'Rekrutmen',
  creative: 'Studio Kreatif',
  password: 'Ganti password',
  team: 'Tim & HR',
  catalog: 'Review Villa',
  automation: 'Otomasi',
  onboarding: 'Verifikasi Pegawai',
  'hr-profiles': 'Profil HR',
  'activity-log': 'Log Aktivitas',
};
const read = key => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Storage may be disabled. */
  }
};
let cleanup = () => {};

export function unmountMakerShell() {
  cleanup();
  cleanup = () => {};
  document.querySelector('.maker-sidebar')?.remove();
  document.body.classList.remove('maker-session', 'maker-home-view', 'maker-rail');
}

export function syncMakerShell() {
  if (!document.body.classList.contains('maker-session')) return;
  let route = 'dashboard';
  try {
    if (location.hash.startsWith('#/'))
      route = decodeURIComponent(location.hash.slice(2).split('/')[0]);
  } catch {
    route = '';
  }
  const section =
    {
      dashboard: 'home',
      daily: 'tasks',
      profile: 'account',
      password: 'account',
      notifications: 'notifications',
      attendance: 'home',
      maintenance: 'home',
    }[route] || 'workspace';
  document.body.classList.toggle('maker-home-view', route === 'dashboard');
  document
    .querySelector('[data-maker-breadcrumb]')
    ?.replaceChildren(document.createTextNode(routeNames[route] || 'Ruang Kerja'));
  for (const b of document.querySelectorAll('[data-maker-section]'))
    b.setAttribute('aria-current', b.dataset.makerSection === section ? 'page' : 'false');
  for (const b of document.querySelectorAll('[data-quick-route]'))
    b.setAttribute('aria-current', b.dataset.quickRoute === route ? 'page' : 'false');
}

function decorateHero(hero) {
  hero.insertAdjacentHTML(
    'afterbegin',
    `<div class="maker-landscape" aria-hidden="true"><div data-parallax="0" class="maker-sky"></div><div data-parallax="1" class="maker-dot-grid"></div><div data-parallax="2" class="maker-mandala"><img src="/icons/icon-512.png" alt="" width="512" height="512"></div><svg data-parallax="3" class="maker-hills" viewBox="0 0 1000 120" preserveAspectRatio="none"><path d="M0 74C180 14 290 112 480 62S800 14 1000 56V120H0Z" fill="#0B5054" fill-opacity=".65"/><path d="M0 99C190 46 360 120 600 75S850 77 1000 72V120H0Z" fill="#043A39" fill-opacity=".5"/></svg><svg data-parallax="4" class="maker-villa" viewBox="0 0 1000 120" preserveAspectRatio="xMaxYMax meet"><path d="M742 120V78H918V120Z" fill="#043A39"/><path d="M710 80L786 49L808 24H852L875 49L950 80Z" fill="#032726"/><path d="M738 73L797 49H864L924 73" fill="none" stroke="#D9A75A" stroke-opacity=".45" stroke-width="2"/><path d="M808 24L830 9L852 24" fill="#032726"/><path d="M777 120V82M884 120V82" stroke="#D9A75A" stroke-opacity=".35" stroke-width="3"/><path d="M809 120V91a19 19 0 0 1 38 0v29" fill="#D9A75A" fill-opacity=".55"/><rect x="765" y="91" width="17" height="16" rx="2" fill="#F3D392" fill-opacity=".55"/><rect x="874" y="91" width="17" height="16" rx="2" fill="#F3D392" fill-opacity=".55"/></svg><div data-parallax="5" class="maker-gold-particles">${[12, 24, 38, 54, 69, 78, 89, 94].map((x, i) => `<i style="--px:${x}%;--py:${18 + ((i * 19) % 61)}%;--delay:${i * 0.6}s"></i>`).join('')}</div></div>`,
  );
  const copy = hero.querySelector('.maker-hero-text');
  copy.insertAdjacentHTML(
    'afterbegin',
    '<div class="maker-hero-eyebrow"><span>UBU MAKERS</span><span class="maker-mood-chip" data-mood-chip>Semangat pagi</span></div>',
  );
  hero.querySelector('#logout').setAttribute('aria-label', 'Keluar dari akun Ubu Maker');
}

function motion(hero, signal) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const layers = [...hero.querySelectorAll('[data-parallax]')];
  let frame = 0,
    x = 0,
    y = 0,
    scroll = 0,
    tx = 0,
    ty = 0,
    targetScroll = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };
  const tick = () => {
    frame = 0;
    if (
      reduced.matches ||
      document.hidden ||
      !hero.isConnected ||
      !document.body.classList.contains('maker-home-view')
    )
      return;
    x += (tx - x) * 0.1;
    y += (ty - y) * 0.1;
    scroll += (targetScroll - scroll) * 0.14;
    const depth = [0.12, 0.24, 0.34, 0.48, 0.68, -0.18];
    layers.forEach((el, i) => {
      el.style.transform = `translate3d(${x * [-8, -12, -18, -10, -16, 24][i]}px,${scroll * depth[i] + y * [-5, -8, -4, -2, -3, 12][i]}px,0)${i === 2 ? ` rotate(${scroll * 0.14}deg)` : ''}`;
    });
    if (Math.abs(tx - x) + Math.abs(ty - y) + Math.abs(targetScroll - scroll) > 0.05)
      frame = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (!frame && !reduced.matches && !document.hidden) frame = requestAnimationFrame(tick);
  };
  hero.addEventListener(
    'pointermove',
    e => {
      const r = hero.getBoundingClientRect();
      tx = (e.clientX - r.left) / r.width - 0.5;
      ty = (e.clientY - r.top) / r.height - 0.5;
      wake();
    },
    {signal, passive: true},
  );
  hero.addEventListener(
    'pointerleave',
    () => {
      tx = 0;
      ty = 0;
      wake();
    },
    {signal},
  );
  window.addEventListener(
    'scroll',
    () => {
      targetScroll = Math.min(window.scrollY, 200);
      wake();
    },
    {signal, passive: true},
  );
  const reset = () => {
    stop();
    layers.forEach(el => (el.style.transform = ''));
    if (!reduced.matches) wake();
  };
  reduced.addEventListener('change', reset, {signal});
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) stop();
      else wake();
    },
    {signal},
  );
  signal.addEventListener('abort', stop, {once: true});
}

export function mountMakerShell(user) {
  unmountMakerShell();
  const controller = new AbortController(),
    {signal} = controller;
  document.body.classList.add('maker-session');
  document.querySelector('.maker-mobile-brand')?.addEventListener(
    'click',
    event => {
      event.preventDefault();
      navigate('dashboard');
    },
    {signal},
  );
  document.body.classList.toggle('maker-rail', read('ubu-maker:rail') === '1');
  const name = user.preferred || user.nickname;
  const label = user.organization?.label || user.role.replaceAll('_', ' ');
  const sidebar = document.createElement('aside');
  sidebar.className = 'maker-sidebar';
  sidebar.id = 'maker-sidebar';
  sidebar.setAttribute('aria-label', 'Navigasi desktop Ubu Makers');
  const quickItems = quick.filter(([id]) => {
    const b = document.getElementById(id);
    return b && !b.hidden;
  });
  sidebar.innerHTML = `<img class="maker-sidebar-watermark" src="/icons/icon-512.png" alt="" width="512" height="512"><div class="maker-sidebar-brand"><a href="#/dashboard" aria-label="Beranda Ubu Makers" data-side-home><img src="/icons/makers-180.png" alt="" width="40" height="40"><span>Ubu Makers<small>Ubu, rumah kita</small></span></a><button class="maker-sidebar-toggle" type="button" aria-controls="maker-sidebar" title="Ciutkan sidebar">${makerIcon('chevron')}</button></div><div class="maker-sidebar-scroll"><p class="maker-nav-caption">Navigasi utama</p><nav class="maker-side-main" aria-label="Navigasi utama">${nav.map(([id, text, ico]) => `<button type="button" data-maker-section="${id}" title="${text}" aria-label="${text}">${makerIcon(ico)}<span>${text}</span></button>`).join('')}</nav><p class="maker-nav-caption">Akses cepat</p><nav class="maker-side-quick" aria-label="Akses cepat">${quickItems.map(([id, text, ico, route]) => `<button type="button" data-source-id="${id}" data-quick-route="${route}" title="${text}" aria-label="${text}">${makerIcon(ico)}<span>${text}</span></button>`).join('')}</nav></div><div class="maker-sidebar-bottom"><button type="button" class="maker-sidebar-install" data-install-proxy title="Install Ubu Makers"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg><span data-side-install-label>Install Ubu Makers</span></button><div class="maker-sidebar-profile"><button type="button" data-side-profile aria-label="Buka profil ${esc(name)}" title="${esc(name)}"><span class="maker-avatar">${esc(Array.from(name).slice(0, 2).join('').toUpperCase())}</span><span class="maker-profile-copy"><b>${esc(name)}</b><small>${esc(label)}</small></span></button><button type="button" data-side-logout title="Keluar" aria-label="Keluar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M9 4H4v16h5M10 12h11m-4-4 4 4-4 4"/></svg></button></div></div>`;
  document.body.prepend(sidebar);
  sidebar.querySelector('[data-side-home]').onclick = e => {
    e.preventDefault();
    navigate('dashboard');
  };
  sidebar.querySelector('[data-side-profile]').onclick = () => navigate('profile');
  sidebar.querySelector('[data-side-logout]').onclick = () =>
    document.getElementById('logout')?.click();
  for (const b of sidebar.querySelectorAll('[data-maker-section]'))
    b.onclick = () => navigate(nav.find(n => n[0] === b.dataset.makerSection)[3]);
  for (const b of sidebar.querySelectorAll('[data-source-id]'))
    b.onclick = () => document.getElementById(b.dataset.sourceId)?.click();
  const toggle = sidebar.querySelector('.maker-sidebar-toggle');
  const expanded = () => {
    const open = !document.body.classList.contains('maker-rail');
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Ciutkan sidebar' : 'Lebarkan sidebar');
    toggle.title = open ? 'Ciutkan sidebar' : 'Lebarkan sidebar';
  };
  expanded();
  toggle.onclick = () => {
    document.body.classList.toggle('maker-rail');
    write('ubu-maker:rail', document.body.classList.contains('maker-rail') ? '1' : '0');
    expanded();
  };
  const install = document.getElementById('install-ubu');
  const updateInstall = () => {
    const b = sidebar.querySelector('[data-install-proxy]');
    b.disabled = install.disabled;
    sidebar.querySelector('[data-side-install-label]').textContent = install.disabled
      ? 'Terpasang ✓'
      : 'Install Ubu Makers';
  };
  sidebar.querySelector('[data-install-proxy]').onclick = () => install.click();
  const installObserver = new MutationObserver(updateInstall);
  installObserver.observe(install, {attributes: true, childList: true, subtree: true});
  updateInstall();
  const logout = document.createElement('button');
  logout.type = 'button';
  logout.className = 'secondary maker-account-logout';
  logout.textContent = 'Keluar dari akun';
  logout.onclick = () => document.getElementById('logout')?.click();
  document.getElementById('account-stash')?.append(logout);
  const hero = document.querySelector('.maker-hero');
  decorateHero(hero);
  motion(hero, signal);
  const moods = {pagi: 'Semangat pagi', senja: 'Nikmati prosesnya', malam: 'Terima kasih hari ini'};
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(new Date()),
  );
  const setMood = value => {
    const mood = Object.hasOwn(moods, value) ? value : 'pagi';
    document.body.dataset.makerMood = mood;
    document
      .querySelectorAll('[data-mood]')
      .forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mood === mood)));
    document.querySelectorAll('[data-mood-chip]').forEach(n => (n.textContent = moods[mood]));
  };
  setMood(
    read('ubu-maker:mood') ||
      (hour < 15 && hour >= 5 ? 'pagi' : hour < 19 && hour >= 15 ? 'senja' : 'malam'),
  );
  for (const b of document.querySelectorAll('[data-mood]'))
    b.addEventListener(
      'click',
      () => {
        setMood(b.dataset.mood);
        write('ubu-maker:mood', b.dataset.mood);
      },
      {signal},
    );
  let clock = 0;
  const updateClock = () => {
    const el = document.querySelector('[data-maker-clock]');
    if (el)
      el.textContent =
        new Intl.DateTimeFormat('id-ID', {
          timeZone: 'Asia/Jakarta',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hourCycle: 'h23',
        })
          .format(new Date())
          .replaceAll('.', ':') + ' WIB';
  };
  const runClock = () => {
    clearInterval(clock);
    updateClock();
    if (!document.hidden) clock = setInterval(updateClock, 1000);
  };
  document.addEventListener('visibilitychange', runClock, {signal});
  runClock();
  const contentObserver = new MutationObserver(syncMakerShell);
  contentObserver.observe(document.getElementById('content'), {childList: true});
  window.addEventListener('hashchange', syncMakerShell, {signal});
  syncMakerShell();
  cleanup = () => {
    controller.abort();
    clearInterval(clock);
    installObserver.disconnect();
    contentObserver.disconnect();
    logout.remove();
  };
}
