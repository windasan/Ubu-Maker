import {esc, $, api, navigate, setNavigationGuard} from './core.js';
import {staffGroup, staffNameLabel, mountStaffFilters} from './directory-tools.js';

let me,
  config,
  people = [],
  rows = [],
  current = null,
  dirty = false,
  month = '',
  division = '',
  view = 'mine',
  uploading = false;
const labels = {
  draft: 'Draft',
  submitted: 'Menunggu acknowledgement SPV',
  approved: 'Menunggu approval HR',
  acknowledged: 'Disetujui HR',
  revision: 'Perlu revisi',
};
const dateNow = () => new Date().toLocaleDateString('en-CA', {timeZone: 'Asia/Jakarta'});
const stamp = t =>
  t
    ? new Date(t * 1000).toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
        dateStyle: 'short',
        timeStyle: 'short',
      }) + ' WIB'
    : '—';
const opts = (arr, value) =>
  arr
    .map(
      x =>
        `<option value="${esc(typeof x === 'string' ? x : x[0])}" ${(typeof x === 'string' ? x : x[0]) === value ? 'selected' : ''}>${esc(typeof x === 'string' ? x : x[1])}</option>`,
    )
    .join('');
const text = (name, label, value = '', placeholder = '', required = false, hint = '') =>
  `<label class="field"><span class="field-label">${label} <i class="req" data-req="${name}"${required ? '' : ' hidden'}>wajib</i></span>${hint ? `<span class="field-hint">${hint}</span>` : ''}<textarea name="${name}" maxlength="3000" ${required ? 'required' : ''} placeholder="${esc(placeholder)}" data-count="${name}">${esc(value)}</textarea><span class="counter" data-for="${name}"></span></label>`;
const field = (label, control, hint = '') =>
  `<label class="field"><span class="field-label">${label}</span>${hint ? `<span class="field-hint">${hint}</span>` : ''}${control}</label>`;
function setRequired(name, on) {
  const form = $('#report-form');
  if (!form) return;
  const el = form.elements[name];
  if (el) el.required = on;
  const chip = form.querySelector(`.req[data-req="${name}"]`);
  if (chip) chip.hidden = !on;
}
function updateCounters() {
  const form = $('#report-form');
  if (!form) return;
  form.querySelectorAll('textarea[data-count]').forEach(t => {
    const out = form.querySelector(`.counter[data-for="${t.dataset.count}"]`);
    if (out) out.textContent = `${t.value.length}/${t.maxLength} karakter`;
  });
  const quick = $('#quick-notes'),
    quickOut = $('#quick-count');
  if (quick && quickOut) quickOut.textContent = `${quick.value.length}/${quick.maxLength} karakter`;
}
function renumberTasks() {
  const rows = [...document.querySelectorAll('#task-list .task-entry')];
  rows.forEach((el, i) => {
    const num = el.querySelector('.task-num');
    if (num) num.textContent = 'Tugas ' + (i + 1);
    const rm = el.querySelector('.remove-task');
    if (rm) rm.setAttribute('aria-label', 'Hapus tugas ' + (i + 1));
  });
  const count = $('#task-count');
  if (count) count.textContent = rows.length + ' tugas';
}
function error(e) {
  const s = $('#report-status');
  if (s) {
    s.textContent = e.message || e;
    s.className = 'message error';
  } else alert(e.message || e);
}
function status(s) {
  const el = $('#report-status');
  if (el) {
    el.textContent = s;
    el.className = 'message';
  }
}
function abandon() {
  if (voice) voice.stop();
  if (uploading) {
    status('Tunggu upload selesai.');
    return false;
  }
  return !dirty || confirm('Perubahan belum disimpan. Tinggalkan formulir?');
}
document.addEventListener(
  'click',
  e => {
    if (
      e.target.closest(
        '.tabs button,.maker-navigation button,#workspace-tools button,#logout,header a',
      ) &&
      $('#report-form')
    ) {
      if (!abandon()) {
        e.preventDefault();
        e.stopImmediatePropagation();
      } else dirty = false;
    }
  },
  true,
);
window.addEventListener('beforeunload', e => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = '';
  }
});
function shell() {
  const c = $('#content');
  const primaryViews = [
    ['dashboard', 'Dashboard'],
    ['mine', 'Laporan saya'],
    ['team', 'Tim & review'],
  ];
  const moreViews = [
    ['progress', 'Progress tugas'],
    ...(config.canKPI ? [['kpi', 'KPI bulanan']] : []),
    ...(config.canAdmin ? [['people', 'Penugasan']] : []),
    ...(config.canHR ? [['calendar', 'Kalender']] : []),
    ['guide', 'Panduan'],
  ];
  const viewButtons = items =>
    items
      .map(
        ([id, label]) =>
          `<button type="button" data-view="${id}"${view === id ? ' aria-current="page"' : ''}>${label}</button>`,
      )
      .join('');
  const extraSelected = moreViews.find(([id]) => id === view);
  c.innerHTML = `<section class="report-workspace" aria-label="Daily Report">
    <div class="report-top">
      <div class="report-top-text"><span class="report-eyebrow">Laporan harian</span><h3>Daily Report</h3><p class="note">Pantau laporan tim dan catat progres harian.</p></div>
      <div class="report-top-side"><span class="report-deadline"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><span>Batas kirim <b>20.00 WIB</b></span></span><button type="button" id="report-compose"><span aria-hidden="true">+</span> Isi laporan</button></div>
    </div>
    <nav class="report-nav" aria-label="Laporan">${viewButtons(primaryViews)}</nav>
    <div class="report-tools"><details class="report-more"${extraSelected ? ' open' : ''}><summary><span>${extraSelected ? esc(extraSelected[1]) : 'Menu lainnya'}</span><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m6 8 4 4 4-4"/></svg></summary><nav class="report-secondary-nav" aria-label="Menu laporan lainnya">${viewButtons(moreViews)}</nav></details><div id="report-shortcut">${document.getElementById('creative-board') ? '<button type="button" class="report-shortcut">Tugas konten <span aria-hidden="true">&nearr;</span></button>' : ''}</div></div>
    <div id="report-status" role="status" aria-live="polite"></div><div id="report-body"></div>
  </section>`;
  $('#report-compose').onclick = () => {
    if (!abandon()) return;
    dirty = false;
    edit(null).catch(error);
  };
  const shortcut = c.querySelector('.report-shortcut');
  if (shortcut) shortcut.onclick = () => navigate('creative', 'Tugas Saya');
  c.querySelectorAll('[data-view]').forEach(b => {
    b.classList.toggle('selected', b.dataset.view === view);
    b.onclick = () => navigate('daily', b.dataset.view);
  });
}
async function render() {
  shell();
  try {
    if (view === 'dashboard') return dashboard();
    if (view === 'people') return assignments();
    if (view === 'calendar') return calendar();
    if (view === 'guide') return guide();
    if (view === 'kpi') return kpi();
    if (view === 'progress') return progressView();
    await list();
  } catch (e) {
    error(e);
  }
}
/** @param {import('../../types/frontend').Member} user */
export const openDailyReports = async (user, initialView = 'dashboard') => {
  me = user;
  dirty = false;
  setNavigationGuard(() => {
    if (!$('#report-form')) return true;
    if (!abandon()) return false;
    dirty = false;
    return true;
  });
  view = ['dashboard', 'mine', 'team', 'progress', 'kpi', 'people', 'calendar', 'guide'].includes(
    initialView,
  )
    ? initialView
    : 'dashboard';
  month = dateNow().slice(0, 7);
  const loading = document.createElement('p');
  loading.textContent = 'Memuat laporan…';
  $('#content').replaceChildren(loading);
  try {
    config = await api('reports/config');
    people = (await api('reports/people')).people;
    if (loading.isConnected) {
      render();
    }
  } catch (e) {
    if (loading.isConnected) loading.textContent = e.message;
  }
};
async function dashboard() {
  const host = $('#report-body');
  if (!host) return;
  host.innerHTML = `<details class="report-filter-panel"${matchMedia('(min-width: 720px)').matches ? ' open' : ''}><summary><span class="report-filter-context"><b>Periode laporan</b><span id="dashboard-filter-summary">${esc(dateNow())} &middot; Semua divisi</span></span><span class="report-filter-toggle"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14"/><circle cx="7" cy="5" r="2" fill="currentColor" stroke="none"/><circle cx="13" cy="10" r="2" fill="currentColor" stroke="none"/><circle cx="8" cy="15" r="2" fill="currentColor" stroke="none"/></svg>Filter</span></summary><form id="dashboard-filters" class="report-filters report-dashboard-filters">${field('Tanggal laporan', `<input name="date" type="date" value="${dateNow()}" max="${dateNow()}" required>`)}${field('Divisi', `<select name="division"><option value="">Semua akses saya</option>${opts(config.divisions, '')}</select>`)}<div class="report-filters-actions"><button>Tampilkan</button></div></form></details><div id="dashboard-cards" class="dashboard-cards"></div><div id="dashboard-results"></div><p class="note report-dashboard-note">Review dibuka 09.00 WIB pada hari kerja berikutnya. Jumlah laporan menunjukkan aktivitas pelaporan, bukan skor kinerja. Jadwal shift dan cuti belum diperhitungkan.</p>`;

  let data,
    selected = 'submitted',
    request = 0;
  const draw = () => {
    if (!host.isConnected || !host.querySelector('#dashboard-cards')) return;
    const list = data.members.filter(x =>
      selected === 'submitted'
        ? !!x.report
        : selected === 'missing'
          ? !x.report
          : selected === 'spv'
            ? x.status === 'submitted'
            : x.status === 'approved',
    );
    $('#dashboard-cards').innerHTML = [
      ['submitted', 'Laporan masuk'],
      ['missing', 'Belum submit'],
      ['spv', 'Menunggu SPV'],
      ['hr', 'Menunggu HR'],
    ]
      .map(
        ([k, label]) =>
          `<button class="dashboard-card ${selected === k ? 'selected' : ''}" data-metric="${k}" aria-pressed="${selected === k}"><span>${label}</span><strong>${data.counts[k]}</strong></button>`,
      )
      .join('');
    $('#dashboard-results').innerHTML =
      `<p class="note">${list.length} anggota · ${esc(data.date)}</p><div class="tablewrap"><table><thead><tr><th>Anggota / divisi</th><th>Status</th><th></th></tr></thead><tbody>${list.map(x => `<tr><td><b>${esc(x.nickname)}</b><br><small>${esc(x.division)}</small></td><td>${x.status === 'missing' ? 'Belum submit' : labels[x.status]}${x.late ? '<br><small class="error">Terlambat</small>' : ''}</td><td>${x.report && x.readable ? `<button class="secondary" data-dashboard-report="${esc(x.report)}">Buka</button>` : '—'}</td></tr>`).join('') || '<tr><td colspan="3">Tidak ada anggota pada kategori ini.</td></tr>'}</tbody></table></div>`;
    host.querySelectorAll('[data-metric]').forEach(
      b =>
        (b.onclick = () => {
          selected = b.dataset.metric;
          draw();
        }),
    );
    host
      .querySelectorAll('[data-dashboard-report]')
      .forEach(b => (b.onclick = () => detail(b.dataset.dashboardReport)));
  };
  const load = async () => {
    const n = ++request;
    const form = $('#dashboard-filters');
    const query = new URLSearchParams(new FormData(form));
    const divisionLabel = form.elements.division.selectedOptions[0].textContent;
    try {
      const x = await api('reports/dashboard?' + query);
      if (n !== request || !host.isConnected || !host.querySelector('#dashboard-cards')) return;
      data = x;
      const dateLabel = new Date(x.date + 'T12:00:00').toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      host.querySelector('#dashboard-filter-summary').textContent =
        dateLabel + ' \u00b7 ' + (query.get('division') ? divisionLabel : 'Semua divisi');
      draw();
    } catch (e) {
      if (n === request && host.isConnected) error(e);
    }
  };
  $('#dashboard-filters').onsubmit = e => {
    e.preventDefault();
    load();
  };
  await load();
}
function filters(extra = '') {
  return `<div class="report-filters">${field('Bulan', `<input type="month" id="report-month" value="${month}">`, 'Bulan laporan yang ditampilkan.')}${view !== 'mine' ? field('Divisi', `<select id="report-division"><option value="">Semua akses saya</option>${opts(config.divisions, division)}</select>`, 'Kosongkan untuk semua divisi.') : ''}${extra}</div>`;
}
function bindFilters(fn) {
  $('#report-month').onchange = e => {
    if (!/^\d{4}-\d{2}$/.test(e.target.value)) return;
    month = e.target.value;
    fn();
  };
  if ($('#report-division'))
    $('#report-division').onchange = e => {
      division = e.target.value;
      fn();
    };
}
async function list() {
  const pane = $('#report-body');
  if (!pane) return;
  rows = (await api('reports/list?month=' + month)).reports;
  const listRows = rows.filter(
    r =>
      (view !== 'mine' || r.member === me.id) &&
      (!division || view === 'mine' || r.division === division),
  );
  if (!pane.isConnected) return;
  pane.innerHTML = `${filters(view === 'mine' ? '<button type="button" class="secondary" id="new-report">＋ Isi laporan</button>' : field('Status', '<select id="report-state"><option value="">Semua status</option>' + opts(Object.entries(labels), '') + '</select>', 'Saring baris tabel per status.'))}${!config.person.division ? '<p class="message">Divisi belum ditetapkan. Anda tetap bisa mengisi dan menyimpan draft. Pengiriman dibuka setelah divisi pelaporan ditetapkan.</p>' : ''}${
    view === 'team'
      ? `<details><summary>Anggota divisi (${people.filter(p => p.status === 'active' && (!division || p.division === division)).length})</summary><div class="team-chips">${people
          .filter(p => p.status === 'active' && (!division || p.division === division))
          .map(
            p =>
              `<span>${esc(p.nickname)} · ${esc(p.division || 'Belum ditetapkan')} <small>${esc(p.level || 'staff')}</small></span>`,
          )
          .join('')}</div></details>`
      : ''
  }<div class="tablewrap"><table class="reports-table"><thead><tr><th>Tanggal / nama</th><th>Hasil / divisi</th><th>Status</th><th></th></tr></thead><tbody>${listRows.map(r => `<tr data-state="${r.status}"><td>${esc(r.date)}<br><b>${esc(r.nickname)}</b></td><td><div class="result-preview">${esc(r.data.tasks?.[0]?.result || 'Belum ada hasil')}</div><small>${esc(r.division)}</small></td><td><span class="report-badge ${r.status}">${labels[r.status]}</span>${r.late ? '<small class="error">Submit terlambat</small>' : ''}${r.reviewLate && !r.approved ? '<small class="error">Review lewat batas</small>' : ''}</td><td><button class="secondary" data-open="${esc(r.id)}">Buka</button></td></tr>`).join('') || '<tr><td colspan="4">Belum ada laporan untuk pilihan ini.</td></tr>'}</tbody></table></div><p class="note">Draft hanya terlihat penulis. Isi laporan dan foto dibatasi pada reviewer divisi, atasan yang ditugaskan, serta akses tambahan dari pemilik. HR Supervisor dapat membaca laporan terkirim untuk approval. Tim HR dapat melihat tembusan laporan intern yang sudah dikirim.</p>`;
  bindFilters(list);
  if ($('#new-report')) $('#new-report').onclick = () => edit(null);
  $('#report-body')
    .querySelectorAll('[data-open]')
    .forEach(b => (b.onclick = () => detail(b.dataset.open)));
  if ($('#report-state'))
    $('#report-state').onchange = e =>
      $('#report-body')
        .querySelectorAll('[data-state]')
        .forEach(r => (r.hidden = !!e.target.value && r.dataset.state !== e.target.value));
}

