import {esc, $, api, navigate} from './core.js';
import {stopMakerMedia} from './maker-media.js';
import {openDailyReports} from './reports.js';
import {openHrNotifications} from './hr-desk.js';
import {mountWebAiAssessment} from './web-ai-assessment.js';
import {staffGroup, staffNameLabel} from './directory-tools.js';

let me;
import {makerIcon as icon} from './maker-icons.js';
import {mountMakerShell, syncMakerShell} from './maker-shell.js';
const action = id => {
  const b = document.getElementById(id);
  if (b) {
    showWorkspace('home', false);
    b.click();
  }
};
const menuLabels = {
  attendance: 'Presensi',
  'hr-desk': 'Data HR',
  recruitment: 'Rekrutmen',
  employees: 'Karyawan',
  'hr-work': 'Pegawai & audit',
  'creative-board': 'Studio Kreatif',
  'role-preview': 'Preview',
  team: 'Tim & HR',
  'onboarding-admin': 'Verifikasi',
  catalog: 'Review villa',
  'activity-log': 'Log',
  automation: 'Otomasi',
};
function group(key, label, ids, host) {
  const buttons = ids.map(id => document.getElementById(id)).filter(Boolean);
  if (!buttons.length) return;
  const box = document.createElement('details');
  box.className = 'workspace-group workspace-' + key;
  const title = document.createElement('summary');
  title.textContent = label;
  box.append(title);
  const list = document.createElement('div');
  list.className = 'workspace-actions';
  for (const b of buttons) {
    if (menuLabels[b.id]) {
      b.title = b.textContent;
      b.textContent = menuLabels[b.id];
    }
    b.classList.add('workspace-action');
    list.append(b);
  }
  box.append(list);
  host.append(box);
  return box;
}
function resetStatus() {
  const status = $('#status');
  if (status) {
    status.textContent = '';
    status.classList.remove('message', 'error');
  }
}
export function showWorkspace(next, render = true) {
  if (render && new URLSearchParams(location.search).has('studio'))
    history.replaceState(null, '', location.pathname);
  document
    .querySelectorAll('[data-maker-section]')
    .forEach(b =>
      b.setAttribute('aria-current', b.dataset.makerSection === next ? 'page' : 'false'),
    );
  $('#workspace-tools').hidden = next !== 'workspace';
  $('#account-stash').hidden = next !== 'account';
  $('#notification-stash').hidden = next !== 'notifications';
  const c = $('#content');
  c.orgView = null;
  c.hrWorkView = null;
  if (!render) return;
  resetStatus();
  stopMakerMedia();
  c.innerHTML = '';
  if (next === 'home') openMakerHome(me);
  if (next === 'tasks') openDailyReports(me);
  if (next === 'notifications') {
    openHrNotifications(me);
    const box = document.createElement('section');
    c.append(box);
    box.textContent = 'Memuat pembaruan laporan…';
    const month = new Date().toLocaleDateString('en-CA', {timeZone: 'Asia/Jakarta'}).slice(0, 7);
    api('reports/list?month=' + month)
      .then(x => {
        if (!box.isConnected) return;
        const rows = x.reports.filter(
          r => r.member === me.id && ['revision', 'approved', 'acknowledged'].includes(r.status),
        );
        box.innerHTML =
          '<h3>Notifikasi laporan bulan ini</h3>' +
          (rows.length
            ? rows
                .map(
                  r =>
                    '<p>' +
                    esc(r.date) +
                    ' · ' +
                    esc(
                      {
                        revision: 'Perlu revisi',
                        approved: 'Disetujui',
                        acknowledged: 'Diketahui supervisor',
                      }[r.status],
                    ) +
                    '</p>',
                )
                .join('')
            : '<p>Belum ada pembaruan laporan.</p>');
      })
      .catch(() => {
        if (box.isConnected) box.textContent = 'Pembaruan laporan belum tersedia.';
      });
  }
  if (next === 'account') $('#profile').click();
  syncMakerShell();
}
export const mountMakerWorkspace = user => {
  me = user;
  const old = $('#daily').parentElement,
    tools = document.createElement('div');
  tools.id = 'workspace-tools';
  tools.hidden = true;
  old.after(tools);
  const quick = document.createElement('div');
  quick.className = 'workspace-quick';
  const structure = document.createElement('button');
  structure.type = 'button';
  structure.className = 'secondary workspace-action';
  structure.textContent = 'Struktur & Akses';
  structure.onclick = () => navigate('organization');
  quick.append(structure);
  const chief = document.getElementById('chief');
  if (chief) {
    chief.classList.add('workspace-action');
    quick.append(chief);
  }
  tools.append(quick);
  group(
    'hr',
    me.directory?.recruitment
      ? 'HR & Rekrutmen'
      : me.organization?.hrWorkspace
        ? 'HR & Pegawai'
        : 'Pegawai & penugasan',
    ['hr-desk', 'recruitment', 'employees', 'hr-work', 'hr-profiles'],
    tools,
  );
  const org = user.organization || {};
  if (
    org.chief ||
    org.superAdmin ||
    (org.enabled &&
      [
        'Creative & Content',
        'Social Media & KOL',
        'Marketing',
        'Sales & CRM',
        'Sales Distribution',
        'Sales',
      ].includes(org.division))
  ) {
    const creative = document.createElement('button');
    creative.id = 'creative-board';
    creative.textContent = 'Studio Kreatif · Kampanye & Konten';
    old.append(creative);
    creative.onclick = () => navigate('creative');
  }
  group('learn', 'Belajar', ['ubu-elevate', 'oct-quiz'], tools);
  group('work', 'Pekerjaan', ['attendance', 'daily', 'creative-board'], tools);
  group(
    'admin',
    'Admin Sistem',
    ['role-preview', 'team', 'onboarding-admin', 'catalog', 'activity-log', 'automation'],
    tools,
  );
  const account = document.createElement('div');
  account.id = 'account-stash';
  account.className = 'workspace-actions';
  account.hidden = true;
  old.after(account);
  for (const id of ['profile', 'change-password']) {
    const b = document.getElementById(id);
    if (b) account.append(b);
  }
  const notification = document.createElement('div');
  notification.id = 'notification-stash';
  notification.hidden = true;
  old.after(notification);
  for (const id of ['team-push', 'team-push-status']) {
    const el = document.getElementById(id);
    if (el) notification.append(el);
  }
  old.remove();
  const nav = document.createElement('nav');
  nav.className = 'maker-navigation';
  nav.setAttribute('aria-label', 'Navigasi Ubu Makers');
  nav.innerHTML = [
    ['home', 'Beranda', 'home'],
    ['tasks', 'Tugas', 'tasks'],
    ['workspace', 'Ruang Kerja', 'grid'],
    ['notifications', 'Notifikasi', 'bell'],
    ['account', 'My Profile', 'user'],
  ]
    .map(
      ([id, label, name]) =>
        `<button type="button" data-maker-section="${id}" aria-current="${id === 'home' ? 'page' : 'false'}">${icon(name)}<span>${label}</span></button>`,
    )
    .join('');
  tools.before(nav);
  tools.after(account, notification);
  nav
    .querySelectorAll('button')
    .forEach(
      b =>
        (b.onclick = () =>
          navigate(
            {home: 'dashboard', tasks: 'daily', account: 'profile'}[b.dataset.makerSection] ||
              b.dataset.makerSection,
          )),
    );
  api('hr-desk/notifications')
    .then(x => {
      const count = x.rows.filter(n => !n.seen).length,
        b = nav.querySelector('[data-maker-section=notifications] span');
      if (count && b.isConnected) b.textContent = 'Notifikasi (' + count + ')';
    })
    .catch(() => {});
  mountMakerShell(user);
  // All legacy feature buttons remain bound by maker.js; only their placement changes.
  tools.addEventListener(
    'click',
    e => {
      const button = e.target.closest('button');
      if (!button) return;
      const content = $('#content');
      content.orgView = null;
      content.hrWorkView = null;
      resetStatus();
      stopMakerMedia();
      for (const group of tools.querySelectorAll('details[open]')) group.open = false;
    },
    true,
  );
};
/** @param {import('../../types/frontend').Member} user */
export const openMakerHome = async user => {
  me = user;
  const c = $('#content');
  if (!c) return;
  const tile = (name, title, desc, go, primary) =>
    `<button type="button" class="home-tile${primary ? ' is-primary' : ''}" data-go="${esc(go)}"><span class="home-tile-icon">${icon(name)}</span><span class="home-tile-text"><b>${esc(title)}</b><small>${esc(desc)}</small></span><span class="home-tile-arrow">${icon('chevron')}</span></button>`;
  const tiles = [
    tile(
      'report',
      'Laporan Hari Ini',
      'Isi dan kirim laporan harian Anda',
      'daily',
      !user.attendance?.allowed,
    ),
    tile('team', 'Ruang Kerja Tim', 'Struktur, akses, dan tugas tim', 'workspace'),
    tile(
      'tool',
      'Maintenance & Renovasi',
      'Laporkan perbaikan yang perlu dikerjakan',
      'maintenance',
    ),
  ];
  if (user.attendance?.allowed && !user.demo && !user.preview) {
    tiles.unshift(
      tile(
        'attendance',
        'Presensi',
        'Absen masuk, pulang, dan riwayat kehadiran',
        'attendance',
        true,
      ),
    );
  }
  if (user.biteParticipant)
    tiles.push(
      tile('heart', 'My Bite', 'Catatan belajar dan refleksi pribadi', 'feature:ubu-elevate'),
    );
  tiles.push(
    tile('award', 'Kuis & Survei', 'Isi kuis bulanan dan beri masukan tim', 'feature:oct-quiz'),
  );
  c.innerHTML = `<div class="home-intro"><h3>Mau apa hari ini?</h3><p>Pilih satu untuk melanjutkan. Akses pekerjaan, tim, dan ruang bertumbuh Anda.</p></div><div class="home-tiles">${tiles.join('')}</div><p class="home-signoff"><span></span> Ubu, rumah kita. <span></span></p>`;
  c.querySelectorAll('[data-go]').forEach(
    b =>
      (b.onclick = () => {
        const go = b.dataset.go;
        if (go.startsWith('feature:')) return action(go.slice(8));
        navigate(go);
      }),
  );
  syncMakerShell();
  mountWebAiAssessment?.(user);
};
/** @param {import('../../types/frontend').Member} user */
export const openOrganization = async user => {
  me = user;
  const host = $('#content'),
    viewToken = Symbol();
  host.orgView = viewToken;
  host.innerHTML = '<p role="status">Memuat struktur & akses…</p>';
  try {
    const [x, config] = await Promise.all([
      api('organization/state'),
      user.organization?.canAssign ? api('reports/config') : Promise.resolve(null),
    ]);
    if (!host.isConnected || host.orgView !== viewToken) return;
    const labels = x.levelLabels,
      opts = (arr, value) =>
        arr
          .map(
            v =>
              `<option value="${esc(v[0])}" ${v[0] === value ? 'selected' : ''}>${esc(v[1])}</option>`,
          )
          .join('');
    let selected = 'Office';
    host.innerHTML = `<div class="row spread"><h3>Struktur & Akses</h3><span class="badge">${esc(x.context.label)} · ${esc(x.context.department)}</span></div><p>Chief → General Manager → Manager → Supervisor → Tim. Intern mengikuti divisi dan supervisor penugasan.</p><div class="workspace-departments">${x.policy.departments.map(d => `<span class="badge">${esc(d)}</span>`).join('')}</div><p class="note">Marketing mencakup Creative & Content serta Social Media / TikTok / KOL. Tuan Rumah berada di bawah Supervisor Housekeeping. Kelompok Office, Tuan Rumah dan Internship tetap terpisah dari jabatan.</p><div class="staff-categories"><button data-org-group="Office">Office</button><button data-org-group="Tuan rumah">Tuan Rumah</button><button data-org-group="Internship">Internship</button><button data-org-group="Semua">Semua</button></div><p id="org-message" role="status"></p><div class="tablewrap"><table class="organization-table"><thead><tr><th>Nama</th><th>Divisi</th><th>Jenjang</th><th>Atasan</th>${x.canAssign ? '<th>Pelaporan</th><th></th>' : ''}</tr></thead><tbody id="org-people"></tbody></table></div><section class="workspace-note"><h4>Kewenangan persetujuan</h4><p>Daily Report cukup acknowledgement supervisor dan approval HR. Pengajuan bernilai lebih besar mengikuti mandat Manager / General Manager. Sunandar menangani eskalasi yang sangat besar.</p><p>Batas nominal belum ditetapkan. Halaman ini memetakan akses dan pelaporan; tidak memberikan mandat pembayaran atau batas nominal otomatis.</p></section>`;
    const draw = () => {
      host
        .querySelectorAll('[data-org-group]')
        .forEach(b => b.setAttribute('aria-pressed', String(b.dataset.orgGroup === selected)));
      $('#org-people').innerHTML =
        x.people
          .filter(p => selected === 'Semua' || staffGroup(p.category) === selected)
          .map(p => {
            const supervisors = x.people.filter(
              q =>
                q.id !== p.id &&
                ['spv', 'manager', 'general_manager', 'chief', 'hr'].includes(q.level) &&
                q.status === 'active',
            );
            return `<tr data-org-person="${esc(p.id)}"><td><b>${staffNameLabel(p.name)}</b><br><small>${esc(p.employee)} · ${esc(p.status)}</small></td><td>${
              x.canAssign
                ? `<select data-field="division"><option value="">Pilih divisi</option>${opts(
                    config.divisions.map(d => [d, d]),
                    p.division,
                  )}</select>`
                : esc(p.department) +
                  (p.department !== p.division ? '<br><small>' + esc(p.division) + '</small>' : '')
            }</td><td>${
              x.canAssign
                ? `<select data-field="level">${opts(
                    config.levels.map(l => [l, labels[l] || l]),
                    p.level,
                  )}</select>`
                : esc(labels[p.level] || p.level)
            }</td><td>${
              x.canAssign
                ? `<select data-field="supervisor"><option value="">Belum ditetapkan</option>${opts(
                    supervisors.map(q => [q.id, q.name + ' · ' + (labels[q.level] || q.level)]),
                    p.supervisor,
                  )}</select>`
                : esc(x.people.find(q => q.id === p.supervisor)?.name || 'Belum ditetapkan')
            }</td>${x.canAssign ? `<td><input type="checkbox" data-field="enabled" ${p.enabled !== 0 ? 'checked' : ''} aria-label="Aktifkan pelaporan ${esc(p.name)}"></td><td><button data-org-save>Simpan</button></td>` : ''}</tr>`;
          })
          .join('') || '<tr><td colspan="6">Belum ada anggota dalam cakupan akses ini.</td></tr>';
      host.querySelectorAll('[data-org-save]').forEach(
        b =>
          (b.onclick = async () => {
            const tr = b.closest('tr'),
              data = {member: tr.dataset.orgPerson};
            tr.querySelectorAll('[data-field]').forEach(
              el => (data[el.dataset.field] = el.type === 'checkbox' ? el.checked : el.value),
            );
            b.disabled = true;
            try {
              await api('reports/people', data);
              await openOrganization(me);
            } catch (e) {
              $('#org-message').textContent = e.message;
              b.disabled = false;
            }
          }),
      );
    };
    host.querySelectorAll('[data-org-group]').forEach(
      b =>
        (b.onclick = () => {
          selected = b.dataset.orgGroup;
          draw();
        }),
    );
    draw();
  } catch (e) {
    host.textContent = e.message;
  }
};
