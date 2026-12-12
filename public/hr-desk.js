(() => {
  const esc = v =>
    String(v ?? '').replace(
      /[&<>"']/g,
      c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c],
    );
  const labels = {
    name: 'Nama lengkap',
    employee: 'Nomor pegawai',
    email: 'Email',
    phone: 'WhatsApp',
    mobile: 'Nomor HP',
    category: 'Kategori',
    unit: 'Divisi / villa',
    jobTitle: 'Jabatan',
    joinDate: 'Tanggal bergabung',
    contractEnd: 'Akhir kontrak',
    employeeStatus: 'Status hubungan kerja',
    birthDate: 'Tanggal lahir',
    birthPlace: 'Tempat lahir',
    gender: 'Jenis kelamin',
    address: 'Alamat',
    nationalId: 'NIK',
    religion: 'Agama',
    marital: 'Status perkawinan',
    spouse: 'Nama pasangan',
    spouseBirthDate: 'Tanggal lahir pasangan',
  };
  const cats = [
    'Kantor',
    'Villa full-operate',
    'Villa semi-operate',
    'Villa full dan semi-operate',
    'Internship',
    'Lainnya',
    'Calon pegawai',
  ];
  const catLabel = c =>
    c === 'Kantor' ? 'Office' : c.startsWith('Villa ') ? 'Tuan rumah · ' + c.slice(6) : c;
  const status = {pending: 'Menunggu persetujuan', approved: 'Disetujui', rejected: 'Dikembalikan'};
  const date = s =>
    new Date(s * 1000).toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      dateStyle: 'medium',
      timeStyle: 'short',
    }) + ' WIB';
  window.openHrDesk = async (me, api, initial = '') => {
    const root = document.querySelector('#content');
    window.stopMakerMedia();
    let state;
    async function home(message = '') {
      try {
        state = await api('hr-desk/state');
        root.innerHTML = `<div class="row spread"><div><p class="eyebrow">HR · Ubu Makers</p><h3>Kelola Data HR</h3></div>${state.access.team ? '<button id="hr-add-person">Tambah pegawai / calon</button>' : ''}</div><p class="note">Semua status dapat diperbarui: aktif, nonaktif, sudah maupun belum terverifikasi. ${state.access.approve ? 'Perubahan Anda langsung tersimpan; Kunto dan Nandar menerima notifikasi.' : 'Perubahan tim HR menjadi usulan hingga disetujui Vestika / HR Supervisor.'}</p><p role="status" class="message" id="hr-desk-message">${esc(message)}</p><div class="hr-desk-tabs"><button data-hr-tab="people">Data pegawai</button><button data-hr-tab="requests" class="secondary">Persetujuan & riwayat (${state.changes.filter(c => c.status === 'pending').length})</button></div><section id="hr-desk-people"><div class="hr-desk-filters"><label>Cari nama / ID<input id="hr-desk-find" type="search" placeholder="Ketik nama atau ID"></label><label>Kategori<select id="hr-desk-category"><option value="">Semua kategori</option><option value="office">Office</option><option value="villa">Tuan rumah</option><option value="intern">Internship</option><option value="candidate">Calon pegawai</option></select></label><label>Status<select id="hr-desk-status"><option value="">Semua status</option><option value="active">Aktif</option><option value="inactive">Nonaktif</option><option value="unverified">Belum verifikasi</option></select></label></div><div class="tablewrap"><table><thead><tr><th>Nama / ID</th><th>Kategori / unit</th><th>WhatsApp</th><th>Status</th><th>Tindakan</th></tr></thead><tbody id="hr-desk-rows"></tbody></table></div></section><section id="hr-desk-requests" hidden><h4>Persetujuan & riwayat</h4>${state.changes.map(c => `<article class="hr-change"><div><b>${esc(c.kind === 'candidate' ? 'Data kandidat' : 'Data pegawai')}</b> <span class="badge">${status[c.status] || esc(c.status)}</span></div><p>${esc(c.actor_name)} · ${date(c.created)}</p><p>${esc(c.note)}</p>${c.review_note ? '<p>Hasil: ' + esc(c.review_note) + '</p>' : ''}<button class="secondary" data-change="${esc(c.id)}">${c.status === 'pending' && state.access.approve ? 'Tinjau & putuskan' : 'Lihat rincian'}</button></article>`).join('') || '<p>Belum ada perubahan.</p>'}</section>`;
        const rows = () => {
          const term = root.querySelector('#hr-desk-find').value.toLowerCase(),
            cat = root.querySelector('#hr-desk-category').value,
            filter = root.querySelector('#hr-desk-status').value;
          root.querySelector('#hr-desk-rows').innerHTML =
            state.rows
              .filter(
                r =>
                  (!term || (r.name + ' ' + r.employee).toLowerCase().includes(term)) &&
                  (!cat ||
                    (cat === 'office'
                      ? r.category === 'Kantor'
                      : cat === 'villa'
                        ? r.category.startsWith('Villa ')
                        : cat === 'intern'
                          ? r.category === 'Internship'
                          : r.category === 'Calon pegawai')) &&
                  (!filter ||
                    (filter === 'active'
                      ? r.active
                      : filter === 'inactive'
                        ? !r.active
                        : !r.confirmed)),
              )
              .map(
                r =>
                  `<tr><td><b>${esc(r.name)}</b><br><small>${esc(r.employee || 'Belum ada ID')}</small></td><td>${esc(catLabel(r.category))}<br>${esc(r.unit)}</td><td>${esc(r.phone || 'Belum diisi')}</td><td>${r.active ? 'Aktif' : 'Nonaktif'}<br><small>${r.confirmed ? 'Verifikasi awal selesai' : 'Belum verifikasi'}</small></td><td><button data-person="${esc(r.id)}">${state.access.team ? 'Edit data' : 'Lihat data'}</button></td></tr>`,
              )
              .join('') || '<tr><td colspan="5">Tidak ada data yang sesuai.</td></tr>';
          root
            .querySelectorAll('[data-person]')
            .forEach(b => (b.onclick = () => edit(b.dataset.person)));
        };
        rows();
        for (const id of ['hr-desk-find', 'hr-desk-category', 'hr-desk-status'])
          root.querySelector('#' + id).oninput = rows;
        root.querySelectorAll('[data-hr-tab]').forEach(
          b =>
            (b.onclick = () => {
              const people = b.dataset.hrTab === 'people';
              root.querySelector('#hr-desk-people').hidden = !people;
              root.querySelector('#hr-desk-requests').hidden = people;
            }),
        );
        root
          .querySelectorAll('[data-change]')
          .forEach(b => (b.onclick = () => review(b.dataset.change)));
        if (root.querySelector('#hr-add-person'))
          root.querySelector('#hr-add-person').onclick = () => edit();
      } catch (e) {
        root.textContent = e.message;
      }
    }
    async function edit(id = '') {
      try {
        const x = id
          ? await api('hr-desk/detail?id=' + encodeURIComponent(id))
          : {data: {category: 'Calon pegawai'}, active: false, canEdit: true, version: 0};
        const d = x.data;
        const assignment = x.reportAssignment;
        const assignedDivision =
          assignment?.enabled && assignment.level === 'intern' ? assignment.division : '';
        const reportField = x.reportDivisions?.length
          ? `<label id="hr-report-division">Divisi Daily Report<select name="reportDivision"><option value="">${assignment?.division ? 'Pilih divisi untuk memperbarui' : 'Belum ditetapkan'}</option>${x.reportDivisions.map(division => `<option value="${esc(division)}" ${division === assignedDivision ? 'selected' : ''}>${esc(division)}</option>`).join('')}</select><small>Laporan masuk ke reviewer divisi dan dapat dilihat HR.</small></label>`
          : '';

        root.innerHTML = `<button id="hr-back" class="secondary">← Kembali ke daftar</button><h3>${id ? 'Edit data pegawai' : 'Tambah pegawai / calon'}</h3><p class="note">${state.access.approve ? 'Simpan langsung → notifikasi Kunto & Nandar.' : 'Ajukan perubahan → persetujuan Vestika / HR Supervisor → notifikasi Kunto & Nandar.'} Mengosongkan kolom opsional akan menghapus isinya setelah disetujui.</p><form id="hr-person-form" class="hr-form">${Object.entries(
          labels,
        )
          .map(
            ([k, label]) =>
              `${k === 'birthDate' ? '<details class="wide"><summary>Data pribadi & keluarga (opsional)</summary><div class="hr-form">' : ''}<label>${label}${k === 'category' ? '<select name="category">' + cats.map(c => '<option value="' + esc(c) + '" ' + (d[k] === c ? 'selected' : '') + '>' + esc(catLabel(c)) + '</option>').join('') + '</select>' : k === 'gender' ? '<select name="gender"><option value="">Belum diisi</option><option value="male" ' + (d[k] === 'male' ? 'selected' : '') + '>Laki-laki</option><option value="female" ' + (d[k] === 'female' ? 'selected' : '') + '>Perempuan</option></select>' : k === 'address' ? '<textarea name="address" maxlength="800" rows="3">' + esc(d[k] || '') + '</textarea>' : '<input name="' + k + '" type="' + (/Date|End/.test(k) ? 'date' : k === 'email' ? 'email' : ['phone', 'mobile'].includes(k) ? 'tel' : 'text') + '" value="' + esc(d[k] || '') + '" ' + (k === 'name' ? 'required maxlength="130"' : k === 'employee' && x.hasAccount ? 'readonly' : '') + '>'}</label>${k === 'spouseBirthDate' ? '</div></details>' : ''}`,
          )
          .join(
            '',
          )}${reportField}<label>Status data / akses<select name="active"><option value="true" ${x.active ? 'selected' : ''}>Aktif</option><option value="false" ${!x.active ? 'selected' : ''}>Nonaktif / arsip</option></select></label><label class="wide">Alasan perubahan<textarea name="note" required maxlength="1500" rows="3" placeholder="Contoh: pembaruan nomor WhatsApp dari staf"></textarea></label><p class="note wide">Mengarsipkan pegawai mencabut akses login dan undangannya. Data dan riwayat tetap tersimpan. Penambahan data belum membuat akun login; akun disiapkan HR Supervisor setelah data disetujui.</p><div class="wide"><button ${!x.canEdit ? 'disabled' : ''}>${state.access.approve ? 'Simpan & beri notifikasi' : 'Ajukan ke Vestika'}</button></div><p id="hr-form-message" class="wide" role="status"></p></form>`;
        if (x.canPromote)
          root
            .querySelector('h3')
            .insertAdjacentHTML(
              'afterend',
              '<p><button id="hr-promote" class="secondary">Alihkan akun intern ke karyawan</button></p>',
            );
        if (x.canDraftWA)
          root
            .querySelector('h3')
            .insertAdjacentHTML(
              'afterend',
              '<p><button id="hr-wa" class="secondary">Siapkan undangan WhatsApp</button></p>',
            );
        root
          .querySelector('#hr-promote')
          ?.addEventListener('click', () =>
            window.openStaffTransition(root, api, {
              path: 'promote',
              id: x.id,
              name: d.name,
              back: () => edit(id),
              done: home,
            }),
          );
        root
          .querySelector('#hr-wa')
          ?.addEventListener('click', () =>
            window.openStaffWa(root, api, {id: x.id, name: d.name, back: () => edit(id)}),
          );
        root.querySelector('#hr-back').onclick = () => home();
        const f = root.querySelector('form');
        if (!x.canEdit) for (const el of f.elements) el.disabled = true;
        if (f.elements.reportDivision) {
          const updateReportField = () => {
            const isIntern = f.elements.category.value === 'Internship';
            root.querySelector('#hr-report-division').hidden = !isIntern;
            f.elements.reportDivision.disabled = !isIntern || !x.canEdit;
          };
          f.elements.category.addEventListener('change', updateReportField);
          updateReportField();
        }
        f.onsubmit = async e => {
          e.preventDefault();
          const button = e.submitter;
          button.disabled = true;
          try {
            const values = Object.fromEntries(new FormData(f));
            const {note, active, reportDivision, ...fields} = values;
            const data = id
              ? Object.fromEntries(
                  Object.entries(fields).filter(([k, v]) => String(v) !== String(d[k] ?? '')),
                )
              : fields;
            const r = await api('hr-desk/save', {
              id: x.id,
              version: x.version,
              create: !id,
              data,
              ...(reportDivision && reportDivision !== assignedDivision ? {reportDivision} : {}),
              ...(!id || (active === 'true') !== x.active ? {active: active === 'true'} : {}),
              note,
            });
            await home(r.message);
          } catch (err) {
            root.querySelector('#hr-form-message').textContent = err.message;
            button.disabled = false;
          }
        };
      } catch (e) {
        root.textContent = e.message;
      }
    }
    async function review(id) {
      try {
        const x = await api('hr-desk/change?id=' + encodeURIComponent(id)),
          c = x.change,
          old = typeof c.before.data === 'string' ? JSON.parse(c.before.data) : c.before.data || {},
          d = c.payload.data || {},
          keys = Object.keys(d).filter(
            k =>
              !['cvKey', 'discKey', 'cvText'].includes(k) &&
              String(d[k] ?? '') !== String(old[k] ?? ''),
          );
        root.innerHTML = `<button id="hr-review-back" class="secondary">← Kembali</button><h3>Tinjau perubahan ${c.kind === 'candidate' ? 'kandidat' : 'pegawai'}</h3><p><b>${esc(d.name || old.name || 'Data pegawai')}</b></p><p>Diajukan ${esc(c.actor_name)} · ${date(c.created)}</p><p>Alasan: ${esc(c.note)}</p><div class="tablewrap"><table><thead><tr><th>Data</th><th>Sebelum</th><th>Usulan</th></tr></thead><tbody>${keys.map(k => '<tr><td>' + esc(labels[k] || k) + '</td><td>' + esc(old[k] ?? '—') + '</td><td>' + esc(d[k] || '(dikosongkan)') + '</td></tr>').join('')}${c.payload.reportDivision ? `<tr><td>Divisi Daily Report</td><td>${esc(c.before.reportAssignment?.division || 'Belum ditetapkan')}</td><td>${esc(c.payload.reportDivision)}</td></tr>` : ''}${'active' in c.payload ? '<tr><td>Status</td><td>' + esc(c.before.active === undefined ? '—' : c.before.active ? 'Aktif' : 'Nonaktif') + '</td><td>' + (c.payload.active ? 'Aktif' : 'Nonaktif / arsip') + '</td></tr>' : ''}${c.payload.stage ? '<tr><td>Tahap seleksi</td><td>' + esc(c.before.stage || 'Baru') + '</td><td>' + esc(c.payload.stage) + '</td></tr>' : ''}</tbody></table></div>${c.kind === 'candidate' && d.cvKey ? '<a class="btn secondary" href="/api/hiring/cv?id=' + encodeURIComponent(c.id) + '" target="_blank" rel="noopener">Unduh CV untuk ditinjau</a>' : ''}${c.kind === 'candidate' && d.discKey ? '<a class="btn secondary" href="/api/hiring/disc?id=' + encodeURIComponent(c.id) + '" target="_blank" rel="noopener">Unduh DISC untuk ditinjau</a>' : ''}${x.canApprove && c.status === 'pending' ? '<form id="hr-review-form"><label>Catatan keputusan<textarea name="note" required maxlength="1500" rows="3"></textarea></label><button name="decision" value="approve">Setujui & terapkan</button> <button class="secondary" name="decision" value="reject">Kembalikan / tolak</button><p role="status"></p></form>' : '<p>Status: ' + esc(status[c.status] || c.status) + ' · ' + esc(c.review_note) + '</p>'}`;
        root.querySelector('#hr-review-back').onclick = () => home();
        const f = root.querySelector('form');
        if (f)
          f.onsubmit = async e => {
            e.preventDefault();
            e.submitter.disabled = true;
            try {
              const r = await api('hr-desk/review', {
                id,
                approve: e.submitter.value === 'approve',
                note: f.elements.note.value,
              });
              await home(r.message);
            } catch (err) {
              f.querySelector('[role=status]').textContent = err.message;
              e.submitter.disabled = false;
            }
          };
      } catch (e) {
        root.textContent = e.message;
      }
    }
    await home();
    if (initial) await edit(initial);
  };
  window.openHrNotifications = async (me, api) => {
    const root = document.querySelector('#content');
    try {
      const x = await api('hr-desk/notifications');
      const host = document.createElement('section');
      host.className = 'hr-notification-list';
      host.innerHTML =
        '<h3>Notifikasi Ubu Makers</h3>' +
        (!x.rows.length
          ? '<p>Belum ada notifikasi.</p>'
          : x.rows
              .map(
                n =>
                  `<article class="hr-change ${n.seen ? '' : 'unread'}"><b>${esc(n.title)}</b><p>${esc(n.body)}</p><small>${date(n.created)}</small><div><button data-notification="${esc(n.id)}" data-kind="${esc(n.kind)}" data-target="${esc(n.target)}">Buka rincian</button>${!n.seen ? ` <button class="secondary" data-read="${esc(n.id)}">Tandai dibaca</button>` : ''}</div></article>`,
              )
              .join(''));
      root.prepend(host);
      host.querySelectorAll('[data-read]').forEach(
        b =>
          (b.onclick = async () => {
            await api('hr-desk/notification-read', {id: b.dataset.read});
            b.closest('article').classList.remove('unread');
            b.remove();
          }),
      );
      host.querySelectorAll('[data-notification]').forEach(
        b =>
          (b.onclick = async () => {
            await api('hr-desk/notification-read', {id: b.dataset.notification});
            if (b.dataset.kind === 'studio-due') {
              location.assign('/ubu-maker?studio=1&card=' + encodeURIComponent(b.dataset.target));
            } else if (['hiring-review', 'hr-review'].includes(b.dataset.kind)) {
              await window.openHrDesk(me, api);
              document.querySelector('[data-hr-tab="requests"]')?.click();
            } else if (b.dataset.kind.startsWith('hiring')) window.openHiring(me, api);
            else window.openHrDesk(me, api, b.dataset.kind === 'hr-update' ? b.dataset.target : '');
          }),
      );
    } catch (e) {
      const p = document.createElement('p');
      p.textContent = e.message;
      root.prepend(p);
    }
  };
})();
