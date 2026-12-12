(() => {
  const $ = s => document.querySelector(s),
    esc = s =>
      String(s ?? '').replace(
        /[&<>"']/g,
        c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c],
      );
  let api, me, lockTimer;
  const note = (s, bad = false) => {
    const e = $('#private-status');
    if (e) {
      e.textContent = s;
      e.className = bad ? 'message error' : 'message';
    }
  };
  window.mountIDInput = (host, required = false, options = {}) => {
    let blob = null,
      busy = false;
    host.innerHTML = `<fieldset class="media-block"><legend>${esc(options.label || 'Foto KTP / ID')}${required ? ' · wajib' : ''}</legend><p class="note">${options.field ? 'Gunakan latar polos; wajah dan bahu terlihat jelas. Pasfoto opsional untuk perempuan.' : 'Pastikan seluruh kartu dan tulisan terbaca. Disimpan privat untuk verifikasi HR.'}</p><div class="row"><label class="button secondary">${options.field ? 'Upload foto' : 'Upload KTP'}<input data-id-gallery type="file" accept="image/*" hidden></label><label class="button secondary">📷 ${options.field ? 'Kamera' : 'Foto KTP'}<input data-id-camera type="file" accept="image/*" capture="environment" hidden></label></div><img data-id-preview alt="Pratinjau foto" style="max-width:300px;width:100%;margin-top:10px" hidden><p data-id-status class="note" role="status"></p></fieldset>`;
    const change = async e => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      busy = true;
      const status = host.querySelector('[data-id-status]');
      status.textContent = 'Menyiapkan foto…';
      try {
        if (file.size > 25000000) throw Error('Foto asli maksimal 25 MB.');
        const img = await createImageBitmap(file),
          scale = Math.min(1, 1800 / Math.max(img.width, img.height)),
          c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        img.close();
        let result = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
        if (result.size > 1000000) result = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.6));
        if (!result || result.size > 1000000) throw Error('Foto terlalu besar. Coba foto ulang.');
        blob = result;
        const preview = host.querySelector('[data-id-preview]');
        if (preview.dataset.url) URL.revokeObjectURL(preview.dataset.url);
        preview.dataset.url = URL.createObjectURL(blob);
        preview.src = preview.dataset.url;
        preview.hidden = false;
        status.textContent = 'Foto siap. Periksa keterbacaannya sebelum menyimpan.';
      } catch (err) {
        status.textContent = err.message;
      } finally {
        busy = false;
      }
    };
    host.querySelectorAll('input').forEach(e => (e.onchange = change));
    return {
      setRequired(v) {
        required = !!v;
      },
      append(form) {
        if (busy) throw Error('Tunggu foto KTP selesai disiapkan.');
        if (required && !blob)
          throw Error(
            options.field
              ? 'Pasfoto wajib untuk laki-laki.'
              : 'Upload atau foto KTP terlebih dahulu.',
          );
        if (blob) form.append(options.field || 'idPhoto', blob, 'foto.jpg');
      },
    };
  };
  function shell(html) {
    window.stopMakerMedia();
    clearTimeout(lockTimer);
    $('#content').innerHTML =
      html + '<div id="private-status" role="status" aria-live="polite"></div>';
  }
  window.openPrivateProfile = async (user, apiFn) => {
    me = user;
    api = apiFn;
    await locked();
  };
  async function locked() {
    window.stopMakerMedia();
    shell(
      `<article id="employee-card"></article><h3>Data pribadi</h3><p class="note">Buka dengan tanggal lahir Anda, format ddmmyy. Contoh: 9 Januari 1990 → 090190. Akses terbuka 5 menit.</p><button id="show-private">Buka data pribadi</button><form id="unlock-profile" hidden><label>Tanggal lahir · ddmmyy<input name="code" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" autocomplete="off" required></label><p><button>Buka</button></p></form><hr><h3>Perubahan data</h3><p class="note">Setelah diverifikasi, data hanya dapat diubah HR/super admin. Ajukan catatan jika ada kelahiran anak, pindah alamat, atau perubahan lainnya.</p><form id="request-profile"><label>Catatan perubahan<textarea name="note" maxlength="3000" required placeholder="Apa yang perlu diperbarui? Tuliskan data yang benar."></textarea></label><p><button>Kirim permintaan ke HR</button></p></form><button id="my-requests" class="secondary">Riwayat permintaan saya</button>`,
    );
    window.mountEmployeeCard($('#employee-card'), api).catch(() => {});
    $('#show-private').onclick = () => {
      $('#unlock-profile').hidden = false;
      $('#show-private').hidden = true;
      $('#unlock-profile input').focus();
    };
    $('#unlock-profile').onsubmit = async e => {
      e.preventDefault();
      e.submitter.disabled = true;
      try {
        await api('profile/unlock', Object.fromEntries(new FormData(e.target)));
        e.target.reset();
        await show(me.id, false);
      } catch (err) {
        note(err.message, true);
      } finally {
        if (e.submitter) e.submitter.disabled = false;
      }
    };
    $('#request-profile').onsubmit = async e => {
      e.preventDefault();
      e.submitter.disabled = true;
      try {
        await api('profile/request', Object.fromEntries(new FormData(e.target)));
        e.target.reset();
        note('Permintaan terkirim. HR akan meninjau dan memperbarui data.');
      } catch (err) {
        note(err.message, true);
      } finally {
        e.submitter.disabled = false;
      }
    };
    $('#my-requests').onclick = () => requests(false);
  }
  async function show(id, hr) {
    window.stopMakerMedia();
    try {
      const x = await api('profile/view?member=' + encodeURIComponent(id)),
        u = x.member,
        p = u.profile;
      shell(
        `<div class="row spread"><h3>${esc(u.nickname)} · Data pribadi</h3><button id="close-private" class="secondary">${hr ? 'Kembali ke HR' : 'Tutup & kunci'}</button></div><span class="badge">${x.verified ? 'Terverifikasi HR' : 'Belum diverifikasi HR'}</span><dl>${[
          ['Nama lengkap', p.fullName],
          ['Nama panggilan', p.preferredName || u.nickname],
          ['Nomor pegawai', u.employee],
          ['Email', u.email],
          ['Tempat lahir', p.birthPlace],
          ['Tanggal lahir', p.birthDate],
          ['WhatsApp', p.phone],
          ['Nomor handphone', p.mobile],
          ['NIK', p.nationalId],
          ['Jabatan', p.jobTitle],
          ['Jenis kelamin', p.gender === 'female' ? 'Perempuan' : 'Laki-laki'],
          [
            'Status',
            p.marital === 'married'
              ? 'Menikah'
              : p.marital === 'formerly_married'
                ? p.gender === 'female'
                  ? 'Janda'
                  : 'Duda'
                : 'Belum menikah',
          ],
          ['Pasangan', p.spouse],
          ['Tanggal lahir pasangan', p.spouseBirthDate],
          ['Alamat', p.address],
        ]
          .map(([k, v]) => `<dt>${k}</dt><dd>${esc(v || '—')}</dd>`)
          .join(
            '',
          )}</dl><h4>Anak</h4>${(p.children || []).map(c => `<p>${esc(c.name)} · ${esc(c.birthDate)} · ${c.gender === 'male' ? 'Laki-laki' : c.gender === 'female' ? 'Perempuan' : 'Jenis kelamin belum diisi'}</p>`).join('') || '<p class="note">Belum ada data anak.</p>'}<h4>Tanda tangan</h4>${p.signature ? '<p>Tersimpan · ' + esc({draw: 'Tulis langsung', upload: 'Unggah file', typed: 'Nama tulisan bersambung'}[p.signature.mode] || 'Terverifikasi oleh pemilik') + '</p>' + (p.signature.name ? '<p class="signature-script">' + esc(p.signature.name) + '</p>' : '') + (p.signature.file ? '<a href="/api/profile/signature?member=' + encodeURIComponent(id) + '">Unduh tanda tangan</a>' : '') : id === me.id ? '<button type="button" id="add-signature">Tambahkan tanda tangan</button>' : '<p class="note">Pemilik akun belum menambahkan tanda tangan.</p>'}<h4>KTP / ID</h4>${p.idDocument ? `<a href="/api/profile/id?member=${encodeURIComponent(id)}" target="_blank" rel="noopener">Lihat foto KTP ↗</a>` : '<p class="note">Foto KTP belum dilengkapi.</p>'}${p.media?.photo || p.media?.voice ? `<details><summary>Pasfoto & rekaman</summary>${p.media.photo ? `<img class="portrait-preview" src="/api/media/${encodeURIComponent(id)}/photo" alt="Pasfoto">` : ''}<audio controls preload="none" src="/api/media/${encodeURIComponent(id)}/voice"></audio></details>` : ''}<div class="row" style="margin-top:12px">${hr && id !== me.id ? '<button id="open-hr-editor">Edit melalui Kelola Data HR</button>' : ''}${x.canEdit ? '<button id="edit-private">Ubah / lengkapi data</button>' : ''}${x.canReview && hr && !x.verified ? '<button id="verify-private" class="secondary">Verifikasi & kunci profil</button>' : ''}</div>${!x.canEdit ? '<p class="note">Perubahan melalui permintaan ke HR.</p>' : ''}`,
      );
      if ($('#open-hr-editor')) $('#open-hr-editor').onclick = () => window.openHrDesk(me, api, id);
      $('#close-private').onclick = async () => {
        if (hr) return hrList();
        await api('profile/lock', {});
        locked();
      };
      if ($('#edit-private')) $('#edit-private').onclick = () => edit(x, hr);
      if ($('#add-signature')) $('#add-signature').onclick = () => signProfile(x, hr);
      if ($('#verify-private'))
        $('#verify-private').onclick = async () => {
          if (
            !confirm('Verifikasi profil ini? Setelahnya hanya HR/super admin yang dapat mengubah.')
          )
            return;
          try {
            await api('profile/verify', {member: id, version: x.version});
            await show(id, true);
            note('Profil diverifikasi dan dikunci.');
          } catch (err) {
            note(err.message, true);
          }
        };
      lockTimer = setTimeout(() => {
        if ($('#close-private')) {
          api('profile/lock', {}).catch(() => {});
          locked();
        }
      }, 300000);
    } catch (err) {
      if (hr) note(err.message, true);
      else {
        await locked();
        note(err.message, true);
      }
    }
  }
  function signProfile(x, hr) {
    shell(
      '<h3>Tambahkan tanda tangan profil</h3><form id="profile-signature-form"><div id="profile-signature-fields"></div><div class="row"><button>Simpan tanda tangan</button><button type="button" id="signature-cancel" class="secondary">Batal</button></div></form>',
    );
    const form = $('#profile-signature-form'),
      control = window.mountMakerSignature(
        $('#profile-signature-fields'),
        x.member.profile.fullName,
      );
    $('#signature-cancel').onclick = () => show(x.member.id, hr);
    form.onsubmit = async e => {
      e.preventDefault();
      e.submitter.disabled = true;
      try {
        const fields = {version: x.version};
        const file = await control.append(fields),
          body = new FormData();
        body.set('data', JSON.stringify(fields));
        if (file) body.set('signature', file, file.name || 'tanda-tangan.png');
        await api('profile/signature', body);
        await show(x.member.id, hr);
        note('Tanda tangan tersimpan.');
      } catch (err) {
        note(err.message, true);
        e.submitter.disabled = false;
      }
    };
  }
  function edit(x, hr) {
    const u = x.member,
      p = u.profile,
      field = (n, label, type = 'text', attrs = '') =>
        `<label>${label}<input name="${n}" type="${type}" value="${esc(p[n] || '')}" ${attrs} required></label>`;
    shell(
      `<h3>Perbarui profil · ${esc(u.nickname)}</h3><form id="private-edit" class="grid">${field('fullName', 'Nama lengkap')}${field('birthPlace', 'Tempat lahir')}${field('birthDate', 'Tanggal lahir', 'date', `max="${new Date().toISOString().slice(0, 10)}"`)}${field('nationalId', 'NIK', 'text', 'inputmode="numeric" pattern="[0-9]{16}" maxlength="16"')}${field('mobile', 'Nomor handphone', 'tel')}${field('phone', 'WhatsApp', 'tel', 'pattern="08[0-9]{8,12}" placeholder="08xxxxxxxxxx"')}${field('jobTitle', 'Jabatan')}<label>Jenis kelamin<select name="gender"><option value="male">Laki-laki</option><option value="female">Perempuan</option></select></label><label>Status perkawinan<select name="marital"><option value="single">Belum menikah</option><option value="married">Sudah menikah</option><option value="formerly_married" id="former-private">Duda</option></select></label><label>Nama pasangan<input name="spouse" value="${esc(p.spouse || '')}"></label><label>Tanggal lahir istri / suami<input name="spouseBirthDate" type="date" value="${esc(p.spouseBirthDate || '')}" max="${new Date().toISOString().slice(0, 10)}"></label><label class="wide">Alamat<textarea name="address" required maxlength="800">${esc(p.address || '')}</textarea></label><label>Jumlah anak<select name="count">${Array.from({length: Math.max(6, (p.children || []).length + 1)}, (_, i) => `<option value="${i}">${i}</option>`).join('')}</select></label><div id="private-children" class="wide"></div><div id="private-id" class="wide"></div><div id="private-portrait" class="wide"></div><div id="private-voice" class="wide"></div><div class="row wide"><button>Simpan perubahan</button><button type="button" id="cancel-private" class="secondary">Batal</button></div></form>`,
    );
    const f = $('#private-edit'),
      idInput = window.mountIDInput($('#private-id'), !p.idDocument),
      portrait = window.mountIDInput(
        $('#private-portrait'),
        p.gender !== 'female' && !p.media?.photo,
        {field: 'portrait', label: 'Pasfoto · wajib laki-laki / opsional perempuan'},
      );
    const voice = window.mountMakerMedia($('#private-voice'), {voiceOnly: true, required: false});
    f.elements.gender.value = p.gender || 'male';
    f.elements.marital.value = p.marital || 'single';
    const gender = () => {
      portrait.setRequired(f.elements.gender.value === 'male' && !p.media?.photo);
      $('#former-private').textContent = f.elements.gender.value === 'female' ? 'Janda' : 'Duda';
    };
    gender();
    f.elements.gender.onchange = gender;
    const marital = () => {
      f.elements.spouse.required = f.elements.marital.value === 'married';
      f.elements.spouse.disabled = f.elements.marital.value !== 'married';
      f.elements.spouseBirthDate.disabled = f.elements.marital.value !== 'married';
    };
    marital();
    f.elements.marital.onchange = marital;
    const children = () => {
      $('#private-children').innerHTML = Array.from(
        {length: +f.elements.count.value},
        (_, i) =>
          `<div class="grid child"><label>Nama anak ${i + 1}<input name="childName${i}" value="${esc(p.children?.[i]?.name || '')}" required></label><label>Tanggal lahir anak<input name="childBirth${i}" type="date" max="${new Date().toISOString().slice(0, 10)}" value="${esc(p.children?.[i]?.birthDate || '')}" required></label><label>Jenis kelamin anak<select name="childGender${i}" required><option value="">Pilih</option><option value="male" ${p.children?.[i]?.gender === 'male' ? 'selected' : ''}>Laki-laki</option><option value="female" ${p.children?.[i]?.gender === 'female' ? 'selected' : ''}>Perempuan</option></select></label></div>`,
      ).join('');
    };
    f.elements.count.value = (p.children || []).length;
    children();
    f.elements.count.onchange = children;
    $('#cancel-private').onclick = () => show(u.id, hr);
    f.onsubmit = async e => {
      e.preventDefault();
      e.submitter.disabled = true;
      try {
        const b = Object.fromEntries(new FormData(f));
        b.member = u.id;
        b.version = x.version;
        b.children = Array.from({length: +b.count}, (_, i) => ({
          name: b['childName' + i],
          birthDate: b['childBirth' + i],
          gender: b['childGender' + i] || '',
        }));
        const data = voice.form(b);
        idInput.append(data);
        portrait.append(data);
        await api('profile', data);
        if (hr) {
          await show(u.id, true);
          note('Perubahan tersimpan.');
        } else {
          await locked();
          note('Data tersimpan. Buka kembali dengan tanggal lahir terbaru.');
        }
      } catch (err) {
        note(err.message, true);
      } finally {
        e.submitter.disabled = false;
      }
    };
  }
  window.openHRProfiles = async (user, apiFn) => {
    me = user;
    api = apiFn;
    await hrGate();
  };
  async function hrGate() {
    shell(
      '<h3>Profil karyawan</h3><form id="hr-unlock"><label>Tanggal lahir Anda sendiri (ddmmyy)<input name="code" inputmode="numeric" type="password" pattern="[0-9]{6}" maxlength="6" required></label><button>Buka daftar karyawan</button></form>',
    );
    $('#hr-unlock').onsubmit = async e => {
      e.preventDefault();
      try {
        await api('profile/unlock', {code: e.target.elements.code.value});
        await hrList();
      } catch (err) {
        note(err.message, true);
      }
    };
  }
  async function hrList() {
    try {
      const x = await api('profile/hr-list');
      shell(
        `<div class="row spread"><h3>Profil & permintaan HR</h3>${x.canReview ? '<button id="hr-review-ready">Selesaikan tinjauan yang sudah verifikasi awal</button>' : ''}${x.canExport ? '<button id="hr-requests" class="secondary">Permintaan perubahan</button><button id="private-xlsx">Excel data pribadi semua</button><button id="private-pdf">PDF data pribadi semua</button>' : ''}</div><label>Cari nama atau ID<input id="hr-find" type="search"></label><div class="tablewrap"><table><thead><tr><th>Anggota</th><th>Verifikasi</th><th></th></tr></thead><tbody>${x.members.map(u => `<tr data-staff="${staffGroup(u.category)}"><td>${staffNameLabel(u.nickname)} · ${esc(u.employee)}</td><td>${u.verified ? 'Terverifikasi' : u.initialConfirmed ? 'Menunggu tinjauan HR' : 'Belum selesai verifikasi awal'}</td><td><button data-hr-profile="${esc(u.id)}" class="secondary">Buka</button></td></tr>`).join('')}</tbody></table></div>`,
      );
      document
        .querySelectorAll('[data-hr-profile]')
        .forEach(b => (b.onclick = () => show(b.dataset.hrProfile, true)));
      mountStaffFilters($('#content table'), $('#hr-find'));
      if (x.canReview)
        $('#hr-review-ready').onclick = async e => {
          e.target.disabled = true;
          try {
            const r = await api('profile/review-ready', {});
            await hrList();
            note(
              'Tinjauan selesai: ' +
                r.reviewed.length +
                ' profil (' +
                r.reviewed.join(', ') +
                '). ' +
                (r.skipped.length ? 'Perlu dilengkapi: ' + r.skipped.join(', ') + '.' : '') +
                ' Akun yang belum verifikasi awal tetap wajib menyelesaikannya.',
            );
          } catch (err) {
            note(err.message, true);
            e.target.disabled = false;
          }
        };
      if (x.canExport) {
        $('#hr-requests').onclick = () => requests(true);
        for (const ext of ['xlsx', 'pdf'])
          $('#private-' + ext).onclick = async () => {
            try {
              await window.exportPrivate((await api('profile/export')).rows, ext);
            } catch (err) {
              note(err.message, true);
            }
          };
      }
      lockTimer = setTimeout(() => {
        if ($('#hr-find')) hrGate();
      }, 300000);
    } catch (err) {
      shell('<h3>Profil HR</h3>');
      note(err.message, true);
    }
  }
  async function requests(hr) {
    try {
      const x = await api('profile/requests');
      shell(
        `<div class="row spread"><h3>${hr ? 'Permintaan perubahan profil' : 'Permintaan saya'}</h3><button id="back-private" class="secondary">Kembali</button></div>${x.rows.map(r => `<div class="task-entry"><b>${esc(r.nickname)}</b> · <span class="badge">${esc({pending: 'Menunggu HR', done: 'Selesai', rejected: 'Ditolak'}[r.status])}</span><p class="note">${esc(new Date(r.created * 1000).toLocaleString('id-ID', {timeZone: 'Asia/Jakarta'}))} WIB</p><p class="preline">${esc(r.note)}</p>${r.response ? `<p class="preline"><b>Hasil HR:</b> ${esc(r.response)}</p>` : ''}${hr && r.status === 'pending' ? `<button class="secondary" data-open-request="${esc(r.member)}">Buka & perbarui profil</button><form data-resolve="${esc(r.id)}"><label>Hasil penanganan<textarea name="response" maxlength="3000" required placeholder="Catat data yang diperbarui atau alasan penolakan."></textarea></label><div class="row"><select name="status"><option value="done">Selesai diperbarui</option><option value="rejected">Ditolak / perlu dilengkapi</option></select><button>Simpan hasil</button></div></form>` : ''}</div>`).join('') || '<p>Belum ada permintaan.</p>'}`,
      );
      $('#back-private').onclick = hr ? hrList : locked;
      document
        .querySelectorAll('[data-open-request]')
        .forEach(b => (b.onclick = () => show(b.dataset.openRequest, true)));
      document.querySelectorAll('[data-resolve]').forEach(
        f =>
          (f.onsubmit = async e => {
            e.preventDefault();
            try {
              await api('profile/resolve', {
                ...Object.fromEntries(new FormData(f)),
                id: f.dataset.resolve,
              });
              requests(hr);
            } catch (err) {
              note(err.message, true);
            }
          }),
      );
    } catch (err) {
      note(err.message, true);
    }
  }
})();
