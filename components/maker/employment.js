window.openEmployment = async function (api, id, name, refresh) {
  if (
    window.currentMakerUser?.directory?.hrDesk &&
    (['HR', 'HR & GA'].includes(window.currentMakerUser.organization?.department) ||
      window.currentMakerUser.employee === 'U01002')
  )
    return window.openHrDesk(window.currentMakerUser, api, id);
  const esc = v =>
    String(v ?? '').replace(
      /[&<>"']/g,
      c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c],
    );
  const dialog = document.createElement('dialog');
  dialog.className = 'employee-dialog';
  dialog.innerHTML =
    '<h3>Status pegawai · ' +
    esc(name) +
    '</h3><div data-employment>Memuat…</div><button class="secondary" data-close>Tutup</button>';
  document.body.append(dialog);
  dialog.onclose = () => dialog.remove();
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  dialog.showModal();
  const host = dialog.querySelector('[data-employment]');
  try {
    const s = await api('hr-work/status-detail?id=' + encodeURIComponent(id));
    host.innerHTML =
      '<p>Status: <b>' +
      (s.active ? 'Aktif' : 'Nonaktif') +
      '</b></p>' +
      (s.reason ? '<p>' + esc(s.reason) + ' · ' + esc(s.note) + '</p>' : '') +
      (s.canChange
        ? '<form><label>Status baru<select name="active"><option value="false" ' +
          (!s.active ? 'selected' : '') +
          '>Nonaktif</option><option value="true" ' +
          (s.active ? 'selected' : '') +
          '>Aktif</option></select></label><label data-reason>Alasan nonaktif<select name="reason"><option value="">Pilih alasan</option>' +
          s.reasons.map(v => '<option>' + esc(v) + '</option>').join('') +
          '</select></label><label>Catatan / alasan aktivasi<textarea name="note" maxlength="1000" rows="3"></textarea></label><p class="note">Saat dinonaktifkan, login, sesi dan undangan dicabut. Riwayat tetap tersimpan. Aktivasi kembali tetap mengikuti verifikasi awal bila belum selesai.</p><button>Simpan status</button><p role="status"></p></form>'
        : '<p>Akun ini dilindungi.</p>') +
      '<details><summary>Riwayat perubahan</summary>' +
      s.history
        .map(
          v =>
            '<p>' +
            esc(new Date(v.created * 1000).toLocaleString('id-ID', {timeZone: 'Asia/Jakarta'})) +
            ' WIB · ' +
            (v.active ? 'Aktif' : 'Nonaktif') +
            '<br>' +
            esc(v.reason) +
            ' · ' +
            esc(v.note) +
            '</p>',
        )
        .join('') +
      '</details>';
    const f = host.querySelector('form');
    if (!f) return;
    const sync = () => {
      const inactive = f.elements.active.value === 'false';
      f.querySelector('[data-reason]').hidden = !inactive;
      f.elements.reason.required = inactive;
      f.elements.note.required = !inactive || f.elements.reason.value === 'Lainnya';
    };
    f.onchange = sync;
    sync();
    f.onsubmit = async e => {
      e.preventDefault();
      e.submitter.disabled = true;
      try {
        await api('employees/access', {
          id,
          active: f.elements.active.value === 'true',
          version: s.version,
          reason: f.elements.reason.value,
          note: f.elements.note.value,
        });
        dialog.close();
        await refresh();
      } catch (err) {
        f.querySelector('[role=status]').textContent = err.message;
        e.submitter.disabled = false;
      }
    };
  } catch (e) {
    host.textContent = e.message;
  }
};