const cheers = [
  'Bismillah, satu langkah baik sudah selesai hari ini.',
  'Alhamdulillah, terima kasih sudah menjaga amanah hari ini.',
  'Ikhtiar hari ini, bekal untuk esok.',
  'Kerja rapi, hati pun lebih lega.',
  'Sedikit lebih baik setiap hari. Gas pelan, tetap jalan!',
  'Niat baik, kerja baik, insyaAllah membawa manfaat.',
  'Terima kasih! Ubu terasa hangat karena timnya.',
  'Selesai lapor, saatnya tarik napas.',
  'Yang kecil tapi konsisten tetap berarti.',
  'Besok kita coba lagi dengan bekal hari ini.',
  'Semoga lelah hari ini menjadi kebaikan.',
  'Bukan harus sempurna, yang penting terus belajar.',
  'Satu tugas tuntas, satu alasan untuk tersenyum.',
  'Kopi boleh habis, semangat boleh diisi ulang.',
  'Amanah dijaga, manfaat dibagi.',
  'Hari ini sudah berusaha. Alhamdulillah.',
  'Refleksi sebentar, langkah besok lebih jelas.',
  'Tim hebat juga berani bilang: saya butuh bantuan.',
  'Pelajaran hari ini adalah modal besok.',
  'Istirahat juga bagian dari merawat amanah.',
  'Terima kasih sudah hadir dan berkontribusi.',
  'Rencana boleh berubah, niat baik tetap dijaga.',
  'Bismillah untuk besok; syukuri yang baik hari ini.',
  'Kita tumbuh bareng, satu laporan satu pembelajaran.',
  'Laporan beres! High five untuk usaha hari ini.',
];
function nextQuote() {
  let n = 0;
  try {
    n = Number(localStorage.getItem('ubu-cheer-' + me.id)) || 0;
    localStorage.setItem('ubu-cheer-' + me.id, String(n + 1));
  } catch {}
  return cheers[n % cheers.length];
}
let voice = null;
function bindQuick() {
  const input = $('#quick-notes'),
    mic = $('#voice-report'),
    hint = $('#voice-status');
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) {
    mic.hidden = true;
    hint.textContent =
      'Untuk voice, gunakan mikrofon pada keyboard HP lalu pilih Rapikan & isi dengan AI, atau ketik manual.';
  } else
    mic.onclick = () => {
      if (voice) {
        voice.stop();
        return;
      }
      const rec = new Speech();
      voice = rec;
      rec.lang = 'id-ID';
      rec.continuous = true;
      rec.interimResults = false;
      mic.textContent = '■ Selesai bicara';
      hint.textContent =
        'Mendengarkan… suara diproses layanan pengenalan suara browser. Tekan selesai saat sudah cukup.';
      rec.onresult = e => {
        for (let i = e.resultIndex; i < e.results.length; i++)
          if (e.results[i].isFinal) {
            input.value = (input.value + ' ' + e.results[i][0].transcript).trim().slice(0, 6000);
            dirty = true;
            queueDraft();
          }
      };
      rec.onerror = e => {
        hint.textContent =
          'Voice tidak tersedia / izin ditolak. Gunakan mikrofon keyboard atau ketik. Catatan tetap tersimpan di formulir.';
      };
      const stopTimer = setTimeout(() => rec.stop(), 90000);
      rec.onend = () => {
        clearTimeout(stopTimer);
        voice = null;
        mic.textContent = '🎙 Bicara';
      };
      try {
        rec.start();
      } catch {
        voice = null;
        mic.textContent = '🎙 Bicara';
        hint.textContent = 'Gunakan mikrofon keyboard atau ketik manual.';
      }
    };
  if ($('#compose-report'))
    $('#compose-report').onclick = async () => {
      if (
        [...document.querySelectorAll('.task-entry')].some(
          el =>
            el.querySelector('[name=kind]').value === 'ongoing' &&
            el.querySelector('[name=task]').value.trim(),
        )
      )
        return status(
          'Tugas berkelanjutan sudah dipilih. Isi hasil terbaru pada barisnya; gunakan Bantuan AI untuk meninjau tanpa mengganti ID tugas.',
        );
      if (!input.value.trim()) return status('Ceritakan kegiatan Anda terlebih dahulu.');
      if (voice) voice.stop();
      const button = $('#compose-report');
      button.disabled = true;
      try {
        status('AI sedang merapikan cerita…');
        const x = await api('reports/compose', {
          notes: input.value,
          date: $('#report-date').value,
        });
        if (!$('#report-form')) return;
        if (
          !confirm(
            'Isi formulir dengan draft AI? Isian teks saat ini akan diganti; foto tetap disimpan. Periksa kembali sebelum kirim.',
          )
        )
          return;
        const d = x.draft;
        $('#task-list').innerHTML = (d.tasks.length ? d.tasks : [{}])
          .map((t, i) => taskRow(t, i + 1))
          .join('');
        taskBindings();
        renumberTasks();
        for (const n of [
          'blockers',
          'reflection',
          'tomorrow',
          'weekPlan',
          'weekAchieved',
          'weekGap',
          'nextWeek',
          'lateReason',
        ])
          $('#report-form').elements[n].value = d[n] || '';
        $('#manual-report').open = true;
        dirty = true;
        queueDraft();
        status(
          'Draft siap diperiksa. Lengkapi kolom kosong, konfirmasi rencana Senin bila relevan, lalu kirim.',
        );
      } catch (e) {
        error(e);
      } finally {
        button.disabled = false;
      }
    };
  $('#report-form').addEventListener(
    'invalid',
    () => {
      $('#manual-report').open = true;
    },
    true,
  );
}

