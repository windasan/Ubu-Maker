(() => {
  const esc = s =>
    String(s ?? '').replace(
      /[&<>"']/g,
      c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c],
    );
  window.openChief = async api => {
    window.stopMakerMedia();
    const parent = document.querySelector('#content');
    parent.innerHTML = '<div id="chief-view"></div>';
    const host = parent.querySelector('#chief-view');
    host.innerHTML = '<p role="status">Memuat agenda Chief…</p>';
    let rows = [],
      query = '',
      filter = '';
    const date = s =>
      new Date(s + 'T00:00:00+07:00').toLocaleDateString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    const today = () => new Date().toLocaleDateString('en-CA', {timeZone: 'Asia/Jakarta'});
    const paint = () => {
      host.innerHTML = `<div class="row spread"><div><h3>Chief</h3><p class="note">Agenda keputusan Direksi · Rahmat Hidayat, Nandar & Kunto</p></div><button id="chief-reload" class="secondary">Muat ulang</button></div><p class="message">${rows.filter(r => r.status !== 'Selesai').length} agenda terbuka · ${rows.filter(r => r.status !== 'Selesai' && r.due < today()).length} melewati tenggat · ${rows.filter(r => r.status === 'Selesai').length} selesai</p><p class="note">Tenggat adalah target keputusan internal, menggunakan tanggal WIB. Tenggat resmi pada surat pajak perlu dicek Finance. PIC yang belum disepakati ditandai “Belum ditetapkan”.</p><div class="chief-filters"><label>Cari agenda<input id="chief-search" type="search" value="${esc(query)}" placeholder="Judul, PIC, atau keputusan"></label><label>Status<select id="chief-filter"><option value="">Semua status</option>${['Menunggu keputusan', 'Dalam proses', 'Ditunda', 'Selesai'].map(x => `<option ${filter === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div><p id="chief-status" role="status" aria-live="polite"></p><div class="tablewrap" tabindex="0" aria-label="Tabel agenda Chief, geser untuk kolom lainnya"><table class="chief-table"><thead><tr><th>Agenda & keputusan yang diperlukan</th><th>Status</th><th>Prioritas</th><th>Due date · WIB</th><th>PIC / tindak lanjut</th><th>Catatan / hasil keputusan</th><th>Aksi</th></tr></thead><tbody></tbody></table></div><div id="chief-editor"></div>`;
      host.querySelector('#chief-search').oninput = e => {
        query = e.target.value;
        table();
      };
      host.querySelector('#chief-filter').onchange = e => {
        filter = e.target.value;
        table();
      };
      host.querySelector('#chief-reload').onclick = load;
      table();
    };
    const table = () => {
      const selected = rows.filter(
        r =>
          (!filter || r.status === filter) &&
          [r.title, r.decision, r.pic, r.note]
            .join(' ')
            .toLowerCase()
            .includes(query.toLowerCase()),
      );
      host.querySelector('tbody').innerHTML =
        selected
          .map(
            r =>
              `<tr><td><b>${esc(r.title)}</b><p>${esc(r.decision)}</p></td><td><span class="chief-pill ${r.status === 'Selesai' ? 'done' : r.status === 'Dalam proses' ? 'progress' : 'pending'}">${esc(r.status)}</span></td><td>${esc(r.priority)}</td><td><b>${date(r.due)}</b>${r.status !== 'Selesai' && r.due < today() ? '<small class="chief-late">Lewat tenggat</small>' : ''}</td><td>${esc(r.pic)}</td><td class="chief-note">${esc(r.note) || '—'}</td><td><button class="secondary" data-edit="${esc(r.id)}">Ubah</button></td></tr>`,
          )
          .join('') || '<tr><td colspan="7">Tidak ada agenda untuk filter ini.</td></tr>';
      host
        .querySelectorAll('[data-edit]')
        .forEach(btn => (btn.onclick = () => edit(rows.find(r => r.id === btn.dataset.edit))));
    };
    const edit = r => {
      const box = host.querySelector('#chief-editor');
      box.innerHTML = `<form class="chief-editor"><h4>Ubah · ${esc(r.title)}</h4><div class="grid"><label>Status<select name="status">${['Menunggu keputusan', 'Dalam proses', 'Ditunda', 'Selesai'].map(s => `<option ${r.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label><label>Prioritas<select name="priority">${['Mendesak', 'Tinggi', 'Normal'].map(s => `<option ${r.priority === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label><label>Due date · WIB<input name="due" type="date" required value="${esc(r.due)}"></label><label>PIC / tindak lanjut<input name="pic" required maxlength="150" value="${esc(r.pic)}"></label><label class="wide">Catatan / hasil keputusan<textarea name="note" maxlength="5000" rows="5">${esc(r.note)}</textarea></label></div><p><button>Simpan</button> <button type="button" class="secondary" id="chief-cancel">Batal</button></p><p role="status"></p></form>`;
      box.querySelector('#chief-cancel').onclick = () => (box.innerHTML = '');
      box.querySelector('form').onsubmit = async e => {
        e.preventDefault();
        e.submitter.disabled = true;
        try {
          await api('chief/save', {
            ...Object.fromEntries(new FormData(e.target)),
            id: r.id,
            version: r.version,
          });
          await load();
          host.querySelector('#chief-status').textContent = 'Perubahan tersimpan.';
        } catch (err) {
          box.querySelector('[role=status]').textContent = err.message;
          e.submitter.disabled = false;
        }
      };
      box.scrollIntoView({behavior: 'smooth', block: 'start'});
      box.querySelector('select').focus();
    };
    async function load() {
      try {
        const x = await api('chief/list');
        if (!host.isConnected) return;
        rows = x.rows;
        paint();
      } catch (err) {
        if (host.isConnected) {
          host.innerHTML = '<p role="alert">' + esc(err.message) + '</p>';
        }
      }
    }
    await load();
  };
})();
