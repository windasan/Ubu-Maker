(() => {
  const esc = v =>
    String(v ?? '').replace(
      /[&<>"']/g,
      c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c],
    );
  window.openStaffTransition = (root, api, opts) => {
    const promote = opts.path === 'promote';
    root.innerHTML = `<button id="transition-back" class="secondary">Kembali</button><h3>${promote ? 'Alihkan akun intern ke karyawan' : 'Siapkan profil draf UbuMaker'}</h3><p><b>${esc(opts.name)}</b>${opts.title ? ' · ' + esc(opts.title) : ''}</p><p>${promote ? 'Akun dan sesi internship dinonaktifkan. Riwayatnya tetap disimpan. Akun Office baru akan menggunakan ID dan verifikasi baru.' : 'Nama dan kontak diambil dari rekrutmen. Akun belum bisa dipakai sebelum diundang dan profil baru dikonfirmasi oleh pemilik akun.'}</p><form class="hr-form"><label>Tanggal mulai sebagai karyawan<input type="date" name="joinDate" ${promote ? 'required' : ''}></label>${promote ? '<label>Jabatan (opsional)<input name="jobTitle" maxlength="100" placeholder="Karyawan"></label>' : ''}<label>ID Office (opsional)<input name="employee" pattern="U01[0-9]{3}" autocapitalize="characters" placeholder="Khusus HR · otomatis bila kosong"></label><div class="wide"><button>${promote ? 'Alihkan akun' : 'Simpan profil draf'}</button></div><p class="wide" role="status"></p></form>`;
    root.querySelector('#transition-back').onclick = opts.back;
    const form = root.querySelector('form');
    form.onsubmit = async e => {
      e.preventDefault();
      e.submitter.disabled = true;
      try {
        const r = await api('staff-transition/' + opts.path, {
          ...Object.fromEntries(new FormData(form)),
          id: opts.id,
          version: opts.version,
        });
        await opts.done(r.message, r.id);
      } catch (err) {
        root.querySelector('[role=status]').textContent = err.message;
        e.submitter.disabled = false;
      }
    };
  };
  window.openStaffWa = (root, api, opts) => {
    root.innerHTML = `<button id="wa-back" class="secondary">Kembali</button><h3>Undangan WhatsApp · ${esc(opts.name)}</h3><p>Buat draf pribadi untuk dikirim satu per satu. Pesan tidak dikirim otomatis.</p><label><span><input id="wa-replace" type="checkbox"> Ganti undangan sebelumnya jika masih berlaku</span></label><p><button id="wa-generate">Buat draf undangan</button></p><div id="wa-draft"></div><p id="wa-status" role="status"></p>`;
    root.querySelector('#wa-back').onclick = opts.back;
    const status = root.querySelector('#wa-status');
    const gen = root.querySelector('#wa-generate');
    gen.onclick = async () => {
      gen.disabled = true;
      try {
        const x = await api('staff-transition/wa', {
          id: opts.id,
          replace: root.querySelector('#wa-replace').checked,
        });
        const host = root.querySelector('#wa-draft');
        host.innerHTML =
          '<label>Draf untuk penerima ini<textarea readonly rows="12"></textarea></label><div class="row"><button id="wa-activate">Aktifkan undangan 48 jam</button><button id="wa-copy" disabled class="secondary">Salin draf</button><a id="wa-open" class="btn secondary" hidden target="_blank" rel="noopener">Buka WhatsApp</a></div>';
        const area = host.querySelector('textarea'),
          copy = host.querySelector('#wa-copy'),
          open = host.querySelector('#wa-open');
        area.value = x.message;
        copy.onclick = async () => {
          try {
            await navigator.clipboard.writeText(area.value);
            status.textContent = 'Draf disalin. Kirim langsung ke penerima.';
          } catch {
            area.select();
            status.textContent = 'Silakan salin teks yang dipilih.';
          }
        };
        host.querySelector('#wa-activate').onclick = async e => {
          e.target.disabled = true;
          try {
            await api('staff-transition/wa', {id: opts.id, confirm: true, version: x.version});
            copy.disabled = false;
            open.href = 'https://wa.me/' + x.phone;
            open.hidden = false;
            status.textContent = 'Undangan aktif 48 jam. Salin draf dan kirim ke penerima.';
          } catch (err) {
            status.textContent = err.message;
            e.target.disabled = false;
          }
        };
      } catch (err) {
        status.textContent = err.message;
        gen.disabled = false;
      }
    };
  };
})();