function taskRow(t = {}, n = 1) {
  return `<div class="task-entry"><input type="hidden" name="taskId" value="${esc(t.taskId || crypto.randomUUID())}"><div class="task-head"><span class="task-num">Tugas ${n}</span><button type="button" class="text-button remove-task" aria-label="Hapus tugas ${n}">Hapus</button></div><div class="grid"><label class="field"><span class="field-label">Tugas <i class="req">wajib</i></span><span class="field-hint">Nama singkat pekerjaan yang dikerjakan.</span><input name="task" maxlength="300" value="${esc(t.task)}" placeholder="Mis. inspeksi AC Nara" required></label><label class="field wide"><span class="field-label">Hasil / progress <i class="req">wajib</i></span><span class="field-hint">Hasil nyata, termasuk bagian yang belum selesai.</span><textarea name="result" maxlength="1200" rows="3" placeholder="Mis. 3 AC normal, 1 perlu teknisi" required>${esc(t.result)}</textarea></label><label class="field"><span class="field-label">Status</span><select name="status">${opts(['In Progress', 'Done', 'Pending'], t.status || 'In Progress')}</select></label><label class="field"><span class="field-label">Jenis pekerjaan</span><span class="field-hint">Berkelanjutan berarti tugas berjalan lebih dari satu hari.</span><select name="kind">${opts(
    [
      ['routine', 'Rutin / checklist harian'],
      ['ongoing', 'Berkelanjutan / proyek'],
    ],
    t.kind || 'routine',
  )}</select></label><input type="hidden" name="category" value="${esc(t.category || 'Routine')}"></div><details class="report-optional"><summary>Opsional · target, KPI, tenggat &amp; bukti</summary><div class="grid"><label class="field"><span class="field-label">Periode</span><select name="period">${opts(['Daily', 'Weekly', 'Monthly', 'Conditional'], t.period || 'Daily')}</select></label><label class="field"><span class="field-label">Indikator KPI</span><span class="field-hint">Ukuran yang dipakai menilai hasil.</span><input name="kpi" maxlength="120" value="${esc(t.kpi)}" placeholder="Mis. deep cleaning / closing"></label><label class="field"><span class="field-label">Target</span><input name="target" maxlength="100" value="${esc(t.target)}" placeholder="Mis. 4 unit"></label><label class="field"><span class="field-label">Realisasi</span><input name="actual" maxlength="100" value="${esc(t.actual)}" placeholder="Mis. 3 unit"></label><label class="field"><span class="field-label">Satuan</span><input name="unit" maxlength="60" value="${esc(t.unit)}" placeholder="area, transaksi, konten"></label><label class="field"><span class="field-label">Tenggat</span><input name="due" type="date" value="${esc(t.due)}"></label><label class="field wide"><span class="field-label">Link bukti</span><span class="field-hint">Tautan foto, dokumen, atau sistem asal.</span><input name="evidence" type="url" maxlength="1000" value="${esc(t.evidence)}" placeholder="https://..."></label></div></details></div>`;
}
function taskBindings() {
  document.querySelectorAll('.remove-task').forEach(
    b =>
      (b.onclick = () => {
        b.closest('.task-entry').remove();
        renumberTasks();
        dirty = true;
        queueDraft();
      }),
  );
}
let photoIds = [];
async function edit(r) {
  if (!r) {
    const existing = (await api('reports/list?month=' + dateNow().slice(0, 7))).reports.find(
      x => x.member === me.id && x.date === dateNow(),
    );
    if (existing) {
      if (!['draft', 'revision'].includes(existing.status)) return detail(existing.id);
      r = existing;
    }
  }
  current = r;
  photoIds = [...(r?.data.photos || [])];
  const d = r?.data || {},
    date = r?.date || dateNow();
  if (!$('#report-body')) return;
  $('#report-body').innerHTML = `
<div class="report-editor">
  <div class="report-editor-head">
    <button type="button" class="back-link" id="back-report">‹ Kembali ke daftar</button>
    <h3>${r ? 'Edit laporan' : 'Laporan baru'}</h3>
    <p class="note">Satu laporan untuk satu tanggal. Isi bagian yang relevan saja — bagian yang dikosongkan tidak menghalangi pengiriman.</p>
  </div>
  <form id="report-form">
    <ol class="report-steps">
      <li class="report-step"><span class="step-num">1</span><div><b>Ceritakan</b><small>Tulis bebas, lalu dirapikan AI</small></div></li>
      <li class="report-step"><span class="step-num">2</span><div><b>Periksa</b><small>Tugas, catatan, foto</small></div></li>
      <li class="report-step"><span class="step-num">3</span><div><b>Kirim</b><small>Simpan draft atau kirim</small></div></li>
    </ol>
    <div class="report-context">
      ${field('Tanggal laporan', `<input id="report-date" type="date" min="2026-01-01" max="${dateNow()}" value="${date}" ${r ? 'readonly' : ''} required>`, 'Tanggal laporan yang sedang Anda isi.')}
      <div class="report-context-meta">
        <span class="badge">${esc(config.person.division || 'Divisi belum ditetapkan')}</span>
        <span class="badge">${esc(me.nickname)}</span>
      </div>
    </div>
    <div id="carry-plan"></div>
    <div id="reuse-tasks"></div>
    <section class="report-card report-card-story">
      <div class="report-card-head">
        <span class="step-num">1</span>
        <div>
          <h4>Ceritakan harimu</h4>
          <p class="note">Tulis bebas: apa yang dikerjakan, hasilnya, pelajarannya, dan prioritas besok. AI merapikan cerita ini menjadi isian laporan — Anda tetap memeriksa sendiri sebelum kirim.</p>
        </div>
      </div>
      <textarea id="quick-notes" maxlength="6000" placeholder="Contoh: Hari ini inspeksi 4 AC, 3 normal dan 1 perlu teknisi. Besok saya follow up teknisi…">${esc(d.quickNotes)}</textarea>
      <div class="report-card-foot">
        <div class="row">
          <button type="button" class="secondary" id="voice-report">🎙 Bicara</button>
          ${config.aiAvailable ? '<button type="button" id="compose-report">Rapikan &amp; isi dengan AI</button>' : ''}
        </div>
        <span class="counter" id="quick-count"></span>
      </div>
      <p class="note" id="voice-status">Bisa juga memakai mikrofon keyboard HP. AI hanya mengisi dari cerita Anda; periksa hasilnya.</p>
    </section>
    <details id="manual-report" open>
      <summary><span class="step-num">2</span><span class="summary-text"><b>Periksa isian laporan</b><small>Satu tugas = satu pekerjaan. Isi hasil nyata, termasuk yang belum selesai.</small></span></summary>
      <div class="report-card-body">
        <div class="report-subhead">
          <b>Tugas &amp; hasil</b>
          <span class="note" id="task-count"></span>
        </div>
        <div id="task-list">${(d.tasks?.length ? d.tasks : [{}]).map((t, i) => taskRow(t, i + 1)).join('')}</div>
        <button type="button" class="secondary add-task" id="add-task">＋ Tambah tugas</button>
        <details class="report-optional">
          <summary>Catatan harian opsional · kendala, refleksi &amp; prioritas besok</summary>
          <div class="grid report-reflection">
            ${text('blockers', 'Kendala & bantuan', d.blockers, 'Contoh: Butuh teknisi AC untuk ruang tamu', false, 'Dampak, PIC yang perlu membantu, dan kapan diperlukan. Tulis nihil jika tidak ada.')}
            ${text('reflection', 'Refleksi hari ini', d.reflection, 'Contoh: Checklist lebih teliti pagi ini', false, 'Apa yang berhasil atau perlu diperbaiki? (opsional)')}
            <div class="wide">${text('tomorrow', 'Prioritas besok', d.tomorrow, 'Contoh: 1. Follow up teknisi AC', false, 'Maksimal 3 prioritas, jika diperlukan. (opsional)')}</div>
          </div>
        </details>
        <section id="monday-fields" class="report-week">
          <h4>Senin · Konfirmasi rencana pekan ini</h4>
          ${text('weekPlan', 'Rencana pekan ini', d.weekPlan, 'Contoh: 1. Selesai 3 inspeksi AC (target 4)', false, '1–3 target terukur, alasan prioritas, PIC dan tenggat.')}
          <label class="check"><input type="checkbox" name="weekConfirmed" ${d.weekConfirmed ? 'checked' : ''}><span class="check-text">Saya konfirmasi rencana pekan ini. <i class="req" data-req="weekConfirmed" hidden>wajib</i></span></label>
        </section>
        <section id="friday-fields" class="report-week">
          <h4>Jumat · Refleksi &amp; rencana pekan depan</h4>
          ${text('weekAchieved', 'Capaian pekan ini', d.weekAchieved, 'Contoh: 4 dari 5 AC selesai', false, 'Target vs hasil nyata dan bukti.')}
          ${text('weekGap', 'Yang belum tercapai &amp; pembelajaran', d.weekGap, 'Contoh: 1 AC tertunda karena suku cadang', false, 'Penyebab, bantuan, dan tindak lanjut. Tulis nihil bila tidak ada gap.')}
          ${text('nextWeek', 'Draft rencana pekan depan', d.nextWeek, 'Contoh: 1. Rekap target September', false, 'Maksimal 3 prioritas, target, PIC dan tenggat.')}
        </section>
        <details class="report-optional">
          <summary>Foto bukti <span id="photo-count"></span></summary>
          <p class="note">Maksimal 4 foto. Foto dikompres sebelum upload; akses mengikuti laporan.</p>
          <div class="row">
            <label class="button secondary">Galeri<input id="report-gallery" type="file" accept="image/*" multiple hidden></label>
            <label class="button secondary">📷 Kamera<input id="report-camera" type="file" accept="image/*" capture="environment" hidden></label>
          </div>
          <div id="report-photos" class="report-photos"></div>
        </details>
        <div id="late-fields" class="report-late">${text('lateReason', 'Alasan pengiriman terlambat', d.lateReason, 'Contoh: Sibuk di lapangan sampai sore', false, 'Isi jika dikirim setelah 20.00 WIB pada tanggal laporan.')}</div>
      </div>
    </details>
    <div class="report-actions">
      <div class="report-actions-note"><b>Langkah 3 · Kirim</b><span class="note">Isian tersimpan otomatis sebagai draft di browser ini. Setelah dikirim, laporan terkunci sampai reviewer meminta revisi.</span></div>
      <div class="report-actions-buttons">
        <button type="button" class="secondary" id="save-draft">Simpan draft</button>
        <button type="submit" class="primary">Kirim ke reviewer</button>
        ${config.aiAvailable ? '<button type="button" class="secondary" id="report-ai">Bantuan AI</button>' : ''}
      </div>
    </div>
    <p class="note">AI membaca teks laporan saja, tidak foto atau profil HR.</p>
    <div id="ai-output" class="ai-output" hidden></div>
  </form>
</div>`;
  dirty = false;
  bindQuick();
  restoreLocal();
  renumberTasks();
  updateCounters();
  $('#back-report').onclick = () => {
    if (abandon()) {
      dirty = false;
      list();
    }
  };
  $('#report-form').oninput = () => {
    dirty = true;
    updateCounters();
    queueDraft();
  };
  taskBindings();
  $('#add-task').onclick = () => {
    if (document.querySelectorAll('.task-entry').length >= 20) return status('Maksimal 20 tugas.');
    const next = document.querySelectorAll('#task-list .task-entry').length + 1;
    $('#task-list').insertAdjacentHTML('beforeend', taskRow({}, next));
    taskBindings();
    renumberTasks();
    dirty = true;
    queueDraft();
  };
  $('#report-date').onchange = () => {
    clearTimeout(draftTimer);
    dateFields();
  };
  dateFields();
  renderPhotos();
  $('#report-gallery').onchange = upload;
  $('#report-camera').onchange = upload;
  $('#save-draft').onclick = () => save(false);
  $('#report-form').onsubmit = e => {
    e.preventDefault();
    save(true);
  };
  if ($('#report-ai')) $('#report-ai').onclick = () => ai({data: readForm()});
}
async function dateFields() {
  const date = $('#report-date')?.value;
  if (!date) return;
  const day = new Date(date).getUTCDay();
  $('#monday-fields').hidden = day !== 1;
  $('#friday-fields').hidden = day !== 5;
  $('#late-fields').hidden = Date.now() <= Date.parse(date + 'T20:00:00+07:00');
  for (const n of ['weekPlan', 'weekConfirmed']) setRequired(n, day === 1);
  for (const n of ['weekAchieved', 'weekGap', 'nextWeek']) setRequired(n, day === 5);
  setRequired('lateReason', !$('#late-fields').hidden);
  try {
    const ctx = await api('reports/context?date=' + date);
    if ($('#report-date')?.value !== date) return;
    await reusableTasks(date, ctx);
    const fri = ctx.recent.find(r => r.data.nextWeek),
      mon = ctx.recent.find(r => r.data.weekPlan),
      latest = ctx.recent[0];
    $('#carry-plan').innerHTML =
      `<details><summary>Lihat rencana & tindak lanjut sebelumnya</summary>${day === 1 && fri ? `<b>Draft Jumat (${esc(fri.date)})</b><p class="preline">${esc(fri.data.nextWeek)}</p><button type="button" class="secondary" id="use-friday">Gunakan sebagai rencana Senin</button>` : ''}${day === 5 && mon ? `<b>Rencana Senin (${esc(mon.date)})</b><p class="preline">${esc(mon.data.weekPlan)}</p>` : ''}${latest ? `<b>Prioritas dari ${esc(latest.date)}</b><p class="preline">${esc(latest.data.tomorrow)}</p>` : '<p>Belum ada laporan sebelumnya.</p>'}</details>`;
    if ($('#use-friday'))
      $('#use-friday').onclick = () => {
        $('#report-form').elements.weekPlan.value = fri.data.nextWeek;
        dirty = true;
      };
  } catch (e) {
    error(e);
  }
}
function readForm() {
  const f = $('#report-form'),
    data = {};
  for (const n of [
    'blockers',
    'reflection',
    'tomorrow',
    'weekPlan',
    'weekAchieved',
    'weekGap',
    'nextWeek',
    'lateReason',
  ])
    data[n] = f.elements[n].value;
  data.weekConfirmed = f.elements.weekConfirmed.checked;
  data.tasks = [...document.querySelectorAll('.task-entry')].map(el =>
    Object.fromEntries(
      [...el.querySelectorAll('input,select,textarea')].map(x => [x.name, x.value]),
    ),
  );
  data.photos = photoIds;
  data.quickNotes = $('#quick-notes').value;
  return data;
}
let draftTimer;
const localKey = () => 'ubu-draft:' + me.id + ':' + $('#report-date').value;
function cacheDraft() {
  if (!$('#report-form')) return;
  try {
    localStorage.setItem(
      localKey(),
      JSON.stringify({
        data: readForm(),
        notes: $('#quick-notes').value,
        version: current?.version || 0,
        at: Date.now(),
      }),
    );
  } catch {}
}
function queueDraft() {
  cacheDraft();
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => {
    if (dirty && $('#report-form') && !saving && !uploading) save(false);
  }, 1800);
}
function restoreLocal() {
  try {
    const cached = JSON.parse(localStorage.getItem(localKey()) || 'null');
    if (!cached || cached.at < (current?.updated || 0) * 1000) return;
    const d = cached.data;
    $('#task-list').innerHTML = (d.tasks?.length ? d.tasks : [{}])
      .map((t, i) => taskRow(t, i + 1))
      .join('');
    taskBindings();
    renumberTasks();
    for (const n of [
      'blockers',
      'reflection',
      'tomorrow',
      'weekPlan',
      'weekAchieved',
      'weekGap',
      'nextWeek',
      'lateReason',
    ])
      $('#report-form').elements[n].value = d[n] || '';
    $('#report-form').elements.weekConfirmed.checked = !!d.weekConfirmed;
    $('#quick-notes').value = cached.notes || '';
    photoIds = d.photos || [];
    dirty = true;
    status('Isian terakhir dipulihkan dari browser ini. Simpan draft untuk menyinkronkan.');
  } catch {}
}
let saving = false;
async function save(submit) {
  if (voice) voice.stop();
  if (uploading) return status('Tunggu upload foto selesai.');
  if (saving) return;
  clearTimeout(draftTimer);
  cacheDraft();
  const formAtSave = $('#report-form'),
    snapshot = JSON.stringify(readForm()),
    dateAtSave = $('#report-date').value,
    keyAtSave = localKey();
  $('#report-date').readOnly = true;
  saving = true;
  document.querySelectorAll('.report-actions button').forEach(b => (b.disabled = true));
  try {
    const x = await api('reports/save', {
      date: $('#report-date').value,
      version: current?.version || 0,
      submit,
      data: readForm(),
    });
    if ($('#report-form') !== formAtSave) return;
    current = x.report;
    dirty = JSON.stringify(readForm()) !== snapshot;
    if (!dirty) {
      try {
        localStorage.removeItem(keyAtSave);
      } catch {}
    } else queueDraft();
    if (submit) {
      await detail(x.report.id);
      status(
        me.demo
          ? 'Simulasi pengiriman selesai. Laporan tersimpan di sesi browser ini.'
          : 'Laporan dikirim. Menunggu review. ' + nextQuote(),
      );
    } else {
      status('Draft tersimpan ' + stamp(x.report.updated));
      $('#report-date').readOnly = true;
    }
  } catch (e) {
    error(e);
  } finally {
    saving = false;
    document.querySelectorAll('.report-actions button').forEach(b => (b.disabled = false));
  }
}
function renderPhotos() {
  $('#photo-count').textContent = `(${photoIds.length}/4)`;
  $('#report-photos').innerHTML = photoIds
    .map(
      id =>
        `<div><img src="/api/reports/photo/${esc(id)}" alt="Bukti laporan"><button type="button" class="text-button" data-remove-photo="${esc(id)}">Hapus</button></div>`,
    )
    .join('');
  document.querySelectorAll('[data-remove-photo]').forEach(
    b =>
      (b.onclick = () => {
        photoIds = photoIds.filter(x => x !== b.dataset.removePhoto);
        dirty = true;
        renderPhotos();
        queueDraft();
      }),
  );
}
async function upload(e) {
  const selected = [...e.target.files];
  e.target.value = '';
  if (photoIds.length + selected.length > 4) return status('Maksimal 4 foto per laporan.');
  uploading = true;
  dirty = true;
  const controls = [$('#report-gallery'), $('#report-camera')];
  controls.forEach(c => (c.disabled = true));
  try {
    for (const f of selected) {
      if (f.size > 25000000) throw Error('Foto asli maksimal 25 MB.');
      const bitmap = await createImageBitmap(f);
      const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height)),
        canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      let blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.78));
      if (blob.size > 900000) blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.48));
      const data = new FormData();
      data.append('data', '{}');
      data.append('photo', blob, 'bukti.jpg');
      status('Mengunggah foto…');
      const x = await api('reports/photo', data);
      photoIds.push(x.id);
      dirty = true;
      renderPhotos();
      queueDraft();
    }
    status('Foto siap. Simpan draft atau kirim laporan untuk melampirkannya.');
  } catch (err) {
    error(err);
  } finally {
    uploading = false;
    controls.forEach(c => (c.disabled = false));
  }
}
function contentView(r) {
  const d = r.data;
  return `<div class="tablewrap"><table><thead><tr><th>Tugas / indikator</th><th>Hasil</th><th>Target / realisasi</th><th>Status</th></tr></thead><tbody>${d.tasks.map(t => `<tr><td>${esc(t.task)}<br><small>${t.kind === 'ongoing' ? 'Berkelanjutan' : 'Rutin'} · ${esc(t.category)} · ${esc(t.period)}${t.kpi ? ' · ' + esc(t.kpi) : ''}</small></td><td class="preline">${esc(t.result)}${t.evidence ? `<br><a href="${esc(t.evidence)}" target="_blank" rel="noopener">Bukti ↗</a>` : ''}</td><td>${esc(t.target || '—')} / ${esc(t.actual || '—')} ${esc(t.unit)}${t.due ? '<br><small>Tenggat ' + esc(t.due) + '</small>' : ''}</td><td>${esc(t.status)}</td></tr>`).join('')}</tbody></table></div><div class="report-summary">${[
    ['Kendala & bantuan', d.blockers],
    ['Refleksi', d.reflection],
    ['Prioritas besok', d.tomorrow],
    ['Rencana pekan ini', d.weekPlan],
    ['Capaian pekan ini', d.weekAchieved],
    ['Gap & pembelajaran', d.weekGap],
    ['Draft pekan depan', d.nextWeek],
    ['Alasan terlambat', d.lateReason],
  ]
    .filter(x => x[1])
    .map(([k, v]) => `<div><b>${k}</b><p class="preline">${esc(v)}</p></div>`)
    .join(
      '',
    )}</div>${d.photos?.length ? `<div class="report-photos">${d.photos.map(id => `<a href="/api/reports/photo/${esc(id)}" target="_blank" rel="noopener"><img loading="lazy" src="/api/reports/photo/${esc(id)}" alt="Bukti laporan"></a>`).join('')}</div>` : ''}`;
}
async function detail(id) {
  try {
    const x = await api('reports/detail?id=' + encodeURIComponent(id)),
      r = x.report;
    current = r;
    dirty = false;
    if (!$('#report-body')) return;
    $('#report-body').innerHTML = `
<div class="report-editor">
  <div class="report-editor-head">
    <button type="button" class="back-link" id="back-list">‹ Kembali ke daftar</button>
    <h3>Laporan ${esc(r.nickname)}</h3>
    <p class="note">${esc(r.date)} · ${esc(r.division)} · Versi ${r.version}</p>
  </div>
  <div class="report-status-strip">
    <span class="report-badge ${r.status}">${labels[r.status]}</span>
    ${r.late ? '<span class="note error">Submit terlambat</span>' : ''}
    ${r.reviewLate && !r.approved ? '<span class="note error">Review lewat batas</span>' : ''}
    ${x.canEdit ? '<button type="button" id="edit-report">Edit laporan</button>' : ''}
  </div>
  <details class="report-optional">
    <summary>Waktu &amp; approval</summary>
    <dl>
      <dt>Submit pertama</dt><dd>${stamp(r.first_submitted)}</dd>
      <dt>Submit terakhir</dt><dd>${stamp(r.submitted)}</dd>
      <dt>Batas review</dt><dd>${stamp(r.review_due)}</dd>
      <dt>Acknowledgement supervisor</dt><dd>${stamp(r.approved)}</dd>
      <dt>Approval HR</dt><dd>${stamp(r.acknowledged)}</dd>
    </dl>
  </details>
  ${contentView(r)}
  <section class="report-card">
    <div class="report-card-head">
      <div>
        <h4>Tinjauan &amp; arahan</h4>
        <p class="note">Setiap komentar tersimpan pada riwayat laporan.</p>
      </div>
    </div>
    <div class="report-review">${r.status !== 'draft' && (x.canReview || x.canAck || r.member === me.id) ? `${field('Feedback / arahan', '<textarea id="review-comment" maxlength="3000" placeholder="Contoh: Lanjutkan follow up teknisi, PIC Pak Dan, tenggat Jumat"></textarea>', 'Arahan konkret: tindak lanjut, PIC, tenggat.')}<div class="row"><button class="secondary" data-action="comment">Tambah komentar</button>${x.canReview && r.status === 'submitted' ? '<button data-action="supervisor_acknowledge">Acknowledge supervisor</button>' : ''}${x.canAck && r.status === 'approved' ? '<button data-action="hr_approve">Approve HR</button>' : ''}${(x.canReview || x.canAck) && ['submitted', 'approved', 'acknowledged'].includes(r.status) ? '<button class="secondary" data-action="revision">Minta revisi</button>' : ''}</div>` : '<p class="note">Laporan ini belum siap ditinjau.</p>'}</div>
  </section>
  ${config.aiAvailable ? '<button type="button" class="secondary" id="review-ai">Evaluasi kelengkapan dengan AI</button><div id="ai-output" class="ai-output" hidden></div>' : ''}
  <details class="report-optional">
    <summary>Riwayat audit (${x.events.length})</summary>
    ${x.events.map(e => `<details class="audit-event"><summary>v${e.version} · ${esc(e.action)} · ${esc(e.nickname)} · ${stamp(e.created)}</summary><p class="preline">${esc(e.comment || 'Tanpa komentar')}</p>${contentView(e.snapshot)}</details>`).join('')}
  </details>
</div>`;
    $('#back-list').onclick = list;
    if ($('#edit-report')) $('#edit-report').onclick = () => edit(r);
    document.querySelectorAll('[data-action]').forEach(
      b =>
        (b.onclick = async () => {
          const action = b.dataset.action,
            comment = $('#review-comment').value;
          if (
            ['supervisor_acknowledge', 'hr_approve', 'revision'].includes(action) &&
            !confirm(
              action === 'revision'
                ? 'Buka revisi? Approval dan acknowledgment versi ini akan dibatalkan, riwayat tetap tersimpan.'
                : `Konfirmasi ${action} untuk laporan ${r.nickname}?`,
            )
          )
            return;
          b.disabled = true;
          try {
            await api('reports/action', {id: r.id, version: r.version, action, comment});
            await detail(r.id);
            status('Tindakan tersimpan dalam riwayat.');
          } catch (e) {
            error(e);
            b.disabled = false;
          }
        }),
    );
    if ($('#review-ai')) $('#review-ai').onclick = () => ai({id: r.id});
  } catch (e) {
    error(e);
  }
}
async function ai(payload) {
  const out = $('#ai-output');
  out.hidden = false;
  out.textContent = 'AI sedang memeriksa teks…';
  try {
    const x = await api('reports/ai', payload);
    out.textContent = 'Saran AI · periksa sebelum digunakan\n\n' + x.answer;
  } catch (e) {
    out.textContent = e.message;
  }
}
async function assignments() {
  people = (await api('reports/people')).people;
  if (!$('#report-body')) return;
  $('#report-body').innerHTML =
    `<h3>Penugasan pelaporan</h3><p class="note">Peran ini terpisah dari akses profil HR. Pemilik menetapkan manager, chief dan HR. SPV/manager/General Manager/chief menangani divisi sendiri atau staf yang ditugaskan. Akses divisi terkait ditetapkan pemilik di bawah; jabatan tidak memberi akses semua divisi. Tanpa penugasan, staf belum dapat submit. Persetujuan laporan sendiri tidak diizinkan.</p><div class="tablewrap"><table><thead><tr><th>Staf</th><th>Divisi</th><th>Peran</th><th>Supervisor</th><th>Aktif</th><th></th></tr></thead><tbody>${people
      .map(
        p =>
          `<tr data-staff="${staffGroup(p.category)}" data-member="${p.id}"><td><b>${staffNameLabel(p.nickname)}</b><br><small>${esc(p.employee)} · ${esc(p.status)}</small></td><td><select data-field="division"><option value="">Pilih divisi</option>${opts(config.divisions, p.division)}</select></td><td><select data-field="level">${opts(config.levels, p.level || 'staff')}</select></td><td><select data-field="supervisor"><option value="">SPV divisi / manager</option>${opts(
            people
              .filter(
                x =>
                  x.id !== p.id &&
                  ['spv', 'manager', 'general_manager', 'chief', 'hr'].includes(x.level),
              )
              .map(x => [x.id, x.nickname]),
            p.supervisor,
          )}</select></td><td><input type="checkbox" data-field="enabled" ${p.enabled !== 0 ? 'checked' : ''} aria-label="Pelaporan aktif"></td><td><button data-save-person>Simpan</button></td></tr>`,
      )
      .join('')}</tbody></table></div><div id="report-access"></div>`;
  mountStaffFilters(document.querySelector('#report-body table'));
  if (config.canOwner) await accessEditor();
  document.querySelectorAll('[data-save-person]').forEach(
    b =>
      (b.onclick = async () => {
        const tr = b.closest('tr'),
          data = {member: tr.dataset.member};
        tr.querySelectorAll('[data-field]').forEach(
          e => (data[e.dataset.field] = e.type === 'checkbox' ? e.checked : e.value),
        );
        b.disabled = true;
        try {
          await api('reports/people', data);
          config = await api('reports/config');
          await assignments();
          status('Penugasan tersimpan.');
        } catch (e) {
          error(e);
          b.disabled = false;
        }
      }),
  );
}
function calendar() {
  const cal = config.calendar;
  if (!$('#report-body')) return;
  $('#report-body').innerHTML =
    `<h3>Kalender Ubu & review</h3><p class="note">Dasar nasional: 25 Des 2026, 1 Jan & 5 Jan 2027. Oktober–November tidak ada libur nasional. 24 Des adalah cuti bersama, belum otomatis diadopsi. HR dapat menambah/menghapus tanggal sesuai kebijakan dan roster Ubu. <a href="/blog/libur-oktober-2026-januari-2027" target="_blank">Baca sumber & artikel ↗</a></p><p class="note">Batas submit tetap 20.00 WIB setiap tanggal laporan. Batas review 09.00 WIB pada hari kerja berikutnya. Perubahan kalender berlaku untuk laporan yang baru dikirim.</p><form id="calendar-form"><div class="row">${['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d, i) => `<label class="check"><input type="checkbox" name="day" value="${i}" ${cal.reviewDays.includes(i) ? 'checked' : ''}>${d}</label>`).join('')}</div><label>Tanggal libur (satu YYYY-MM-DD per baris)<textarea id="holidays">${esc(cal.holidays.join('\n'))}</textarea></label><p><button>Simpan kalender</button></p></form>`;
  $('#calendar-form').onsubmit = async e => {
    e.preventDefault();
    try {
      await api('reports/calendar', {
        holidays: $('#holidays').value.split(/\s+/).filter(Boolean),
        reviewDays: [...e.target.querySelectorAll('[name=day]:checked')].map(x => +x.value),
      });
      config = await api('reports/config');
      status('Kalender tersimpan.');
    } catch (err) {
      error(err);
    }
  };
}
let kpiRows = [];
async function kpi() {
  const x = await api('reports/kpi?month=' + month);
  kpiRows = x.rows.filter(r => !division || r.division === division);
  if (!$('#report-body')) return;
  $('#report-body').innerHTML =
    `${filters('<button id="export-kpi" class="secondary">CSV KPI</button><button id="export-reports" class="secondary">CSV detail tugas</button><button id="print-kpi" class="secondary">Cetak</button>')}<p class="note">Cakupan = laporan terkirim ÷ hari wajib laporan dari HR. Tepat waktu memakai submit pertama. Approval/acknowledgment menunjukkan versi terkini. Data dihitung langsung; tidak ada skor AI.</p><div class="tablewrap"><table class="kpi-table"><thead><tr><th>Nama / divisi</th><th>Terkirim / wajib</th><th>Tepat waktu</th><th>Ack SPV</th><th>Approval HR</th><th>Review tepat waktu</th><th>Cakupan</th><th>Belum lapor</th>${config.canHR ? '<th>Data HR</th>' : ''}</tr></thead><tbody>${kpiRows.map(r => `<tr><td><b>${staffNameLabel(r.nickname)}</b><br><small>${esc(r.division)}</small></td><td>${r.submitted} / ${r.expected ?? '—'}</td><td>${r.onTime}</td><td>${r.approved}</td><td>${r.acknowledged}</td><td>${r.reviewOnTime}</td><td>${r.coverage === null ? '—' : r.coverage + '%'}</td><td>${r.missing ?? '—'}</td>${config.canHR ? `<td><button class="secondary" data-hr="${r.id}">Isi / lihat</button></td>` : ''}</tr>`).join('') || '<tr><td colspan="9">Belum ada staf dengan penugasan aktif.</td></tr>'}</tbody></table></div><p class="note">Hari wajib harus disesuaikan roster, cuti, tanggal bergabung dan periode yang sudah berjalan. Cakupan dapat melebihi 100% jika hari wajib belum diperbarui. Absensi dan skor individu belum terintegrasi Mekari. Skor disiplin (target ≥85%) dan KPI individu (target ≥90%) diisi HR berdasarkan penilaian yang disahkan, bukan jumlah tugas Done.</p>${config.canHR ? `<details><summary>Rekap disiplin HR (format laporan bulanan)</summary><div class="tablewrap"><table><thead><tr><th>Nama</th><th>Presence</th><th>Daily report</th><th>WFH</th><th>Cuti</th><th>Sakit</th><th>Late</th><th>Late permit</th><th>No absen</th><th>No permit</th><th>Disiplin %</th><th>KPI %</th></tr></thead><tbody>${kpiRows.map(r => `<tr><td>${staffNameLabel(r.nickname)}</td><td>${r.hr?.presence ?? '—'}</td><td>${r.submitted}</td>${['wfh', 'leave', 'sick', 'late', 'latePermit', 'noAbsen', 'noPermit', 'disciplineScore', 'individualKpi'].map(k => `<td>${r.hr?.[k] ?? '—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>` : ''}<div id="hr-editor"></div>`;
  bindFilters(kpi);
  $('#export-kpi').onclick = () =>
    csv('ubu-kpi-' + month, [
      [
        'Nama',
        'Divisi',
        'Bulan',
        'Hari wajib',
        'Laporan',
        'Tepat waktu',
        'Ack SPV',
        'Approval HR',
        'Review tepat waktu',
        'Cakupan %',
        'Belum lapor',
        ...(config.canHR
          ? [
              'Presence',
              'WFH',
              'Cuti',
              'Sakit',
              'Late',
              'Late Permit',
              'No Absen',
              'No Permit',
              'Disiplin %',
              'KPI %',
              'Catatan HR',
            ]
          : []),
      ],
      ...kpiRows.map(r => [
        r.nickname,
        r.division,
        month,
        r.expected,
        r.submitted,
        r.onTime,
        r.approved,
        r.acknowledged,
        r.reviewOnTime,
        r.coverage,
        r.missing,
        ...(config.canHR
          ? [
              'presence',
              'wfh',
              'leave',
              'sick',
              'late',
              'latePermit',
              'noAbsen',
              'noPermit',
              'disciplineScore',
              'individualKpi',
              'note',
            ].map(k => r.hr?.[k])
          : []),
      ]),
    ]);
  $('#print-kpi').onclick = () => window.print();
  $('#export-reports').onclick = async () => {
    try {
      const rr = (await api('reports/list?month=' + month)).reports.filter(
        r => r.submitted && (!division || division === r.division),
      );
      csv('ubu-tugas-' + month, [
        [
          'Tanggal',
          'Nama',
          'Divisi',
          'Status laporan',
          'Versi',
          'ID tugas',
          'Jenis',
          'Tugas',
          'Hasil',
          'Kategori',
          'Periode',
          'Status tugas',
          'KPI',
          'Target',
          'Realisasi',
          'Satuan',
          'Tenggat',
          'Bukti',
          'Refleksi',
          'Prioritas besok',
          'Capaian pekan',
          'Gap pekan',
          'Rencana pekan depan',
          'Submit pertama',
          'Ack SPV',
          'Approval HR',
        ],
        ...rr.flatMap(r =>
          r.data.tasks.map(t => [
            r.date,
            r.nickname,
            r.division,
            labels[r.status],
            r.version,
            t.taskId,
            t.kind,
            t.task,
            t.result,
            t.category,
            t.period,
            t.status,
            t.kpi,
            t.target,
            t.actual,
            t.unit,
            t.due,
            t.evidence,
            r.data.reflection,
            r.data.tomorrow,
            r.data.weekAchieved,
            r.data.weekGap,
            r.data.nextWeek,
            stamp(r.first_submitted),
            stamp(r.approved),
            stamp(r.acknowledged),
          ]),
        ),
      ]);
    } catch (e) {
      error(e);
    }
  };
  document
    .querySelectorAll('[data-hr]')
    .forEach(b => (b.onclick = () => hrEditor(kpiRows.find(r => r.id === b.dataset.hr))));
}
function hrEditor(r) {
  const h = r.hr || {};
  $('#hr-editor').innerHTML =
    `<form id="hr-form" class="panel"><h3>Data HR · ${esc(r.nickname)} · ${month}</h3><p class="note">Kosong berarti belum tersedia; 0 berarti sudah dikonfirmasi nol. Kehadiran berasal dari data HR, bukan disimpulkan dari submit.</p><div class="grid">${[
      ['expected', 'Hari wajib laporan'],
      ['presence', 'Presence'],
      ['wfh', 'WFH'],
      ['leave', 'Cuti'],
      ['sick', 'Sakit'],
      ['late', 'Late'],
      ['latePermit', 'Late permit'],
      ['noAbsen', 'No absen'],
      ['noPermit', 'No permit'],
      ['disciplineScore', 'Skor disiplin (%)'],
      ['individualKpi', 'KPI individu (%)'],
    ]
      .map(
        ([k, n]) =>
          `<label>${n}<input type="number" name="${k}" min="0" max="${k.includes('Score') || k === 'individualKpi' ? 100 : 31}" step="${k.includes('Score') || k === 'individualKpi' ? '.1' : '1'}" value="${h[k] ?? ''}"></label>`,
      )
      .join(
        '',
      )}</div>${text('note', 'Sumber data / catatan penilaian', h.note, 'Mis. Mekari + rekap HR tanggal ...')}<p><button>Simpan data HR</button></p></form>`;
  $('#hr-form').scrollIntoView({behavior: 'smooth', block: 'center'});
  $('#hr-form').onsubmit = async e => {
    e.preventDefault();
    try {
      await api('reports/hr-month', {
        member: r.id,
        month,
        data: Object.fromEntries(new FormData(e.target)),
      });
      await kpi();
      status('Data HR tersimpan dengan riwayat perubahan.');
    } catch (err) {
      error(err);
    }
  };
}
function csv(name, data) {
  const safe = v => {
    let s = String(v ?? '');
    if (/^[\s]*[=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const blob = new Blob(['\ufeff' + data.map(r => r.map(safe).join(',')).join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  });
  const a = document.createElement('a'),
    url = URL.createObjectURL(blob);
  a.href = url;
  a.download = name + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function guide() {
  if (!$('#report-body')) return;
  $('#report-body').innerHTML =
    `<h3>Hasil, refleksi, tindak lanjut</h3><p>Pilih <b>Rutin / checklist</b> untuk kegiatan berulang; gunakan tombol Pakai checklist agar hasil hari sebelumnya tidak tersalin. Untuk proyek, pilih <b>Berkelanjutan</b>, lalu gunakan Lanjutkan tugas saat mengisi laporan berikutnya. ID yang sama menyatukan riwayat. Progress tugas menampilkan hasil terbaru, tenggat, dan perubahan antar tanggal. Laporan lama tanpa ID tidak digabung otomatis.</p><p>Isi singkat dengan bukti nyata. Contoh: “Selesai inspeksi 8/10 kamar; 2 menunggu spare part. PIC Adi, target besok 14.00.”</p><div class="tablewrap"><table><tr><th>Ritme</th><th>Isi</th></tr><tr><td>Harian</td><td>Tugas, hasil, kendala, refleksi dan prioritas besok.</td></tr><tr><td>Jumat</td><td>Daily + capaian pekan, gap/pembelajaran, draft pekan depan.</td></tr><tr><td>Senin</td><td>Daily + konfirmasi rencana pekan ini, dengan draft Jumat sebagai referensi.</td></tr></table></div><p>Draft → Kirim → Acknowledgement supervisor → Approval HR. Revisi membuka versi baru dan membatalkan approval versi terkini. Semua riwayat tetap tersedia.</p><p>Atlassian menggunakan <a href="https://www.atlassian.com/team-playbook/plays/weekly-team-updates" target="_blank" rel="noopener">Week Ahead dan Weekly Wrap</a>; GitLab menggunakan <a href="https://handbook.gitlab.com/handbook/engineering/ai/ai-coding/how-we-work/async-updates/" target="_blank" rel="noopener">weekly async updates</a>. Ubu mengadaptasi fokus hasil, hambatan, prioritas dan feedback. Approval SPV dan approval HR merupakan alur internal Ubu.</p><p class="note">Referensi internal: template Daily Report Oktober 2026 dan slide HR September 2026, khususnya discipline performance (slide 136–137). Rekap modul ini mendukung bagian daily report/discipline; headcount, recruitment, dan data absensi memerlukan sumber HR terpisah. Data lama tidak diimpor sebagai laporan terverifikasi. Pengingat email/WhatsApp belum diaktifkan.</p>`;
}
async function reusableTasks(date, ctx) {
  const all = (await api('reports/progress')).tasks;
  if ($('#report-date')?.value !== date) return;
  const ongoing = all
    .filter(t => t.member === me.id)
    .map(g => ({...g, latest: g.history.filter(h => h.date < date).at(-1)}))
    .filter(g => g.latest && g.latest.status !== 'Done');
  const routines = [];
  const seen = new Set();
  for (const r of ctx.recent)
    for (const t of r.data.tasks || []) {
      if (t.kind === 'ongoing' || seen.has(t.task.toLowerCase())) continue;
      seen.add(t.task.toLowerCase());
      routines.push(t);
    }
  const host = $('#reuse-tasks');
  host.innerHTML = `<details ${ongoing.length ? 'open' : ''}><summary>Lanjutkan pekerjaan / pakai checklist</summary><p class="note">Tugas berkelanjutan memakai ID yang sama. Isi hasil terbaru hari ini. Checklist rutin mulai kembali dengan hasil kosong.</p><div class="tablewrap"><table><tbody>${ongoing.map((g, i) => `<tr><td><b>${esc(g.latest.task)}</b><br><small>${esc(g.latest.date)} · ${esc(g.latest.result)}</small></td><td><button type="button" class="secondary" data-continue="${i}">Lanjutkan tugas</button></td></tr>`).join('')}${
    routines
      .slice(0, 20)
      .map(
        (t, i) =>
          `<tr><td>${esc(t.task)}<br><small>Checklist rutin</small></td><td><button type="button" class="secondary" data-routine="${i}">Pakai checklist</button></td></tr>`,
      )
      .join('') || '<tr><td>Belum ada tugas sebelumnya. Tambahkan tugas pertama di bawah.</td></tr>'
  }</tbody></table></div></details>`;
  const add = (t, ongoing) => {
    const entries = [...document.querySelectorAll('.task-entry')];
    if (ongoing && entries.some(e => e.querySelector('[name=taskId]').value === t.taskId))
      return status('Tugas ini sudah ada di laporan.');
    const empty = entries.find(
      e => !e.querySelector('[name=task]').value && !e.querySelector('[name=result]').value,
    );
    if (entries.length >= 20 && !empty) return status('Maksimal 20 tugas.');
    const row = taskRow({
      ...t,
      taskId: ongoing ? t.taskId : crypto.randomUUID(),
      kind: ongoing ? 'ongoing' : 'routine',
      result: '',
      actual: '',
      evidence: '',
      status: 'In Progress',
      due: ongoing ? t.due : '',
    });
    if (empty) empty.outerHTML = row;
    else $('#task-list').insertAdjacentHTML('beforeend', row);
    taskBindings();
    renumberTasks();
    dirty = true;
    queueDraft();
    status('Tugas ditambahkan. Isi hasil/progress hari ini.');
  };
  host
    .querySelectorAll('[data-continue]')
    .forEach(b => (b.onclick = () => add(ongoing[+b.dataset.continue].latest, true)));
  host
    .querySelectorAll('[data-routine]')
    .forEach(b => (b.onclick = () => add(routines[+b.dataset.routine], false)));
}
async function progressView() {
  const tasks = (await api('reports/progress')).tasks;
  const host = $('#report-body');
  if (!host) return;
  host.innerHTML = `<h3>Progress tugas</h3><p class="note">Satu tugas, satu riwayat. Status terbaru berdasarkan tanggal laporan, termasuk yang masih menunggu review. Kegiatan rutin tidak dihitung sebagai proyek. Tugas lama tanpa ID belum masuk di sini.</p><div class="report-filters"><label>Cari tugas / PIC<input id="progress-search" type="search" placeholder="Nama, tugas, divisi"></label><label>Status<select id="progress-state"><option value="open">Belum selesai</option><option value="all">Semua</option><option value="Done">Done</option><option value="overdue">Lewat tenggat</option></select></label></div><div id="progress-list"></div><div id="progress-detail"></div>`;
  const overdue = t => t.status !== 'Done' && t.due && t.due < dateNow();
  const draw = () => {
    const q = $('#progress-search').value.toLowerCase(),
      state = $('#progress-state').value,
      shown = tasks.filter(
        t =>
          (state === 'all' ||
            (state === 'open' && t.status !== 'Done') ||
            (state === 'Done' && t.status === 'Done') ||
            (state === 'overdue' && overdue(t))) &&
          `${t.task} ${t.nickname} ${t.division}`.toLowerCase().includes(q),
      );
    $('#progress-list').innerHTML =
      `<p class="note">${shown.length} tugas</p><div class="tablewrap"><table><thead><tr><th>Tugas / PIC</th><th>Hasil terbaru</th><th>Status / tenggat</th><th></th></tr></thead><tbody>${shown.map(t => `<tr><td><b>${esc(t.task)}</b><br><small>${esc(t.nickname)} · ${esc(t.division)}</small></td><td><div class="result-preview">${esc(t.result)}</div><small>${esc(t.date)}</small></td><td>${esc(t.status)}<br><small class="${overdue(t) ? 'error' : ''}">${esc(t.due || 'Tanpa tenggat')}${overdue(t) ? ' · Terlambat' : ''}</small></td><td><button class="secondary" data-history="${esc(t.id)}">Riwayat (${t.history.length})</button></td></tr>`).join('') || '<tr><td colspan="4">Belum ada tugas untuk pilihan ini.</td></tr>'}</tbody></table></div>`;
    host.querySelectorAll('[data-history]').forEach(
      b =>
        (b.onclick = () => {
          const t = tasks.find(t => t.id === b.dataset.history),
            area = $('#progress-detail');
          area.innerHTML = `<h4>${esc(t.task)} · ${esc(t.nickname)}</h4><p class="note">ID ${esc(t.taskId)}</p><div class="tablewrap"><table><thead><tr><th>Tanggal</th><th>Hasil / perubahan</th><th>Status tugas</th><th>Tenggat</th><th>Review</th></tr></thead><tbody>${[
            ...t.history,
          ]
            .reverse()
            .map(
              h =>
                `<tr><td><button class="text-button" data-progress-report="${esc(h.report)}">${esc(h.date)}</button></td><td class="preline">${esc(h.result)}<br><small>Target ${esc(h.target || '—')} · Realisasi ${esc(h.actual || '—')} ${esc(h.unit)}</small></td><td>${esc(h.status)}</td><td>${esc(h.due || '—')}</td><td>${esc(labels[h.reportStatus])}</td></tr>`,
            )
            .join(
              '',
            )}</tbody></table></div>${config.aiAvailable ? '<button id="progress-ai" class="secondary">Ringkas perubahan dengan AI</button><div id="ai-output" class="ai-output" hidden></div>' : ''}`;
          area
            .querySelectorAll('[data-progress-report]')
            .forEach(b => (b.onclick = () => detail(b.dataset.progressReport)));
          if ($('#progress-ai')) $('#progress-ai').onclick = () => ai({progressId: t.id});
          area.scrollIntoView({behavior: 'smooth', block: 'start'});
        }),
    );
  };
  $('#progress-search').oninput = draw;
  $('#progress-state').onchange = draw;
  draw();
}
async function accessEditor() {
  const grants = (await api('reports/access')).grants,
    host = $('#report-access');
  host.innerHTML = `<h4>Akses divisi terkait · khusus pemilik</h4><p class="note">Tambahan untuk membaca atau mereview divisi lain. Finance hanya dibuka melalui penugasan yang sesuai atau izin di sini. HR tetap mendapat rekap disiplin tanpa otomatis melihat isi laporan finance.</p><form id="access-form"><label>Anggota<select id="access-member">${opts(
    people.map(p => [p.id, p.nickname]),
    '',
  )}</select></label><div id="access-options"></div><button>Simpan akses tambahan</button></form>`;
  const draw = () => {
    const selected = grants.find(g => g.member === $('#access-member').value)?.access || [];
    $('#access-options').innerHTML =
      `<div class="tablewrap"><table><thead><tr><th>Divisi</th><th>Akses tambahan</th></tr></thead><tbody>${config.divisions
        .map(d => {
          const g = selected.find(x => x.division === d);
          return `<tr><td>${esc(d)}</td><td><select data-access-division="${esc(d)}">${opts(
            [
              ['none', 'Tidak ada'],
              ['read', 'Baca'],
              ['review', 'Baca & review'],
            ],
            g ? (g.review ? 'review' : 'read') : 'none',
          )}</select></td></tr>`;
        })
        .join('')}</tbody></table></div>`;
  };
  $('#access-member').onchange = draw;
  draw();
  $('#access-form').onsubmit = async e => {
    e.preventDefault();
    const button = e.target.querySelector('button');
    button.disabled = true;
    try {
      const access = [...host.querySelectorAll('[data-access-division]')]
        .filter(x => x.value !== 'none')
        .map(x => ({division: x.dataset.accessDivision, review: x.value === 'review'}));
      await api('reports/access', {member: $('#access-member').value, access});
      const member = $('#access-member').value;
      await accessEditor();
      $('#access-member').value = member;
      $('#access-member').dispatchEvent(new Event('change'));
      status('Akses tambahan tersimpan.');
    } catch (e) {
      error(e);
    } finally {
      button.disabled = false;
    }
  };
}
