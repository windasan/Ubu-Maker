import {can} from './core.js';
import {staffGroup} from './directory-tools.js';
import {esc, api, session} from './core.js';
import {openHrDesk} from './hr-desk.js';
import {openEmployment} from './employment.js';

export const isUncertainHrAction = e =>
  e?.kind === 'network' || (e?.kind === 'response' && (e.status === 200 || e.status >= 500));

export async function openHrWork() {
  const host = document.querySelector('#content');
  const view = Symbol('hr-work');
  host.hrWorkView = view;
  const alive = () => host.isConnected !== false && host.hrWorkView === view;
  const field = (label, name, type = 'text', required = true) =>
    `<label>${label}<input name="${name}" type="${type}" ${required ? 'required' : ''}></label>`;
  const options = a => a.map(v => `<option>${esc(v)}</option>`).join('');
  const controls = {
    'Penjualan villa': [
      'Operasional · Telusuri pencarian tanggal, ketersediaan dan harga hingga ringkasan pemesanan.',
      'Operasional · Periksa konfirmasi, pembatalan, dan tindak lanjut pembayaran dengan transaksi uji.',
      'Keamanan · Dengan akun uji, periksa apakah rincian reservasi hanya dapat dilihat pemiliknya dan petugas berwenang.',
      'Keamanan · Periksa akses admin, data tamu pada notifikasi, dan prosedur penanganan insiden.',
    ],
    'Organisasi UVI': [
      'Operasional · Periksa alur verifikasi, laporan, dan persetujuan dari sisi pegawai serta HR.',
      'Operasional · Periksa penyimpanan formulir, peringatan gagal dan pemulihan pekerjaan.',
      'Keamanan · Periksa pembatasan data HR dan ekspor menggunakan akun uji dengan peran berbeda.',
      'Keamanan · Periksa pencabutan akses, catatan perubahan dan tindak lanjut insiden.',
    ],
  };
  const state = {
    villa: {term: '', category: '', limit: 10, sort: '', reverse: false},
    staff: {term: '', category: 'Office', limit: 10, sort: '', reverse: false},
  };
  let data;
  const visible = () =>
    new Set([...host.querySelectorAll('[data-hr-section][open]')].map(el => el.dataset.hrSection));
  const section = (key, label, count, html, opened) =>
    `<details class="hr-fold" data-hr-section="${key}" ${opened.has(key) ? 'open' : ''}><summary><span>${label}</span>${count == null ? '' : `<small class="hr-count">${count}</small>`}</summary><div class="hr-fold-body">${html}</div></details>`;
  const current = () => Math.floor(Date.now() / 1000);
  const canInvite = r =>
    r.active && r.member && !r.confirmed && !r.password_changed && r.phone && r.employee;
  function statusOf(r) {
    if (!r.active) return ['Nonaktif', 'muted'];
    if (r.confirmed) return ['Terverifikasi', 'good'];
    if (r.password_changed) return ['Perlu konfirmasi profil', 'pending'];
    if (r.expires < 0) return ['Draf belum aktif', 'pending'];
    if (r.expires > current()) return ['Undangan aktif', 'good'];
    if (!r.member) return [r.employee ? 'Belum ada akun' : 'Menunggu ID', 'pending'];
    if (!r.phone && !r.email) return ['Belum ada kontak', 'pending'];
    return ['Belum verifikasi', 'pending'];
  }
  const waiting = isUncertainHrAction;
  async function readState() {
    for (let i = 0; i < 2; i++) {
      try {
        return await api('hr-work/state', undefined, {
          signal: globalThis.AbortSignal?.timeout?.(10000),
        });
      } catch (e) {
        if (
          i ||
          (!waiting(e) && ![502, 503, 504].includes(e?.status)) ||
          globalThis.navigator?.onLine === false
        )
          throw e;
        await new Promise(resolve => setTimeout(resolve, 320));
        if (!alive()) throw e;
      }
    }
  }
  function tell(message, {error = false, retry = false, focus = false} = {}) {
    if (!alive()) return;
    const n = host.querySelector('#hr-notice');
    n.replaceChildren();
    n.hidden = false;
    n.classList.toggle('hr-notice-error', error);
    const copy = document.createElement('span');
    copy.textContent = message;
    n.append(copy);
    if (retry) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'secondary';
      b.textContent = 'Muat ulang daftar';
      b.onclick = () => refresh();
      n.append(b);
    }
    if (focus) n.scrollIntoView({block: 'nearest'});
  }
  function prettyError(e) {
    if (waiting(e))
      return globalThis.navigator?.onLine === false
        ? 'Tidak ada koneksi internet. Periksa koneksi lalu coba lagi.'
        : 'Koneksi ke UbuMaker belum stabil. Coba muat ulang daftar.';
    if (e?.status === 401) return 'Sesi sudah berakhir. Masuk kembali untuk membuka daftar.';
    return e?.message || 'Daftar belum dapat dimuat.';
  }
  function base(markup = '') {
    host.innerHTML =
      '<section class="hr-work-view"><div class="hr-work-heading"><h3>Pegawai & audit platform</h3></div><div id="hr-notice" class="hr-work-notice" role="status" hidden></div>' +
      markup +
      '</section>';
  }
  function ledger(rows, key) {
    if (!rows.some(r => staffGroup(r.category) === state[key].category)) state[key].category = '';
    const groups = [...new Set(rows.map(r => staffGroup(r.category)))];
    return `<div data-ledger="${key}"><div class="hr-ledger-filters"><input type="search" aria-label="${key === 'villa' ? 'Cari tuan rumah atau vila' : 'Cari nama, ID atau divisi'}" placeholder="${key === 'villa' ? 'Cari nama atau vila' : 'Cari nama / ID'}" value="${esc(state[key].term)}">${key === 'staff' ? '<select aria-label="Kategori pegawai"><option value="">Semua kategori</option>' + groups.map(g => `<option ${g === state[key].category ? 'selected' : ''}>${esc(g)}</option>`).join('') + '</select>' : ''}</div><table class="hr-ledger" data-no-auto-sort><thead><tr><th scope="col"><button type="button" class="text-button" data-ledger-sort="name">Pegawai ↕</button></th><th scope="col"><button type="button" class="text-button" data-ledger-sort="status">Status ↕</button></th><th scope="col">Aksi</th></tr></thead><tbody>${ledgerRows(rows, key).html}</tbody></table><div class="hr-ledger-footer"><small role="status" data-count></small><button type="button" class="secondary" data-more hidden>Tampilkan lagi</button></div></div>`;
  }
  function ledgerRows(rows, key) {
    const pref = state[key],
      term = pref.term.trim().toLocaleLowerCase('id');
    const filtered = rows.filter(
      r =>
        (!pref.category || staffGroup(r.category) === pref.category) &&
        (!term ||
          [r.name, r.employee, r.unit].some(v =>
            String(v || '')
              .toLocaleLowerCase('id')
              .includes(term),
          )),
    );
    if (pref.sort) {
      const sortValue = r => (pref.sort === 'status' ? statusOf(r)[0] : r.name || '');
      filtered.sort(
        (a, b) =>
          String(sortValue(a)).localeCompare(String(sortValue(b)), 'id', {sensitivity: 'base'}) *
          (pref.reverse ? -1 : 1),
      );
    }
    const items = filtered.slice(0, pref.limit);
    const html =
      items
        .map(r => {
          const [status, tone] = statusOf(r),
            group = staffGroup(r.category);
          const subtitle = (
            key === 'villa'
              ? [r.unit || 'Vila belum diisi', r.employee]
              : [r.employee, group, r.unit]
          )
            .filter(Boolean)
            .join(' · ');
          return `<tr data-staff="${esc(group)}"><td><span class="hr-name" title="${esc(r.name)}">${esc(r.name)}${group === 'Internship' ? ' (i)' : ''}</span><small>${esc(subtitle || 'Menunggu ID')}</small></td><td><span class="hr-state is-${tone}">${status}</span></td><td><button type="button" class="secondary" data-person="${esc(r.id)}" aria-label="Detail ${esc(r.name)}">Detail</button></td></tr>`;
        })
        .join('') || '<tr><td colspan="3">Tidak ada pegawai yang cocok.</td></tr>';
    return {html, num: items.length, total: filtered.length};
  }
  function bindLedger(rows, key) {
    const root = host.querySelector(`[data-ledger="${key}"]`);
    if (!root) return;
    const search = root.querySelector('input'),
      category = root.querySelector('select'),
      more = root.querySelector('[data-more]');
    const update = () => {
      const s = ledgerRows(rows, key);
      root.querySelector('tbody').innerHTML = s.html;
      root.querySelector('[data-count]').textContent = `${s.num} dari ${s.total} pegawai`;
      more.hidden = s.num >= s.total;
    };
    search.oninput = () => {
      state[key].term = search.value;
      state[key].limit = 10;
      update();
    };
    if (category)
      category.onchange = () => {
        state[key].category = category.value;
        state[key].limit = 10;
        update();
      };
    more.onclick = () => {
      state[key].limit += 10;
      update();
    };
    const headers = [...root.querySelectorAll('[data-ledger-sort]')];
    const updateHeaders = () =>
      headers.forEach(b => {
        const th = b.parentElement;
        if (state[key].sort === b.dataset.ledgerSort)
          th.setAttribute('aria-sort', state[key].reverse ? 'descending' : 'ascending');
        else th.removeAttribute('aria-sort');
      });
    for (const button of headers)
      button.onclick = () => {
        const kind = button.dataset.ledgerSort;
        state[key].reverse = state[key].sort === kind && !state[key].reverse;
        state[key].sort = kind;
        updateHeaders();
        update();
      };
    updateHeaders();
    root.onclick = e => {
      const id = e.target.closest('[data-person]')?.dataset.person;
      if (id)
        showPerson(
          rows.find(r => r.id === id),
          key,
        );
    };
    update();
  }
  function assignment(a) {
    let saved = [];
    try {
      const parsed = JSON.parse(a.response);
      if (Array.isArray(parsed)) saved = parsed;
    } catch {}
    const questions = controls[a.scope] || [],
      edit = questions.length > 0 && a.mine && a.status === 'Ditugaskan';
    return `<details class="hr-task"><summary><span>${esc(a.scope)}<small>${esc(a.name || a.nickname || 'Pegawai')}</small></span><span class="hr-state ${a.status === 'Selesai' ? 'is-good' : 'is-pending'}">${esc(a.status)}</span></summary><p class="note">Tenggat ${esc(a.due)}${a.brief ? ' · ' + esc(a.brief) : ''}</p><form data-answer="${esc(a.id)}">${questions
      .map((q, i) => {
        const r = saved[i];
        return `<fieldset><legend>${esc(q)}</legend>${edit ? `<label>Hasil<select name="rating${i}">${options(['Memenuhi', 'Perlu perbaikan', 'Belum diuji'])}</select></label><label>Bukti atau kendala (hindari data tamu dan kredensial)<textarea name="evidence${i}" required maxlength="1200"></textarea></label><label>Rencana perbaikan<textarea name="plan${i}" maxlength="1200"></textarea></label>${field('PIC perbaikan', 'owner' + i, 'text', false)}${field('Target perbaikan', 'target' + i, 'date', false)}` : r ? `<p>${esc(r.rating)} · ${esc(r.evidence)}</p><p>${esc(r.plan)} ${esc(r.owner)} ${esc(r.target)}</p>` : 'Menunggu jawaban.'}</fieldset>`;
      })
      .join('')}${edit ? '<button>Kirim hasil audit</button>' : ''}</form></details>`;
  }
  function paint(x, opened) {
    data = x;
    const villas = x.villaSender ? x.roster.filter(r => r.category.startsWith('Villa ')) : [];
    const villa = x.villaSender
      ? section(
          'villa',
          'Undangan WA tuan rumah',
          villas.length,
          '<p class="note">Buka <b>Detail</b> untuk menyiapkan pesan. Setelah dikirim, pilih <b>Sudah dikirim</b> untuk mengaktifkan undangan selama 48 jam.</p>' +
            ledger(villas, 'villa'),
          opened,
        )
      : '';
    const staff = x.manager
      ? section(
          'staff',
          'Pegawai baru & verifikasi',
          x.roster.length,
          (x.emailConfigured === false
            ? '<p class="message error">Email verifikasi belum diaktifkan oleh pengelola. Pengiriman undangan email belum tersedia.</p>'
            : '') + ledger(x.roster, 'staff'),
          opened,
        )
      : '';
    const assign = x.canEmployment
      ? section(
          'assign',
          'Tugaskan audit platform',
          null,
          `<form data-assign><label>Platform<select name="scope">${options(Object.keys(controls))}</select></label><label>Penanggung jawab<select name="assignee" required><option value="">Pilih Office atau Internship</option>${x.people.map(p => `<option value="${esc(p.id)}">${esc(p.name)} · ${esc(p.employee)}</option>`).join('')}</select></label>${field('Batas pengisian', 'due', 'date')}<label>Halaman atau proses yang diperiksa<textarea name="brief" maxlength="1200"></textarea></label><button>Kirim tugas ke akun pegawai</button></form>`,
          opened,
        )
      : '';
    const tasks = section(
      'tasks',
      'Tugas audit platform',
      x.assignments.length,
      x.assignments.map(assignment).join('') || '<p class="note">Belum ada penugasan.</p>',
      opened,
    );
    base(villa + staff + assign + tasks);
    bindLedger(villas, 'villa');
    bindLedger(x.roster, 'staff');
    for (const f of host.querySelectorAll('form'))
      f.onsubmit = e => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(f));
        if (f.hasAttribute('data-answer'))
          return send(
            'respond',
            {
              id: f.dataset.answer,
              items: [0, 1, 2, 3].map(i =>
                Object.fromEntries(
                  ['rating', 'evidence', 'plan', 'owner', 'target'].map(k => [k, v[k + i]]),
                ),
              ),
            },
            e.submitter,
          );
        return send('assign', v, e.submitter);
      };
  }
  async function refresh(message = '') {
    if (!alive()) return;
    const opened = visible();
    if (!data)
      base('<p class="note" role="status" id="hr-loading">Memuat daftar dan tugas audit…</p>');
    try {
      const x = await readState();
      if (!alive()) return;
      paint(x, opened);
      if (message) tell(message, {focus: true});
    } catch (e) {
      if (!alive()) return;
      host.querySelector('#hr-loading')?.remove();
      tell(message ? message + ' Daftar belum berhasil dimuat ulang.' : prettyError(e), {
        error: !message,
        retry: true,
        focus: !!message,
      });
    }
  }
  function showPerson(r, key) {
    if (!r) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'employee-dialog hr-person-dialog';
    const [label, tone] = statusOf(r),
      isVilla = r.category.startsWith('Villa '),
      hasDraft = r.active && r.expires < 0;
    const inviteVilla =
      key === 'villa' && canInvite(r)
        ? `<button type="button" data-villa>${r.expires ? 'Buat draf pengganti' : 'Siapkan WhatsApp'}</button>`
        : '';
    const confirmVilla =
      key === 'villa' && hasDraft
        ? `<button type="button" class="secondary" data-confirm>Sudah dikirim</button>`
        : '';
    const villaLink =
      key === 'staff' && isVilla && data.villaSender
        ? '<button type="button" class="secondary" data-goto-villa>Buka undangan tuan rumah</button>'
        : '';
    const create =
      data.canEmployment && r.active && !r.member
        ? `<button type="button" data-id>${r.employee ? 'Siapkan akun' : 'Isi ID pegawai'}</button>`
        : '';
    const phone =
      r.active && r.member && !r.phone && (isVilla || !r.email)
        ? '<button type="button" class="secondary" data-phone>Isi WhatsApp</button>'
        : '';
    const invite =
      key === 'staff' &&
      r.active &&
      r.member &&
      !r.confirmed &&
      !r.password_changed &&
      !(isVilla && r.phone) &&
      (r.email || r.phone)
        ? `<button type="button" data-invite${r.email && data.emailConfigured === false ? ' disabled' : ''}>${r.email ? 'Kirim email verifikasi' : 'Siapkan undangan WA'}</button>`
        : '';
    const employment =
      key === 'staff' && data.canEmployment
        ? '<button type="button" class="secondary" data-employment>Ubah status pegawai</button>'
        : '';
    const setupHint =
      key === 'villa' && !r.member
        ? data.canEmployment
          ? 'Siapkan akun pegawai terlebih dahulu. Setelah akun siap, undangan WhatsApp dapat dibuat.'
          : 'Minta HR menyiapkan akun pegawai terlebih dahulu agar undangan WhatsApp dapat dibuat.'
        : '';
    dialog.innerHTML = `<h3>${esc(r.name)}</h3><p class="note">${[r.employee, staffGroup(r.category), r.unit].filter(Boolean).map(esc).join(' · ')}</p><p><span class="hr-state is-${tone}">${label}</span></p><div class="row">${inviteVilla}${confirmVilla}${villaLink}${create}${phone}${invite}${employment}<button type="button" class="secondary" data-close>Tutup</button></div><p role="status" data-dialog-status>${setupHint}</p>`;
    document.body.append(dialog);
    dialog.onclose = () => dialog.remove();
    const close = () => dialog.close(),
      bind = (attr, cb) => {
        const b = dialog.querySelector('[data-' + attr + ']');
        if (b) b.onclick = () => cb(b);
      };
    const transfer = () => {
      dialog.close();
      host.hrWorkView = null;
      return openHrDesk(session.me, r.id);
    };
    const showDraft = () => {
      const opened = host.querySelector('[data-hr-section="villa"]');
      if (opened) {
        opened.open = true;
        opened.querySelector('input').value = r.name;
        opened.querySelector('input').dispatchEvent(new Event('input'));
      }
      close();
      showPerson(r, 'villa');
    };
    bind('close', close);
    bind('goto-villa', showDraft);
    bind('employment', () => {
      close();
      const u = session.me;
      if (
        u?.directory?.hrDesk &&
        (['HR', 'HR & GA'].includes(u.organization?.department) || can(u, 'owner'))
      )
        host.hrWorkView = null;
      openEmployment(r.id, r.name, () => refresh('Status pegawai tersimpan.'));
    });
    bind('phone', () =>
      session.me?.directory?.hrDesk
        ? transfer()
        : (close(), tell('Buka Data HR, cari nama pegawai, lalu isi WhatsApp.', {focus: true})),
    );
    bind('id', b => {
      const employee = r.employee || prompt('Nomor pegawai yang ditetapkan HR');
      if (!employee) return;
      const phone = r.phone || prompt('Nomor WhatsApp (boleh dilengkapi kemudian)') || '';
      send('complete-id', {id: r.id, employee, phone}, b, dialog);
    });
    bind('confirm', b => send('villa-confirm', {id: r.id, version: r.version}, b, dialog));
    bind('invite', b => send('invite', {id: r.id}, b, dialog));
    bind('villa', b => openVillaDraft(r, b, dialog));
    dialog.showModal();
  }
  function actionError(e, dialog) {
    const message = waiting(e)
      ? 'Koneksi terputus. Hasil tindakan belum bisa dipastikan. Muat ulang daftar sebelum mencoba lagi.'
      : prettyError(e);
    if (dialog?.open && !waiting(e)) {
      dialog.querySelector('[data-dialog-status]').textContent = message;
      return;
    }
    if (dialog?.open) dialog.close();
    tell(message, {error: true, retry: waiting(e), focus: true});
  }
  async function openVillaDraft(r, b, dialog) {
    const replace = r.expires < 0 || r.expires > current();
    if (
      replace &&
      !confirm('Ganti undangan ' + r.name + '? Undangan sebelumnya akan berhenti berlaku.')
    )
      return;
    let tab = null;
    try {
      tab = window.open('', '_blank');
      if (tab) tab.opener = null;
    } catch {
      // The prepared draft still provides a normal link when popups are blocked.
    }
    b.disabled = true;
    try {
      const z = await api('hr-work/villa-draft', {id: r.id, replace});
      if (!alive()) {
        tab?.close();
        return;
      }
      dialog.close();
      r.expires = -current();
      r.version = z.version;
      const ledgerRoot = host.querySelector('[data-ledger="villa"]');
      ledgerRoot?.querySelector('input')?.dispatchEvent(new Event('input'));
      const n = host.querySelector('#hr-notice');
      n.hidden = false;
      n.classList.remove('hr-notice-error');
      n.innerHTML =
        '<div class="hr-draft"><h4>Pesan untuk ' +
        esc(r.name) +
        '</h4><textarea aria-label="Draf pesan WhatsApp" readonly rows="7"></textarea><div class="row"><a target="_blank" rel="noopener noreferrer">Buka WhatsApp</a><button data-copy>Salin pesan</button><button data-sent>Sudah dikirim</button></div></div>';
      const area = n.querySelector('textarea');
      area.value = z.message;
      n.querySelector('a').href = z.url;
      n.querySelector('[data-copy]').onclick = async e => {
        const button = e.currentTarget;
        try {
          await navigator.clipboard.writeText(z.message);
          button.textContent = 'Pesan tersalin';
        } catch {
          area.focus();
          area.select();
        }
      };
      n.querySelector('[data-sent]').onclick = e =>
        send('villa-confirm', {id: r.id, version: z.version}, e.currentTarget);
      n.scrollIntoView({block: 'nearest'});
      try {
        if (tab && !tab.closed) tab.location.replace(z.url);
      } catch {
        tab?.close();
      }
    } catch (e) {
      tab?.close();
      actionError(e, dialog);
    } finally {
      b.disabled = false;
    }
  }
  async function send(path, payload, button, dialog) {
    button.disabled = true;
    try {
      const z = await api('hr-work/' + path, payload);
      if (!alive()) return;
      if (dialog?.open) dialog.close();
      if (z.draft) {
        const message = host.querySelector('#hr-notice');
        message.hidden = false;
        message.classList.remove('hr-notice-error');
        message.innerHTML =
          '<a target="_blank" rel="noopener noreferrer">Buka WhatsApp untuk mengirim undangan pribadi</a>';
        message.firstChild.href = z.draft;
        message.scrollIntoView({block: 'nearest'});
        return;
      }
      const ok = z.sent
        ? 'Email verifikasi dikirim.'
        : path === 'respond'
          ? 'Hasil audit tersimpan.'
          : path === 'assign'
            ? 'Tugas audit tersimpan.'
            : path === 'villa-confirm'
              ? 'Undangan WhatsApp aktif.'
              : 'Perubahan tersimpan.';
      tell(ok, {focus: true});
      await refresh(ok);
      if (path === 'complete-id' && alive()) {
        const person = data.roster.find(r => r.id === payload.id);
        if (person?.member)
          showPerson(
            person,
            person.category.startsWith('Villa ') && data.villaSender ? 'villa' : 'staff',
          );
      }
    } catch (e) {
      actionError(e, dialog);
    } finally {
      button.disabled = false;
    }
  }
  await refresh();
}
