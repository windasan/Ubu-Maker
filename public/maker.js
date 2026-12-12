(() => {
  const root = document.querySelector('#maker');
  let me = null,
    ownerVerified = false;
  const esc = s =>
    String(s ?? '').replace(
      /[&<>"']/g,
      c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c],
    );
  const $ = s => document.querySelector(s);
  let previewKind = '',
    previewLocked = false,
    previewSubmitted = false;
  window.rolePreview = () => {
    const c = $('#content');
    c.innerHTML =
      '<h3>Preview Ubu Maker</h3><button data-mode="hr">HR · Vestika</button> <button data-mode="hr-team">HR · Shafira</button> <button data-mode="staff">Karyawan umum</button>';
    c.querySelectorAll('[data-mode]').forEach(
      btn =>
        (btn.onclick = async () => {
          try {
            previewKind = btn.dataset.mode;
            previewLocked = false;
            previewSubmitted = false;
            me = (await api('me')).member;
            dashboard();
          } catch (e) {
            previewKind = '';
            status(e.message, true);
          }
        }),
    );
  };
  async function api(path, data, options = {}) {
    if (previewKind) {
      if (path === 'quiz/start') {
        const sample = await api('quiz/sample');
        return {...sample, locked: previewLocked, submitted: previewSubmitted};
      }
      if (path === 'quiz/lock') {
        previewLocked = true;
        return {};
      }
      if (path === 'quiz/submit') {
        previewSubmitted = true;
        return {};
      }
      if (data) throw Error('Mode preview hanya untuk melihat.');
      path = 'preview/' + previewKind + '/' + path;
    }
    if (me?.demo && path.startsWith('reports/')) {
      const simulated = demoReports(path, data);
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
  function demoReports(path, data) {
    const key = 'ubu-demo-reports:' + me.employee,
      query = new URL(path, location.origin).searchParams;
    let rows = [];
    try {
      rows = JSON.parse(sessionStorage.getItem(key) || '[]');
    } catch {}
    if (path === 'reports/save') {
      const previous = rows.find(r => r.date === data.date);
      if (previous?.status === 'submitted') throw Error('Laporan demo sudah dikirim.');
      const updated = Math.floor(Date.now() / 1000);
      const report = {
        id: previous?.id || crypto.randomUUID(),
        date: data.date,
        member: me.id,
        nickname: me.nickname,
        division: me.organization.division,
        status: data.submit ? 'submitted' : 'draft',
        version: (previous?.version || 0) + 1,
        updated,
        submitted: data.submit ? updated : 0,
        data: {...data.data, photos: []},
      };
      sessionStorage.setItem(
        key,
        JSON.stringify([...rows.filter(r => r.date !== report.date), report]),
      );
      return {report};
    }
    if (path.startsWith('reports/list?'))
      return {reports: rows.filter(r => r.date.startsWith(query.get('month') || ''))};
    if (path.startsWith('reports/detail?')) {
      const report = rows.find(r => r.id === query.get('id'));
      if (!report) throw Error('Laporan demo tidak ditemukan.');
      return {report, events: [], canEdit: report.status === 'draft'};
    }
    if (path.startsWith('reports/context?'))
      return {
        recent: rows
          .filter(r => r.date < query.get('date'))
          .sort((a, b) => b.date.localeCompare(a.date)),
      };
    if (path.startsWith('reports/dashboard?')) {
      const date = query.get('date'),
        division = me.organization.division;
      const visible = !query.get('division') || query.get('division') === division;
      const report = rows.find(r => r.date === date && r.status === 'submitted');
      const member = {
        nickname: me.nickname,
        division,
        status: report?.status || 'missing',
        report: report?.id,
        readable: true,
      };
      return {
        date,
        members: visible ? [member] : [],
        counts: {
          submitted: visible && report ? 1 : 0,
          missing: visible && !report ? 1 : 0,
          spv: visible && report ? 1 : 0,
          hr: 0,
        },
      };
    }
  }
  function status(s, error = false) {
    const el = $('#status');
    if (el) {
      el.textContent = s;
      el.className = error ? 'message error' : 'message';
    }
  }
  const input = (name, label, type = 'text', attrs = '') =>
    `<label>${label}<input name="${name}" type="${type}" required ${attrs}></label>`;
  async function login(message = '') {
    window.stopMakerMedia();
    root.innerHTML = `<section class="panel login"><h2>Halo, Ubu Maker 👋</h2><p class="login-hint">Masuk dengan Employee ID dan password. Untuk pertama kali, buka undangan WhatsApp atau email dari Ubu Maker.</p><form id="login">${input('employee', 'Employee ID', 'text', 'placeholder="U01002" autocomplete="username" autocapitalize="characters"')}${input('password', 'Password', 'password', 'autocomplete="current-password"')}<div class="login-actions"><button>Masuk</button><button type="button" class="secondary" id="register" ${localStorage.getItem('uvi-first-verified') === '1' ? 'hidden' : ''}>Verifikasi pertama</button><button type="button" class="text-button" id="forgot">Lupa password?</button></div></form><div id="status" role="status">${esc(message)}</div></section>`;
    $('#register').onclick = () => firstLogin();
    $('#forgot').onclick = forgot;
    $('#login').onsubmit = async ev => {
      ev.preventDefault();
      const button = ev.target.querySelector('button');
      button.disabled = true;
      try {
        const x = await api('login', Object.fromEntries(new FormData(ev.target)));
        me = x.member;
        enter();
      } catch (e) {
        status(e.message, true);
        button.disabled = false;
      }
    };
  }

  function enter() {
    if (me?.onboarding?.passwordRequired) return firstPassword();
    if (me?.onboarding?.confirmationRequired) return firstProfile();
    if (!me.preferred) return askName();
    dashboard();
  }
  function askName() {
    root.innerHTML =
      '<section class="panel login"><h2>Senang bertemu lagi 👋</h2><form id="preferred"><label>Kami boleh menyapa Anda dengan nama apa?<input required maxlength="40" name="name"></label><button>Simpan nama panggilan</button></form><div id="status" role="status"></div></section>';
    $('#preferred').onsubmit = async e => {
      e.preventDefault();
      try {
        const name = e.target.elements.name.value.trim();
        await api('preferred-name', {name});
        me.preferred = name;
        dashboard();
      } catch (err) {
        status(err.message, true);
      }
    };
  }
  function firstLogin(token = '') {
    window.stopMakerMedia();
    root.innerHTML = `<section class="panel login"><h2>Verifikasi pertama 🌿</h2><p>Akun dan data awal sudah disiapkan HR. Buka tautan undangan pada email Ubu Maker, lalu masukkan Employee ID dan password sementara 8 karakter. Undangan berlaku 24 jam.</p><form id="first-login">${input('employee', 'Employee ID', 'text', 'autocomplete="username" autocapitalize="characters"')}${input('password', 'Password sementara', 'password', 'autocomplete="current-password"')}<p><button>Mulai verifikasi</button></p></form><div id="status" role="status"></div><button id="back" class="secondary">Sudah verifikasi? Login masuk</button><p class="note">Belum menerima undangan atau data email berubah? Hubungi HR. Jangan membuat akun baru.</p></section>`;
    $('#back').onclick = () => login();
    $('#first-login').onsubmit = async e => {
      e.preventDefault();
      e.submitter.disabled = true;
      try {
        const b = Object.fromEntries(new FormData(e.target));
        b.token = token || b.token;
        const x = await api(token ? 'onboarding/first-login' : 'login', b);
        me = x.member;
        enter();
      } catch (err) {
        status(err.message, true);
        e.submitter.disabled = false;
      }
    };
  }
  function activateWa(token) {
    window.stopMakerMedia();
    root.innerHTML = `<section class="panel login"><h2>Aktifkan akun UbuMaker</h2><p>Gunakan ID pada undangan WhatsApp dan buat password pribadi. Setelah itu, masuk untuk melengkapi profil dan tanda tangan.</p><form id="wa-first">${input('employee', 'Employee ID', 'text', 'autocomplete="username" autocapitalize="characters"')}${input('password', 'Buat password pribadi', 'password', 'minlength="8" maxlength="128" autocomplete="new-password"')}${input('confirm', 'Ulangi password pribadi', 'password', 'autocomplete="new-password"')}<p><button>Aktifkan akun</button></p></form><div id="status" role="status"></div><button id="wa-first-back" class="secondary">Kembali ke login</button></section>`;
    $('#wa-first-back').onclick = () => login();
    $('#wa-first').onsubmit = async e => {
      e.preventDefault();
      const b = Object.fromEntries(new FormData(e.target));
      if (b.password !== b.confirm) return status('Konfirmasi password tidak sama.', true);
      e.submitter.disabled = true;
      try {
        const x = await api('onboarding/activate-wa', {
          token,
          employee: b.employee,
          password: b.password,
        });
        me = null;
        await login(x.message);
        $('#login').elements.employee.value = b.employee.toUpperCase();
      } catch (err) {
        status(err.message, true);
        e.submitter.disabled = false;
      }
    };
  }
  function firstPassword() {
    root.innerHTML = `<section class="panel login"><h2>1 dari 2 · Ganti password</h2><p>Halo ${esc(me.nickname)}. Buat password pribadi sebelum melanjutkan verifikasi. Berikutnya ganti password bersifat opsional.</p><form id="first-password">${input('currentPassword', 'Password saat ini / sementara', 'password', 'autocomplete="current-password"')}${input('password', 'Password baru · minimal 8 karakter, huruf besar, kecil & angka', 'password', 'minlength="8" maxlength="128" autocomplete="new-password"')}${input('confirm', 'Ulangi password baru', 'password', 'autocomplete="new-password"')}<p><button>Simpan password baru</button></p></form><div id="status" role="status"></div><button id="exit-first" class="secondary">Keluar</button></section>`;
    $('#exit-first').onclick = async () => {
      await api('logout', {});
      me = null;
      login();
    };
    $('#first-password').onsubmit = async e => {
      e.preventDefault();
      const b = Object.fromEntries(new FormData(e.target));
      if (b.password !== b.confirm) return status('Konfirmasi password tidak sama.', true);
      e.submitter.disabled = true;
      try {
        await api('password/change', b);
        me = null;
        await login(
          'Password pribadi tersimpan. Masuk kembali untuk memeriksa dan melengkapi data awal.',
        );
      } catch (err) {
        status(err.message, true);
        e.submitter.disabled = false;
      }
    };
  }
  async function firstProfile() {
    window.stopMakerMedia();
    root.innerHTML =
      '<section class="panel"><h2>2 dari 2 · Konfirmasi data awal</h2><div id="first-fields">Memuat data pribadi…</div><div id="status" role="status"></div></section>';
    try {
      const x = await api('onboarding/profile'),
        u = x.member,
        p = u.profile;
      $('#first-fields').innerHTML =
        `<p>Periksa data dari catatan HR dan lengkapi bagian yang kosong. Data ini hanya tersedia setelah login. HR akan meninjau sebelum profil dikunci.</p>${x.warnings.length ? '<p class="message">Perlu diperiksa: ' + esc(x.warnings.join(' · ')) + '</p>' : ''}${x.sourceEmail && x.sourceEmail !== u.email ? '<p class="note">Email undangan: ' + esc(x.sourceEmail) + '. Email login yang sudah terdaftar tetap ' + esc(u.email) + '. Perubahan email melalui HR.</p>' : ''}<form id="first-profile" class="grid"><label>Nama panggilan untuk sapaan<input name="preferredName" required maxlength="40" placeholder="Misalnya Nandar"></label>${input('fullName', 'Nama lengkap')}${input('nickname', 'Nama panggilan', 'text', 'readonly')}${input('employee', 'Nomor pegawai', 'text', 'readonly')}${u.email.endsWith('@no-email.invalid') ? '<p>Verifikasi melalui WhatsApp HR</p>' : input('email', 'Email terdaftar', 'email', 'readonly')}${input('jobTitle', 'Jabatan', 'text', p.employmentManaged ? 'readonly' : '')}${input('joinDate', 'Tanggal bergabung', 'date', p.employmentManaged && p.joinDate ? 'readonly' : '')}${input('religion', 'Agama')}${input('birthPlace', 'Tempat lahir')}${input('birthDate', 'Tanggal lahir · periksa kembali', 'date')}${input('nationalId', 'NIK · cocokkan dengan KTP', 'text', 'pattern="[0-9]{16}" maxlength="16" inputmode="numeric"')}${input('mobile', 'Nomor handphone', 'tel')}${input('phone', 'WhatsApp · 08… / +kode negara', 'tel')}<label>Jenis kelamin<select name="gender" required><option value="">Pilih</option><option value="male">Laki-laki</option><option value="female">Perempuan</option></select></label><label>Status perkawinan<select name="marital" required><option value="">Pilih</option><option value="single">Belum menikah</option><option value="married">Menikah</option><option value="formerly_married">Duda / Janda</option></select></label><label>Nama pasangan<input name="spouse" maxlength="150"></label><label>Tanggal lahir istri / suami<input type="date" name="spouseBirthDate" max="${new Date().toISOString().slice(0, 10)}"></label><label>Jumlah anak<select name="count" required><option value="">Pilih</option>${[0, 1, 2, 3, 4, 5].map(n => `<option value="${n}">${n}</option>`).join('')}</select></label><div id="first-children" class="wide"></div><label class="wide">Alamat<textarea name="address" required maxlength="800"></textarea></label><div id="first-id" class="wide"></div><div id="first-photo" class="wide"></div><div id="first-voice" class="wide"></div><label class="wide"><span><input name="confirmed" type="checkbox" required> Saya telah memeriksa data, mencocokkan NIK dan tanggal lahir dengan KTP, serta menyetujui penggunaan data untuk administrasi internal UVI.</span></label><div class="wide" id="first-signature"></div><div class="wide"><button>Simpan verifikasi pertama</button></div></form>`;
      const f = $('#first-profile');
      for (const [k, v] of Object.entries({
        ...p,
        nickname: u.nickname,
        employee: u.employee,
        email: u.email,
      }))
        if (f.elements[k] && typeof v === 'string') f.elements[k].value = v;
      const idInput = window.mountIDInput($('#first-id'), !p.idDocument),
        portrait = window.mountIDInput($('#first-photo'), p.gender === 'male' && !p.media?.photo, {
          field: 'portrait',
          label: 'Pasfoto',
        });
      const voice = window.mountMakerMedia($('#first-voice'), {
        voiceOnly: true,
        required: !p.media?.voice,
      });
      const signature = window.mountMakerSignature(
        $('#first-signature'),
        () => f.elements.fullName.value,
      );
      f.elements.gender.onchange = () =>
        portrait.setRequired(f.elements.gender.value === 'male' && !p.media?.photo);
      const marital = () => {
        f.elements.spouse.required = f.elements.marital.value === 'married';
        f.elements.spouse.disabled = !f.elements.spouse.required;
        f.elements.spouseBirthDate.disabled = !f.elements.spouse.required;
      };
      marital();
      f.elements.marital.onchange = marital;
      f.elements.count.onchange = () => {
        $('#first-children').innerHTML = Array.from(
          {length: +f.elements.count.value},
          (_, i) =>
            `<div class="grid child">${input('childName' + i, 'Nama anak ' + (i + 1))}${input('childBirth' + i, 'Tanggal lahir anak', 'date')}<label>Jenis kelamin anak<select name="childGender${i}" required><option value="">Pilih</option><option value="male">Laki-laki</option><option value="female">Perempuan</option></select></label></div>`,
        ).join('');
        (p.children || []).forEach((c, i) => {
          if (f.elements['childName' + i]) {
            f.elements['childName' + i].value = c.name;
            f.elements['childBirth' + i].value = c.birthDate;
            f.elements['childGender' + i].value = c.gender || '';
          }
        });
      };
      if (p.marital) {
        f.elements.count.value = (p.children || []).length;
        f.elements.count.onchange();
      }
      f.onsubmit = async e => {
        e.preventDefault();
        e.submitter.disabled = true;
        try {
          const b = Object.fromEntries(new FormData(f));
          b.version = x.version;
          b.confirmData = true;
          b.children = Array.from({length: +b.count}, (_, i) => ({
            name: b['childName' + i],
            birthDate: b['childBirth' + i],
            gender: b['childGender' + i] || '',
          }));
          const signatureFile = await signature.append(b);
          const data = voice.form(b);
          if (signatureFile)
            data.append('signature', signatureFile, signatureFile.name || 'tanda-tangan.png');
          idInput.append(data);
          portrait.append(data);
          const saved = await api('profile', data);
          me = saved.member;
          localStorage.setItem('uvi-first-verified', '1');
          dashboard();
          status(saved.message);
        } catch (err) {
          status(err.message, true);
          e.submitter.disabled = false;
        }
      };
    } catch (err) {
      status(err.message, true);
    }
  }
  async function onboardingAdmin() {
    try {
      const x = await api('onboarding/admin');
      $('#content').innerHTML =
        `<h3>Verifikasi pertama karyawan</h3><details><summary>Perbarui roster kantor</summary><label>Data roster (JSON)<textarea id="office-roster"></textarea></label><button id="apply-roster">Terapkan roster</button></details><p>${x.rows.length} pegawai terdaftar. Verifikasi dan undangan tersedia untuk semua karyawan terdaftar.</p><p class="message">${x.configured ? 'Apps Script dikonfigurasi. Uji satu per satu, lalu konfirmasi penerimaan email.' : 'Email belum aktif. Hubungkan Apps Script ubu.maker@gmail.com melalui menu Otomasi. Belum ada email uji yang dikirim.'}</p><div class="tablewrap"><table><thead><tr><th>Karyawan / email undangan</th><th>Verifikasi</th><th>Uji email</th></tr></thead><tbody>${x.rows.map(r => `<tr data-staff="${staffGroup(r.category)}"><td><b>${staffNameLabel(r.nickname)}</b>${r.email ? '<br>' + esc(r.email) : ''}<br><small>${esc(r.employee)}</small>${r.warnings.length ? '<br><small>' + esc(r.warnings.join(' · ')) + '</small>' : ''}</td><td>${r.confirmed ? 'Selesai · menunggu tinjauan HR' : r.passwordChanged ? 'Password diganti · data belum dikonfirmasi' : r.sent ? 'Undangan terkirim' : 'Belum diundang'}</td><td>${r.pilot ? `<button data-invite="${esc(r.employee)}" ${x.configured ? '' : 'disabled'}>${r.confirmed ? 'Kirim email uji' : 'Kirim undangan'}</button>` : 'Menunggu tahap berikutnya'}</td></tr>`).join('')}</tbody></table></div>`;
      mountStaffFilters($('#content table'));
      $('#apply-roster').onclick = async () => {
        try {
          const records = JSON.parse($('#office-roster').value);
          const result = await api('onboarding/office-update', {records});
          await onboardingAdmin();
          status(result.message);
        } catch (e) {
          status(e.message, true);
        }
      };
      document.querySelectorAll('[data-invite]').forEach(
        button =>
          (button.onclick = async () => {
            button.disabled = true;
            try {
              const result = await api('onboarding/invite', {employee: button.dataset.invite});
              await onboardingAdmin();
              status(result.message);
            } catch (err) {
              status(err.message, true);
              button.disabled = false;
            }
          }),
      );
    } catch (err) {
      status(err.message, true);
    }
  }

  function register(edit = false) {
    edit = edit === true;
    root.innerHTML = `<section class="panel"><h2>Registrasi awal Ubu Maker</h2><p class="note">Isi data sesuai catatan HR.</p><form id="registration" class="grid">${input('fullName', 'Nama lengkap')}${input('nickname', 'Nickname / nama panggilan', 'text', 'maxlength="40" autocomplete="username"')}${input('employee', 'Nomor pegawai · tanyakan kepada HR')}${input('birthPlace', 'Tempat lahir')}${input('birthDate', 'Tanggal lahir', 'date', `max="${new Date().toISOString().slice(0, 10)}"`)}${input('nationalId', 'Nomor KTP / NIK', 'text', 'inputmode="numeric" pattern="[0-9]{16}" minlength="16" maxlength="16"')}${input('mobile', 'Nomor handphone', 'tel')}${input('email', 'Email', 'email')}${input('phone', 'WhatsApp', 'tel', 'placeholder="08xxxxxxxxxx" pattern="08[0-9]{8,12}"')}<label>Jabatan<select name="jobTitle"><option>Supervisor</option><option>Management</option><option>HR</option><option>Marketing</option><option>Sales</option><option>Operations</option><option>Finance</option><option>Internship</option><option>Lainnya</option></select></label><label>Jenis kelamin<select name="gender"><option value="male">Laki-laki</option><option value="female">Perempuan</option></select></label><label class="wide">Alamat rumah<textarea name="address" required maxlength="800"></textarea></label><label>Status perkawinan<select name="marital" id="marital"><option value="single">Belum menikah</option><option value="married">Sudah menikah</option><option value="formerly_married" id="former-status">Duda</option></select></label><label id="spouse-wrap" hidden><span id="spouse-label">Nama istri / suami</span><input name="spouse" maxlength="150"></label><label id="spouse-birth-wrap" hidden>Tanggal lahir istri / suami<input type="date" name="spouseBirthDate" max="${new Date().toISOString().slice(0, 10)}"></label><label>Jumlah anak<select id="child-count" required>${[0, 1, 2, 3, 4, 5].map(n => `<option value="${n}">${n}</option>`).join('')}</select></label><div id="children" class="wide"></div>${input('password', 'Buat password (minimal 8 karakter: huruf besar, kecil & angka)', 'password', 'minlength="8" pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{8,128}" maxlength="128" autocomplete="new-password"')}${input('confirm', 'Ulangi password', 'password', 'minlength="8" pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{8,128}" autocomplete="new-password"')}<div class="wide" id="id-input"></div><div class="wide" id="media-input"></div><div class="wide row"><button>Simpan registrasi</button><button type="button" id="back" class="secondary">Kembali</button></div><div id="status" class="wide" role="status"></div></form></section>`;
    const idUpload = window.mountIDInput($('#id-input'), false);
    const media = edit ? null : window.mountMakerMedia($('#media-input'));
    if (edit) {
      $('#media-input').remove();
      ['password', 'confirm'].forEach(n =>
        $('[name=' + n + ']')
          .closest('label')
          .remove(),
      );
    }
    $('#back').onclick = () => (edit ? dashboard() : login());
    $('#marital').onchange = ev => {
      const married = ev.target.value === 'married';
      $('#spouse-wrap').hidden = !married;
      $('#spouse-birth-wrap').hidden = !married;
      $('[name=spouseBirthDate]').disabled = !married;
      $('[name=spouse]').required = married;
      if (!married) $('[name=spouse]').value = '';
    };
    $('[name=gender]').onchange = ev => {
      $('#spouse-label').textContent = ev.target.value === 'male' ? 'Nama istri' : 'Nama suami';
      $('#former-status').textContent = ev.target.value === 'male' ? 'Duda' : 'Janda';
      if (media) media.setPhotoRequired(ev.target.value === 'male');
    };
    $('#child-count').onchange = ev => {
      const n = Math.min(5, Math.max(0, +ev.target.value || 0));
      ev.target.value = n;
      $('#children').innerHTML = Array.from(
        {length: n},
        (_, i) =>
          `<div class="child grid">${input('childName' + i, 'Nama anak ' + (i + 1))}${input('childBirth' + i, 'Tanggal lahir anak ' + (i + 1), 'date', `max="${new Date().toISOString().slice(0, 10)}"`)}<label>Jenis kelamin anak<select name="childGender${i}" required><option value="">Pilih</option><option value="male">Laki-laki</option><option value="female">Perempuan</option></select></label></div>`,
      ).join('');
    };
    $('#registration').onsubmit = async ev => {
      ev.preventDefault();
      const b = Object.fromEntries(new FormData(ev.target));
      if (!edit && b.password !== b.confirm) return status('Password tidak sama.', true);
      b.children = Array.from({length: +$('#child-count').value}, (_, i) => ({
        name: b['childName' + i],
        birthDate: b['childBirth' + i],
        gender: b['childGender' + i] || '',
      }));
      const button = ev.submitter;
      button.disabled = true;
      try {
        const payload = edit ? b : media.form(b);
        if (!edit) idUpload.append(payload);
        const x = await api(edit ? 'profile' : 'register', payload);
        if (edit) {
          me = x.member;
          enter();
          status('Data pribadi tersimpan.');
        } else {
          ev.target.reset();
          await login(x.message);
        }
      } catch (e) {
        status(e.message, true);
        button.disabled = false;
      }
    };
    if (edit) {
      root.querySelector('h2').textContent = 'Lengkapi data pribadi';
      const f = $('#registration');
      const data = {...me.profile, email: me.email, employee: me.employee};
      for (const [k, v] of Object.entries(data)) {
        if (f.elements[k] && typeof v === 'string') f.elements[k].value = v;
      }
      f.elements.phone.value = f.elements.phone.value.replace(/^\+?62/, '0');
      ['nickname', 'email', 'employee'].forEach(n => (f.elements[n].readOnly = true));
      $('[name=gender]').dispatchEvent(new Event('change'));
      $('#marital').dispatchEvent(new Event('change'));
      f.elements.spouse.value = me.profile.spouse || '';
      if (me.profile.children.length > 5) {
        $('#child-count').insertAdjacentHTML(
          'beforeend',
          `<option value="${me.profile.children.length}">${me.profile.children.length} (data tersimpan)</option>`,
        );
        $('#child-count').onchange = ev => {
          const n = Number(ev.target.value);
          $('#children').innerHTML = Array.from(
            {length: n},
            (_, i) =>
              `<div class="child grid">${input('childName' + i, 'Nama anak ' + (i + 1))}${input('childBirth' + i, 'Tanggal lahir anak ' + (i + 1), 'date', `max="${new Date().toISOString().slice(0, 10)}"`)}<label>Jenis kelamin anak<select name="childGender${i}" required><option value="">Pilih</option><option value="male">Laki-laki</option><option value="female">Perempuan</option></select></label></div>`,
          ).join('');
        };
      }
      $('#child-count').value = me.profile.children.length;
      $('#child-count').dispatchEvent(new Event('change'));
      me.profile.children.forEach((c, i) => {
        f.elements['childName' + i].value = c.name;
        f.elements['childBirth' + i].value = c.birthDate;
        f.elements['childGender' + i].value = c.gender || '';
      });
      f.querySelector('button:not([type=button])').textContent = 'Simpan data pribadi';
    }
  }
  function forgot() {
    window.stopMakerMedia();
    root.innerHTML = `<section class="panel login"><h2>Lupa password?</h2><p>Masukkan email yang terdaftar. Instruksi dan password baru 8 karakter akan dikirim dari <b>ubu.maker@gmail.com</b>, dengan CC ke <b>ubuvilla.hrd@gmail.com</b> dan <b>ubu.maker@gmail.com</b>.</p><form id="forgot-form">${input('email', 'Email terdaftar', 'email', 'autocomplete="email" maxlength="150"')}<p><button>Kirim email pemulihan</button></p></form><div id="status" role="status"></div><p><button id="manual-reset" class="text-button">Sudah punya kode reset?</button></p><button id="back" class="secondary">Kembali</button></section>`;
    $('#back').onclick = () => login();
    $('#manual-reset').onclick = () => reset();
    $('#forgot-form').onsubmit = async e => {
      e.preventDefault();
      e.submitter.disabled = true;
      try {
        const x = await api('password/forgot', Object.fromEntries(new FormData(e.target)));
        status(x.message);
      } catch (err) {
        status(err.message, true);
        e.submitter.disabled = false;
      }
    };
  }
  function reset(token = '') {
    const emailRecovery = !!token;
    root.innerHTML = `<section class="panel login"><h2>Reset password</h2><p>${emailRecovery ? 'Masukkan password 8 karakter dari email, atau buat password pribadi (huruf besar, kecil dan angka). Tautan berlaku 30 menit dan hanya sekali pakai.' : 'Gunakan kode reset dari email atau HR/admin setelah verifikasi identitas.'}</p><form id="reset">${ownerVerified && !emailRecovery ? '' : input('token', 'Kode reset dari email / HR', 'text', token ? 'readonly' : '')}${input('password', 'Password baru', 'password', 'minlength="8" pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{8,128}" maxlength="128" autocomplete="new-password"')}<p><button>Simpan password baru</button></p></form><div id="status" role="status"></div><button id="back" class="secondary">Kembali</button>${ownerVerified && !emailRecovery ? '<p class="note">Pemulihan akun pemilik Kunto sudah terverifikasi.</p>' : '<p><a href="/signin-with-chatgpt?return_to=%2Fubu-maker" target="_top">Pemulihan khusus Kunto</a></p>'}</section>`;
    if (token) $('[name=token]').value = token;
    $('#back').onclick = () => login();
    $('#reset').onsubmit = async ev => {
      ev.preventDefault();
      try {
        const x = await api(
          ownerVerified && !emailRecovery ? 'owner/reset' : 'reset',
          Object.fromEntries(new FormData(ev.target)),
        );
        login(x.message);
      } catch (e) {
        status(e.message, true);
      }
    };
  }
  function teamPush() {
    const btn = $('#team-push'),
      note = $('#team-push-status');
    const register = async sub => {
      await api('notifications/subscribe', {endpoint: sub.endpoint});
      btn.textContent = 'Notifikasi Ubu Team aktif';
      btn.disabled = true;
    };
    if (!('PushManager' in window) || !navigator.serviceWorker || !window.Notification) {
      btn.onclick = () => {
        note.textContent = ' Buka Ubu Team di Chrome atau melalui aplikasi di layar utama iPhone.';
      };
      return;
    }
    navigator.serviceWorker.ready
      .then(reg => reg.pushManager.getSubscription())
      .then(sub => {
        if (sub && btn.isConnected && Notification.permission === 'granted') return register(sub);
      })
      .catch(() => {});
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        if ((await Notification.requestPermission()) !== 'granted')
          throw Error('Izinkan notifikasi Ubu Team di pengaturan perangkat.');
        const reg = await navigator.serviceWorker.ready,
          {key} = await api('notifications/subscribe');
        const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c =>
          c.charCodeAt(0),
        );
        await register(
          (await reg.pushManager.getSubscription()) ||
            (await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: bytes})),
        );
      } catch (err) {
        btn.disabled = false;
        note.textContent = ' ' + err.message;
      }
    };
  }
  function dashboard() {
    window.currentMakerUser = me;
    if (me?.onboarding?.passwordRequired || me?.onboarding?.confirmationRequired) return enter();
    window.stopMakerMedia();
    root.innerHTML = `<section class="panel maker-dashboard"><div class="maker-greeting"><h2><span class="greeting-name" title="${esc(me.preferred || me.nickname)}">Salam, ${esc(me.preferred || me.nickname)}</span><span class="greeting-wave" aria-hidden="true">👋</span><span class="greeting-role" title="${esc(me.organization?.label || me.role.replaceAll('_', ' '))}">${esc(me.organization?.label || me.role.replaceAll('_', ' '))}</span></h2><button id="logout" class="secondary">Keluar</button></div><p class="maker-greeting-note">${['Semoga hari ini secerah langit Jogja dan pekerjaanmu dimudahkan. ☀️', 'Semoga langkah kecil hari ini membawa kebaikan untuk tim dan tamu kita. 🌿', 'Semoga hari ini penuh semangat, rezeki yang baik, dan senyum dari tamu. 🌤️', 'Semoga Allah memudahkan urusanmu. Selesaikan satu tugas dengan teliti. 🌼', 'Semoga lelahmu menjadi berkah. Terima kasih sudah menjaga tim kita. 🌻', 'Semoga dimudahkan mendengar dan membantu rekan hari ini. 🤝', 'Semoga kerjamu membawa manfaat. Sapa tamu dengan tulus. 💐', 'Semoga langkahmu diberi kelancaran. Berani bertanya saat perlu bantuan. 🌱', 'Semoga harimu penuh syukur. Rayakan satu kemajuan kecil bersama tim. ✨'][Math.floor((Date.now() + 25200000) / 86400000) % 9]}</p><div class="tabs">${me.chief ? '<button id="chief">Chief</button>' : ''}<button id="daily">Daily Report</button><button id="hr-work">Pegawai & audit</button>${me.directory?.hrDesk ? '<button id="hr-desk">Kelola Data HR</button>' : ''}${me.biteParticipant ? '<button id="ubu-elevate">My Bite</button>' : ''}<button id="oct-quiz">Kuis & Survei</button>${me.employee === 'U01002' ? '<button id="role-preview">Preview Ubu Maker</button>' : ''}${me.directory?.recruitment ? '<button id="recruitment" class="secondary">Ubu Maker to be</button>' : ''}${me.directory?.view ? '<button id="employees" class="secondary">Daftar Karyawan</button>' : ''}<button id="change-password" class="secondary">Ganti password</button>${['admin', 'super_admin'].includes(me.role) ? '<button id="team" class="secondary">Tim & HR</button><button id="catalog" class="secondary">Review villa</button>' : ''}${me.role === 'super_admin' ? '<button id="onboarding-admin" class="secondary">Verifikasi</button><button id="activity-log" class="secondary">Log Report</button><button id="automation" class="secondary">Otomasi</button>' : ''}<button id="hr-profiles" class="secondary" hidden>Profil HR</button><button id="profile" class="secondary">Profil saya</button></div>${previewKind ? '' : '<button type="button" class="secondary" id="team-push">Aktifkan notifikasi Ubu Team</button><span id="team-push-status" role="status"></span>'}<div id="elevate-reminder" role="status" hidden></div><div id="content"></div><div id="status" role="status"></div></section>`;
    groupEmployeeMenus();
    if (!previewKind && !me.demo) teamPush();
    if (me.demo) {
      const label = document.createElement('p');
      label.className = 'message';
      label.textContent = 'Akun demo · data simulasi · perubahan laporan hanya di sesi browser ini';
      root.prepend(label);
      $('#change-password').hidden = true;
    }
    if (previewKind) {
      $('#logout').textContent = 'Kembali ke Kunto';
      const label = document.createElement('p');
      label.className = 'message';
      label.textContent =
        'Preview ' +
        (previewKind === 'hr'
          ? 'HR · Vestika'
          : previewKind === 'hr-team'
            ? 'HR · Shafira'
            : 'karyawan umum') +
        ' · hanya untuk melihat';
      root.prepend(label);
    }
    $('#logout').onclick = async () => {
      if (previewKind) {
        previewKind = '';
        me = (await api('me')).member;
        dashboard();
        return;
      }
      await api('logout', {});
      me = null;
      login();
    };
    if ($('#chief')) $('#chief').onclick = () => window.openChief(api);
    $('#profile').onclick = profile;
    $('#daily').onclick = daily;
    $('#hr-work').onclick = () => window.openHrWork(api);
    if ($('#hr-desk')) $('#hr-desk').onclick = () => window.openHrDesk(me, api);
    if (me.biteParticipant) $('#ubu-elevate').onclick = () => window.openElevate(me, api);
    if (me.biteParticipant && !previewKind && !me.demo) window.mountElevateReminder(me, api);
    if ($('#oct-quiz')) $('#oct-quiz').onclick = () => window.openQuizSurveys(me, api);
    if ($('#role-preview')) $('#role-preview').onclick = () => window.rolePreview();
    if ($('#recruitment')) $('#recruitment').onclick = () => window.openRecruitment(me, api);
    if ($('#employees')) $('#employees').onclick = employees;
    $('#change-password').onclick = changePassword;
    if ($('#team')) $('#team').onclick = team;
    if ($('#catalog')) $('#catalog').onclick = review;
    if ($('#activity-log')) $('#activity-log').onclick = activityLog;
    if ($('#automation')) $('#automation').onclick = automation;
    if ($('#onboarding-admin')) $('#onboarding-admin').onclick = onboardingAdmin;
    const hrButton = $('#hr-profiles');
    hrButton.onclick = () => window.openHRProfiles(me, api);
    api('profile/status')
      .then(x => {
        if (hrButton.isConnected) hrButton.hidden = !x.canBrowse;
      })
      .catch(() => {});
    if (!previewKind && new URLSearchParams(location.search).get('studio') === '1') {
      const board = $('#creative-board');
      if (board) board.click();
      else
        $('#content').textContent = 'Studio Kreatif hanya tersedia untuk tim yang memiliki akses.';
    } else if (new URLSearchParams(location.search).get('survei') === 'maintenance')
      window.openMaintenance(api, true);
    else window.openMakerHome(me, api);
  }
  function daily() {
    window.stopMakerMedia();
    window.openDailyReports(me, api);
  }
  function mediaView(u) {
    return u.profile.media
      ? `<div class="hr-media"><img loading="lazy" class="portrait-preview" src="/api/media/${u.id}/photo" alt="Pasfoto ${esc(u.nickname)}"><div><p>${esc(u.profile.media.question)}</p><audio controls preload="none" src="/api/media/${u.id}/voice"></audio></div></div>`
      : '<p>Pasfoto dan rekaman suara belum dilengkapi.</p>';
  }
  function profile() {
    window.stopMakerMedia();
    if (me.demo) {
      $('#content').innerHTML =
        '<h3>Profil saya</h3><p>' +
        esc(me.nickname) +
        ' · ' +
        esc(me.employee) +
        '</p><p>' +
        esc(me.organization.division) +
        '</p>';
      return;
    }
    window.openPrivateProfile(me, api);
  }
  function changePassword() {
    window.stopMakerMedia();
    $('#content').innerHTML =
      `<h3>Ganti password</h3><p>Opsional. Gunakan password baru yang hanya Anda ketahui.</p><form id="change-password-form" class="grid">${input('currentPassword', 'Password saat ini', 'password', 'autocomplete="current-password"')}${input('password', 'Password baru (minimal 8 karakter: huruf besar, kecil & angka)', 'password', 'minlength="8" pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{8,128}" maxlength="128" autocomplete="new-password"')}${input('confirm', 'Konfirmasi password baru', 'password', 'minlength="8" pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{8,128}" autocomplete="new-password"')}<div class="wide"><button>Simpan password</button></div></form>`;
    $('#change-password-form').onsubmit = async e => {
      e.preventDefault();
      const b = Object.fromEntries(new FormData(e.target));
      if (b.password !== b.confirm) return status('Konfirmasi password tidak sama.', true);
      e.submitter.disabled = true;
      try {
        const x = await api('password/change', b);
        me = null;
        login(x.message);
      } catch (err) {
        status(err.message, true);
        e.submitter.disabled = false;
      }
    };
  }
  function editMedia() {
    $('#content').innerHTML =
      '<h3>Foto & suara tim</h3><form id="media-form"><div id="media-input"></div><div class="row"><button>Simpan foto & suara</button><button type="button" id="cancel-media" class="secondary">Batal</button></div></form>';
    const media = window.mountMakerMedia($('#media-input'));
    $('#cancel-media').onclick = profile;
    $('#media-form').onsubmit = async e => {
      e.preventDefault();
      const button = e.submitter;
      button.disabled = true;
      try {
        const x = await api('media', media.form({}));
        me = x.member;
        profile();
        status('Foto dan suara tersimpan secara privat.');
      } catch (err) {
        status(err.message, true);
        button.disabled = false;
      }
    };
  }
  window.makerTenure = tenure;
  function tenure(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return 'Belum diisi';
    const today = new Date().toLocaleDateString('en-CA', {timeZone: 'Asia/Jakarta'});
    if (date > today) return 'Belum mulai';
    const [y, m, d] = date.split('-').map(Number),
      [yy, mm, dd] = today.split('-').map(Number);
    const months = (yy - y) * 12 + mm - m - (dd < d ? 1 : 0);
    return months < 1 ? '<1 bln' : Math.floor(months / 12) + ' th ' + (months % 12) + ' bln';
  }
  function groupEmployeeMenus() {
    window.mountMakerWorkspace(me, api);
  }
  async function employees() {
    window.stopMakerMedia();
    try {
      const x = await api('employees');
      let selected = 'Office';
      const groups = ['Office', 'Tuan rumah', 'Internship'];
      if (x.members.some(u => staffGroup(u.category) === 'Lainnya')) groups.push('Lainnya');
      $('#content').innerHTML =
        `<h3>Daftar Karyawan Ubu Villa</h3><div class="staff-categories" aria-label="Kategori pegawai">${groups.map(g => '<button data-group="' + g + '">' + g + '</button>').join('')}</div><p class="note">Masa kerja dihitung dari tanggal bergabung, bukan tanggal pembuatan akun. Status pegawai dan akses login ditampilkan di bawah. ${x.canManage ? 'Ubah status aktif/nonaktif beserta alasannya, termasuk pegawai yang belum memiliki akun. Riwayat tetap tersimpan.' : 'Akses review saja.'}</p><div class="row"><input id="employee-search" type="search" placeholder="Cari nama / ID" aria-label="Cari nama atau ID"><select id="employee-filter" aria-label="Filter akses"><option value="">Semua status</option><option value="active">Login aktif</option><option value="unregistered">Belum punya akun</option><option value="disabled">Login nonaktif</option><option value="pending">Menunggu</option></select><small id="employee-count"></small><button id="export-excel">Unduh Excel</button><button id="export-pdf">Unduh PDF</button></div><div class="tablewrap"><table class="employee-table"><thead><tr><th>Nama</th><th>ID</th><th>Posisi</th><th>Masa kerja</th><th>Login</th><th>Cek</th></tr></thead><tbody id="employee-rows"></tbody></table></div>`;
      const draw = () => {
        const q = $('#employee-search').value.toLowerCase(),
          f = $('#employee-filter').value,
          rows = x.members.filter(
            u =>
              staffGroup(u.category) === selected &&
              (!f || u.status === f) &&
              [u.name, u.nickname, u.employee].join(' ').toLowerCase().includes(q),
          );
        document
          .querySelectorAll('[data-group]')
          .forEach(b => b.setAttribute('aria-pressed', String(b.dataset.group === selected)));
        $('#employee-count').textContent = rows.length + ' karyawan';
        $('#employee-rows').innerHTML =
          rows
            .map(
              u =>
                `<tr><td><button class="text-button" data-employee="${esc(u.id)}">${staffNameLabel(u.name)}</button></td><td>${esc(u.employee)}</td><td>${esc(u.jobTitle)}</td><td data-sort="${esc(u.joinDate)}" title="${esc(u.joinDate || 'Tanggal bergabung belum diisi')}">${esc(tenure(u.joinDate))}</td><td>${{active: 'Aktif', disabled: 'Nonaktif', pending: 'Menunggu', unregistered: 'Belum punya akun'}[u.status] || esc(u.status)}</td><td><button class="secondary" data-employee="${esc(u.id)}">Cek</button></td></tr>`,
            )
            .join('') || '<tr><td colspan="5">Tidak ada karyawan sesuai filter.</td></tr>';
        document.querySelectorAll('[data-employee]').forEach(
          button =>
            (button.onclick = () => {
              const u = x.members.find(r => r.id === button.dataset.employee),
                dialog = document.createElement('dialog');
              dialog.className = 'employee-dialog';
              dialog.innerHTML = `<h3>${esc(u.name)}</h3><p>ID: ${esc(u.employee)}<br>Posisi: ${esc(u.jobTitle)}<br>Level: ${esc(u.level)}<br>Status kerja: ${esc(u.contract)}<br>Bergabung: ${esc(u.joinDate || 'Belum diisi')}<br>Masa kerja: ${esc(tenure(u.joinDate))}<br>Login: ${esc(u.status)}</p>${u.canChange ? `<button data-toggle>Ubah status pegawai</button>` : ''}<button class="secondary" data-close>Tutup</button><p role="status"></p>`;
              document.body.append(dialog);
              dialog.onclose = () => dialog.remove();
              dialog.querySelector('[data-close]').onclick = () => dialog.close();
              const toggle = dialog.querySelector('[data-toggle]');
              if (toggle)
                toggle.onclick = () => {
                  dialog.close();
                  window.openEmployment(api, u.id, u.name, employees);
                };
              dialog.showModal();
            }),
        );
      };
      document.querySelectorAll('[data-group]').forEach(
        b =>
          (b.onclick = () => {
            selected = b.dataset.group;
            draw();
          }),
      );
      bindDirectoryExport();
      $('#employee-search').oninput = draw;
      $('#employee-filter').onchange = draw;
      draw();
    } catch (e) {
      status(e.message, true);
    }
  }
  async function team() {
    window.stopMakerMedia();
    try {
      const x = await api('team');
      $('#content').innerHTML =
        `<h3>Tim & HR</h3><p class="note">Verifikasi nomor pegawai ke HR sebelum menyetujui akun. Peran admin ditetapkan oleh Kunto. Daftar Karyawan menyediakan review dan pengaturan akses login.</p><div class="tablewrap"><table><thead><tr><th>Nama / data HR</th><th>Peran</th><th>Status</th><th>Tindakan</th></tr></thead><tbody>${x.members.map(u => `<tr data-staff="${staffGroup(u.category)}" data-id="${u.id}"><td><b>${staffNameLabel(u.nickname)}</b><br><small>Data pribadi melalui menu HR</small></td><td>${u.role === 'super_admin' ? 'Super admin' : `<select data-role>${['admin', 'supervisor', 'user'].map(r => `<option ${u.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select>`}</td><td>${u.role === 'super_admin' ? 'active' : `<select data-status>${['pending', 'active', 'disabled'].map(r => `<option ${u.status === r ? 'selected' : ''}>${r}</option>`).join('')}</select>`}</td><td>${u.role === 'super_admin' ? 'Pemilik' : '<button data-save>Simpan</button><br><button class="secondary" data-reset>Reset password</button>'}</td></tr>`).join('')}</tbody></table></div>`;
      if (me.role === 'super_admin') mountDemoPasswords($('#content'));
      mountStaffFilters($('#content table'));
      document.querySelectorAll('[data-save]').forEach(
        b =>
          (b.onclick = async () => {
            const tr = b.closest('tr');
            try {
              await api('team/update', {
                id: tr.dataset.id,
                role: tr.querySelector('[data-role]').value,
                status: tr.querySelector('[data-status]').value,
              });
              status('Akun diperbarui.');
            } catch (e) {
              status(e.message, true);
            }
          }),
      );
      document.querySelectorAll('[data-reset]').forEach(
        b =>
          (b.onclick = async () => {
            try {
              const x = await api('team/reset', {id: b.closest('tr').dataset.id});
              status(x.message);
            } catch (e) {
              status(e.message, true);
            }
          }),
      );
    } catch (e) {
      status(e.message, true);
    }
  }
  function mountDemoPasswords(root) {
    const section = document.createElement('section');
    section.innerHTML =
      '<h4>Akun demo Ubu Maker</h4><form id="demo-password-form"><label>Akun demo<select name="employee"><option value="DEMO-OFFICE">Office Staff · DEMO-OFFICE</option><option value="DEMO-TUANRUMAH">Tuan Rumah · DEMO-TUANRUMAH</option><option value="DEMO-INTERN">Intern · DEMO-INTERN</option></select></label><label>Password baru<input name="password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label><button>Simpan password demo</button><p role="status"></p></form>';
    root.querySelector('.tablewrap').before(section);
    const form = section.querySelector('form'),
      message = section.querySelector('p');
    form.onsubmit = async event => {
      event.preventDefault();
      event.submitter.disabled = true;
      try {
        const result = await api('team/demo-password', Object.fromEntries(new FormData(form)));
        form.reset();
        message.textContent = result.message;
      } catch (error) {
        message.textContent = error.message;
      } finally {
        event.submitter.disabled = false;
      }
    };
  }
  async function review() {
    window.stopMakerMedia();
    try {
      const [c, r] = await Promise.all([
        fetch('/catalog-data.json').then(x => x.json()),
        api('catalog'),
      ]);
      const states = Object.fromEntries(r.reviews.map(x => [x.id, x.status]));
      $('#content').innerHTML =
        '<h3>Review kerja sama villa</h3><p class="note">Aktif: dikonfirmasi tim. Review: tetap tampil, catatan review hanya untuk admin. Tidak aktif: disembunyikan dari katalog dan rekomendasi AI.</p><div class="tablewrap"><table><thead><tr><th>Villa</th><th>Status</th><th></th></tr></thead><tbody>' +
        c
          .map(
            p =>
              `<tr data-id="${p.id}"><td>${staffNameLabel(p.name)}<br><a href="${esc(p.source)}" target="_blank" rel="noopener">Sumber ↗</a></td><td><select>${[
                ['review', 'Perlu review'],
                ['active', 'Aktif'],
                ['inactive', 'Tidak aktif'],
              ]
                .map(
                  ([v, n]) =>
                    `<option value="${v}" ${(states[p.id] || 'review') === v ? 'selected' : ''}>${n}</option>`,
                )
                .join('')}</select></td><td><button>Simpan</button></td></tr>`,
          )
          .join('') +
        '</tbody></table></div>';
      $('#content')
        .querySelectorAll('button')
        .forEach(
          b =>
            (b.onclick = async () => {
              const tr = b.closest('tr');
              try {
                await api('catalog', {id: tr.dataset.id, status: tr.querySelector('select').value});
                status('Status villa tersimpan.');
              } catch (e) {
                status(e.message, true);
              }
            }),
        );
    } catch (e) {
      status(e.message, true);
    }
  }
  async function automation() {
    window.stopMakerMedia();
    try {
      const x = await api('automation/status');
      $('#content').innerHTML =
        `<h3>Otomasi Ubu Team</h3><p><span class="badge">${x.configured ? 'Koneksi dikonfigurasi · pengiriman perlu uji email' : 'Menunggu aktivasi Apps Script'}</span></p><p>Semua otomasi menggunakan Google Apps Script milik <b>ubu.maker@gmail.com</b>. Email pemulihan dikirim ke email terdaftar dengan CC <b>ubuvilla.hrd@gmail.com</b>.</p><ol><li>Masuk ke Apps Script menggunakan ubu.maker@gmail.com.</li><li>Salin kode dari tombol di bawah ke proyek Apps Script, lalu jalankan <b>setupUbuTeam</b>.</li><li>Set Script Property <b>UBU_AUTOMATION_SECRET</b> (minimal 32 karakter acak).</li><li>Deploy sebagai Web app: Execute as Me (ubu.maker@gmail.com), akses Anyone. Endpoint memeriksa tanda tangan sebelum mengirim email.</li><li>Hubungkan URL deployment /exec dan secret melalui pengaturan server situs, lalu uji pemulihan ke akun terdaftar.</li></ol><p>Notifikasi registrasi baru: <b>${x.pendingRegistrations}</b> menunggu kirim ke HR.</p><p><button id="retry-registration" ${x.configured ? '' : 'disabled'}>Kirim ulang notifikasi HR</button></p><p><a class="btn" href="/automation/ubu-team.gs" download>Unduh kode Apps Script</a></p><p class="note">Tidak ada jadwal berkala yang diaktifkan oleh pembaruan ini. Tambahkan trigger di Apps Script sesuai tugas dan jadwal yang disepakati.</p>`;
      $('#retry-registration').onclick = async e => {
        e.target.disabled = true;
        try {
          const result = await api('automation/retry', {});
          status(result.message);
        } catch (err) {
          status(err.message, true);
        } finally {
          e.target.disabled = false;
        }
      };
    } catch (e) {
      status(e.message, true);
    }
  }
  const logActions = {
    'member.login.enabled': 'Login diaktifkan',
    'member.login.disabled': 'Login dinonaktifkan',
    'onboarding.refreshed': 'Data awal & Employee ID diperbarui',
    'onboarding.imported': 'Data awal diimpor',
    'onboarding.invited': 'Undangan uji dikirim',
    'onboarding.confirmed': 'Verifikasi pertama dikonfirmasi',
    'profile.verified': 'Profil diverifikasi HR',
    'profile.requested': 'Perubahan profil diminta',
    'profile.request.done': 'Permintaan profil diselesaikan',
    'profile.request.rejected': 'Permintaan profil ditolak',
    'profile.update': 'Profil diperbarui',
    'media.update': 'Foto & suara diperbarui',
    'password.changed': 'Password diubah',
    'registration.email.pending': 'Pemberitahuan HR menunggu pengiriman',
    'registration.email.sent': 'Registrasi diberitahukan ke HR',
    'password.recovery.emailed': 'Email pemulihan dikirim',
    'password.recovery.completed': 'Password dipulihkan',
    'password.reset.issued': 'Kode reset dibuat',
    'member.update': 'Akun diperbarui',
    'villa.active': 'Villa diaktifkan',
    'villa.inactive': 'Villa dinonaktifkan',
    'villa.review': 'Villa ditandai untuk review',
    draft: 'Draft disimpan',
    submit: 'Laporan dikirim',
    approve: 'Acknowledgement supervisor',
    acknowledge: 'Approval HR',
    supervisor_acknowledge: 'Acknowledgement supervisor',
    hr_approve: 'Approval HR',
    revision: 'Revisi diminta',
    comment: 'Komentar ditambahkan',
    assignment: 'Penugasan diubah',
    calendar: 'Kalender diubah',
    'hr.month': 'KPI HR diperbarui',
  };
  function activityLog() {
    if (me.role !== 'super_admin') return;
    window.stopMakerMedia();
    const host = $('#content'),
      logView = Symbol();
    host.logView = logView;
    const today = new Date().toLocaleDateString('en-CA', {timeZone: 'Asia/Jakarta'}),
      from = new Date(Date.parse(today + 'T00:00:00Z') - 29 * 86400000).toISOString().slice(0, 10);
    host.innerHTML = `<div class="row spread"><h3>Log Report</h3><span class="badge">Khusus super admin</span></div><form id="log-filters" class="log-filters"><label>Dari<input name="from" type="date" value="${from}" required></label><label>Sampai<input name="to" type="date" value="${today}" required></label><label>Kategori<select name="kind"><option value="">Semua</option><option value="account">Akun & villa</option><option value="report">Daily Report</option><option value="setting">Pengaturan & KPI</option></select></label><label>Cari<input name="q" type="search" maxlength="100" placeholder="Nama / aktivitas"></label><button>Tampilkan</button></form><p class="note">Riwayat aktivitas yang tercatat, terbaru di atas · WIB. Isi draft, password, dan kode reset tidak ditampilkan.</p><div id="log-message" role="status" aria-live="polite"></div><div class="tablewrap"><table class="log-table"><thead><tr><th>Waktu / pelaku</th><th>Aktivitas</th><th>Objek</th></tr></thead><tbody id="log-rows"></tbody></table></div><button type="button" id="log-more" class="secondary" hidden>Muat lagi</button>`;
    let next = null,
      request = 0,
      params;
    const load = async (append = false) => {
      if (!append) {
        const form = $('#log-filters');
        if (!form.reportValidity()) return;
        params = new URLSearchParams(new FormData(form));
        next = null;
      }
      const token = ++request,
        more = host.querySelector('#log-more'),
        message = host.querySelector('#log-message');
      more.disabled = true;
      message.textContent = 'Memuat log…';
      try {
        const query = new URLSearchParams(params);
        if (append && next) query.set('cursor', next);
        const x = await api('activity-log?' + query);
        if (
          token !== request ||
          host.logView !== logView ||
          $('#content') !== host ||
          !host.querySelector('#log-rows')
        )
          return;
        const html = x.rows
          .map(
            r =>
              `<tr><td><time>${esc(new Date(r.created * 1000).toLocaleString('id-ID', {timeZone: 'Asia/Jakarta', dateStyle: 'short', timeStyle: 'short'}))}</time><br><b>${esc(r.actor_name)}</b></td><td>${esc(logActions[r.action] || r.action)}<small>${esc({account: 'Akun & villa', report: 'Daily Report', setting: 'Pengaturan & KPI'}[r.kind])}${r.version ? ' · v' + r.version : ''}</small></td><td>${esc(r.target_name)}${r.report_date ? '<br><small>Laporan ' + esc(r.report_date) + '</small>' : ''}</td></tr>`,
          )
          .join('');
        const body = host.querySelector('#log-rows');
        if (append) body.insertAdjacentHTML('beforeend', html);
        else
          body.innerHTML = html || '<tr><td colspan="3">Belum ada log untuk filter ini.</td></tr>';
        next = x.next;
        more.hidden = !next;
        message.textContent = `${body.querySelectorAll('time').length} aktivitas ditampilkan${next ? ' · masih ada riwayat lainnya' : ''}.`;
      } catch (e) {
        if (token === request && host.querySelector('#log-message'))
          message.textContent = e.message;
      } finally {
        more.disabled = false;
      }
    };
    host.querySelector('#log-filters').onsubmit = e => {
      e.preventDefault();
      load();
    };
    host.querySelector('#log-more').onclick = () => load(true);
    load();
  }
  (async () => {
    try {
      const x = await api('me');
      me = x.member;
      ownerVerified = x.ownerVerified;
      const hashParams = new URLSearchParams(location.hash.slice(1)),
        invitation = hashParams.get('verify');
      const token = hashParams.get('reset'),
        wa = hashParams.get('activate');
      if (wa) {
        history.replaceState(null, '', location.pathname);
        activateWa(wa);
      } else if (invitation) {
        history.replaceState(null, '', location.pathname);
        firstLogin(invitation);
      } else if (token) {
        history.replaceState(null, '', location.pathname);
        reset(token);
      } else me ? enter() : login();
    } catch {
      login('Layanan belum tersedia. Silakan coba kembali.');
    }
  })();
})();
