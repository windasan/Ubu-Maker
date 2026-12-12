(() => {
  'use strict';
  const esc = s =>
    String(s ?? '').replace(
      /[&<>"']/g,
      c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c],
    );
  let view = 0,
    clock = null,
    apiRef = null,
    person = null;
  const statuses = {
    open: 'Kuis dibuka',
    closed: 'Kuis ditutup',
    upcoming: 'Dibuka Jumat pukul 06.00',
    unavailable: 'Materi belum tersedia',
  };
  const dateText = s =>
    new Date(s + 'T12:00:00+07:00').toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Jakarta',
    });
  function page() {
    return document.querySelector('#content');
  }
  function message(host, s, error = false) {
    const el = host.querySelector('[data-elevate-message]');
    if (el) {
      el.textContent = s;
      el.className = error ? 'message error' : 'message';
    }
  }
  function shell(x, tab = 'today') {
    const host = page();
    host.innerHTML = `<section class="elevate"><div class="elevate-hero"><div><small>UBU VILLA · LEARNING & GROWTH</small><h3>My Bite <span>Level Up</span></h3><p>Pengembangan diri, soft skill, dan keterampilan pengelolaan villa.</p></div><span class="badge">Jumat · 06.00–${esc(x.deadline)}</span></div><div class="elevate-nav" role="navigation" aria-label="Menu My Bite"><button data-view="today" ${tab === 'today' ? 'aria-current="page"' : ''}>Bacaan & kuis</button><button data-view="board" ${tab === 'board' ? 'aria-current="page"' : ''}>Leaderboard</button>${x.manager ? '<button data-view="recap">Rekap tim</button>' : ''}</div><div data-elevate-body></div><p data-elevate-message role="status" aria-live="polite"></p></section>`;
    host.querySelectorAll('[data-view]').forEach(b => (b.onclick = () => open(b.dataset.view)));
    return host;
  }
  async function open(tab = 'today') {
    const token = ++view;
    clearInterval(clock);
    window.stopMakerMedia?.();
    const current = page();
    current.innerHTML = '<p role="status">Memuat My Bite…</p>';
    try {
      const x = await apiRef('elevate/state');
      if (token !== view || page() !== current) return;
      const host = shell(x, tab),
        body = host.querySelector('[data-elevate-body]');
      if (tab === 'today') today(host, body, x, token);
      else if (tab === 'review') await review(host, body, x);
      else if (tab === 'board') await board(host, body, x, token);
      else if (tab === 'recap') await recap(host, body, x, token);
      else if (tab === 'settings') await settings(host, body, x, token);
    } catch (e) {
      if (token === view && page() === current) {
        current.innerHTML = '<p class="message error" role="status"></p>';
        current.firstChild.textContent = e.message;
      }
    }
  }
  function today(host, body, x, token) {
    const e = x.entry || {},
      l = x.lesson,
      done = x.history.filter(h => h.submitted && h.date === x.opensAt.slice(0, 10)),
      score = done.reduce((n, h) => n + h.score, 0);
    body.innerHTML = `<div class="elevate-stats"><div><small>KUIS JUMAT</small><strong>${e.submitted ? 'Selesai' : statuses[x.status]}</strong><span>${dateText(x.opensAt.slice(0, 10))}</span></div><div><small>SKOR PEKAN INI</small><strong>${score} poin</strong><span>${done.length} kuis selesai · maks. 6/pekan</span></div><div><small>WAKTU TERSISA</small><strong data-elevate-clock>—</strong><span>Benar 2 · salah 1 · kosong 0</span></div></div><h4>${esc(x.title)}</h4><p class="note">Baca mulai Senin hingga Minggu pukul 23.00 WIB. Kuis Jumat pukul 06.00–${esc(x.deadline)}. Bawa satu contoh penerapan ke Tu Wa Gas Selasa berikutnya.</p>${!l ? '<p class="message">Bacaan uji coba pekan ini sudah ditutup atau belum tersedia.</p>' : `<article class="elevate-reading"><span class="badge">${esc(l.category)}</span><h4>${esc(l.title)}</h4><p>${esc(l.author)} · sekitar ${l.minutes} menit</p><p><b>Fokus baca:</b> ${esc(l.focus)}</p><a class="btn" data-read-link href="${esc(l.source)}" target="_blank" rel="noopener noreferrer">Buka bacaan ↗</a><div class="elevate-practice"><b>Hubungkan dengan kehidupan & UVI</b><p>${esc(l.application)}</p></div>${!e.read && x.status === 'open' ? '<label class="elevate-check"><input type="checkbox" data-read-check> Saya telah membaca materi dan siap mengerjakan kuis.</label><button data-read-confirm disabled>Selesai membaca · buka 3 pertanyaan</button>' : ''}${!e.read && x.status !== 'open' ? '<p class="note">Bacaan tersedia. Konfirmasi dan kuis dibuka Jumat pukul 06.00 sampai ' + x.deadline + '.</p>' : ''}</article>`}<div data-quiz></div><details class="elevate-history"><summary>Riwayat bacaan & insight pekan ini</summary>${x.history.length ? x.history.map(h => `<p><b>${dateText(h.date)}</b> · ${h.submitted ? h.score + ' poin' : 'Sudah baca · belum kuis'}${h.insight ? '<br>' + esc(h.insight) : ''}${h.action ? '<br><small>Aksi: ' + esc(h.action) + '</small>' : ''}</p>`).join('') : '<p>Belum ada aktivitas pekan ini.</p>'}</details><section class="bite-guide"><h4>Poster dan panduan My Bite</h4><a href="/assets/my-bite-pilot.jpg?v=3" target="_blank" rel="noopener"><img src="/assets/my-bite-pilot.jpg?v=3" loading="lazy" style="width:100%;max-width:420px;height:auto;display:block" alt="Poster Level Up — Daily My Bite. Buka ukuran penuh.">Buka poster ukuran penuh ↗</a><details><summary>Panduan peserta, HR, dan leader</summary><h4>Sebelum Jumat</h4><p>Luangkan 10–15 menit untuk membaca materi pekan ini. Bacaan tersedia Senin sampai Minggu pukul 23.00 WIB. Pilih satu bacaan bebas untuk refleksi. Bookmark di F15 Library boleh digunakan sebagai pengingat.</p><h4>Saat kuis Jumat</h4><p>Login ke Ubu Maker, pilih My Bite, buka bacaan, lalu centang konfirmasi membaca. Jawab tiga soal pemahaman. Jawaban benar mendapat 2 poin, salah 1, dan kosong 0. Maksimal 6 poin per Jumat dan 24 poin selama uji coba.</p><p>Tulis judul bacaan bebas sekali. Jawab masing-masing pertanyaan dalam 2–3 kalimat dengan kata-katamu sendiri. Apa satu gagasan utama yang kamu tangkap? Bagaimana menerapkannya di Ubu Villa? Berikan satu contoh. Kirim jawaban sebelum kuis ditutup. Dua refleksi menjadi bahan diskusi; poin leaderboard berasal dari tiga soal pemahaman.</p><h4>Tu Wa Gas · Selasa berikutnya</h4><p>HR dan leader mengatur kelompok dan memandu diskusi bacaan pekan sebelumnya.</p><ol><li><b>5 menit</b> — tiap peserta berbagi satu ide dari bacaan bebas atau materi Jumat.</li><li><b>15 menit</b> — bahas bagaimana ide itu bisa dicoba di villa.</li><li><b>10 menit</b> — sepakati satu aksi, siapa penanggung jawabnya, dan hasil yang ingin diamati.</li></ol><p>Contoh: saat serah terima shift, catat satu pekerjaan yang masih terbuka dan siapa yang akan menindaklanjuti. Pada pertemuan berikutnya, cek apakah pekerjaan itu selesai.</p><h4>Pertemuan bulanan</h4><p>HR dan leader merekap partisipasi, hasil kuis, dan aksi tiap pekan. Setiap Ubu Maker menyebutkan satu kemampuan yang sedang dikembangkan dan satu perubahan yang sudah dicoba. Pilih praktik yang layak diteruskan. Gunakan hasil uji coba untuk menentukan ritme dan topik berikutnya, misalnya marketing, hospitality, atau kontribusi tim terhadap hasil usaha.</p><p>Hadiah menarik menanti pada pengumuman leaderboard akhir di pertengahan Desember, berdasarkan total poin empat Jumat.</p><a href="https://www.f15library.com/collections" target="_blank" rel="noopener">Jelajahi F15 Library ↗</a></details></section>`;
    const offset = x.serverNow - Date.now();
    const tick = () => {
      if (token !== view || !host.isConnected) {
        clearInterval(clock);
        return;
      }
      const now = Date.now() + offset,
        close = Date.parse(x.closesAt),
        op = Date.parse(x.opensAt),
        left = Math.max(0, Math.floor((close - now) / 1000));
      host.querySelector('[data-elevate-clock]').textContent = e.submitted
        ? 'Sudah dikirim'
        : now < op
          ? 'Mulai 06.00'
          : !left
            ? 'Waktu habis'
            : `${String(Math.floor(left / 3600)).padStart(2, '0')}:${String(Math.floor(left / 60) % 60).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
      if (x.status === 'upcoming' && now >= op && now < close) {
        clearInterval(clock);
        open();
        return;
      }
      if (now >= close && !e.submitted) {
        host
          .querySelectorAll('[data-read-confirm], [data-submit]')
          .forEach(b => (b.disabled = true));
      }
    };
    tick();
    clock = setInterval(tick, 1000);
    const confirm = host.querySelector('[data-read-confirm]'),
      check = host.querySelector('[data-read-check]');
    if (confirm) {
      check.onchange = () => (confirm.disabled = !check.checked);
      confirm.onclick = async () => {
        confirm.disabled = true;
        try {
          await apiRef('elevate/read', {date: x.date, lessonId: l.id, confirm: check.checked});
          if (token === view) open();
        } catch (err) {
          message(host, err.message, true);
          confirm.disabled = false;
        }
      };
    }
    const quiz = host.querySelector('[data-quiz]');
    if (e.submitted) {
      quiz.innerHTML = `<div class="elevate-result"><h4>Terima kasih sudah bertumbuh hari ini!</h4><strong>${e.score} / 6 poin</strong><p>${esc(e.insight)}</p>${e.action ? '<p>Aksi: ' + esc(e.action) + '</p>' : ''}<p class="note">Jawaban terkunci. Pembahasan tersedia setelah pukul ${x.deadline}.</p>${x.status === 'closed' && e.feedback ? e.feedback.map((f, i) => `<p><b>${i + 1}. ${esc(l.questions[i].prompt)}</b><br>${f.points === 2 ? 'Benar · 2 poin' : f.points === 1 ? 'Salah · 1 poin' : 'Kosong · 0 poin'}<br>Jawaban: ${esc(l.questions[i].options[f.correct])}<br>${esc(f.explanation)}</p>`).join('') : ''}</div>`;
      return;
    }
    if (!e.read || !l?.questions || x.status !== 'open') return;
    quiz.innerHTML = `<form class="elevate-quiz"><h4>Tiga pertanyaan · pahami dan terapkan</h4><p class="note">Boleh melewati soal (0 poin). Jawaban salah mendapat 1 poin. Pengiriman hanya sekali, sebelum ${x.deadline}.</p>${l.questions.map((q, i) => `<fieldset><legend>${i + 1}. ${esc(q.prompt)}</legend>${q.options.map((o, j) => `<label><input type="radio" name="q${i}" value="${j}"> ${esc(o)}</label>`).join('')}<label class="note"><input type="radio" name="q${i}" value="" checked> Lewati · 0 poin</label></fieldset>`).join('')}<label>Judul bacaan bebas pekan ini<input name="book" required maxlength="150">Apa satu gagasan utama yang kamu tangkap?<textarea name="insight" required maxlength="1300" placeholder="Tulis 2–3 kalimat dengan kata-katamu sendiri"></textarea></label><label>Bagaimana menerapkannya di Ubu Villa? Berikan satu contoh.<textarea name="action" required maxlength="800" placeholder="Contoh: memperjelas status pembayaran pada handover"></textarea></label><button data-submit>Kirim jawaban hari ini</button></form>`;
    const form = quiz.querySelector('form');
    form.onsubmit = async ev => {
      ev.preventDefault();
      const f = new FormData(form),
        answers = [0, 1, 2].map(i => (f.get('q' + i) === '' ? null : Number(f.get('q' + i)))),
        n = answers.filter(a => a === null).length;
      if (
        !window.confirm(
          `Kirim jawaban${n ? ' dengan ' + n + ' soal kosong (0 poin)' : ''}? Setelah dikirim tidak dapat diulang.`,
        )
      )
        return;
      const btn = form.querySelector('button');
      btn.disabled = true;
      try {
        await apiRef('elevate/submit', {
          date: x.date,
          lessonId: l.id,
          answers,
          insight: f.get('book') + ' — ' + f.get('insight'),
          action: f.get('action'),
        });
        if (token === view) {
          window.refreshElevateReminder?.();
          celebrate(l);
          open();
        }
      } catch (err) {
        message(host, err.message, true);
        btn.disabled = false;
      }
    };
  }
  function celebrate(book) {
    const dialog = document.createElement('dialog');
    dialog.className = 'bite-celebrate';
    dialog.innerHTML =
      '<div aria-hidden="true" class="bite-sparks">✨　🎆　✨</div><h3>Terima kasih sudah membaca ' +
      esc(book.title) +
      '!</h3><p>' +
      esc(book.focus) +
      '</p><p>Apa pun hasil kuismu, satu hal yang kamu coba bisa membawa kebaikan bagi Ubu Team, keluarga, dan masyarakat Indonesia.</p><form method="dialog"><button>Tutup</button></form>';
    document.body.append(dialog);
    dialog.addEventListener('close', () => dialog.remove(), {once: true});
    dialog.showModal();
  }
  async function review(host, body, x) {
    body.innerHTML =
      '<h4>Evaluasi pekanan</h4><p>Jumat 15.00 WIB hingga Senin ' +
      x.deadline +
      '. Delapan soal (maks. 16 poin), satu buku favorit, dan dua insight wajib. Pada hari Senin, kuis harian juga tersedia mulai 06.00 WIB.</p>';
    if (!x.reviewOpen) return;
    const panel = document.createElement('div');
    body.append(panel);
    const show = r => {
      if (r.submitted) {
        panel.textContent = 'Selesai · ' + r.score + ' / 16 poin';
        return;
      }
      if (!r.started) {
        panel.innerHTML = '<button>Mulai evaluasi dan pencatatan waktu</button>';
        panel.firstChild.onclick = async () => {
          try {
            show(await apiRef('elevate/review/start', {week: r.week}));
          } catch (e) {
            message(host, e.message, true);
          }
        };
        return;
      }
      panel.innerHTML = `<form class="elevate-quiz">${r.questions.map((q, i) => `<fieldset><legend>${i + 1}. ${esc(q.prompt)}</legend>${q.options.map((o, j) => `<label><input type="radio" name="q${i}" value="${j}"> ${esc(o)}</label>`).join('')}<label><input type="radio" checked name="q${i}" value=""> Lewati</label></fieldset>`).join('')}<label>Bacaan paling bermanfaat<select required name="favorite"><option value="">Pilih bacaan</option>${r.books.map(b => `<option value="${esc(b.id)}">${esc(b.title)}</option>`).join('')}</select></label>${[
        ['personal', 'untuk diri sendiri'],
        ['villa', 'untuk Ubu Villa'],
      ]
        .map(
          ([k, t]) =>
            `<label>Satu insight ${t}<textarea required maxlength="1500" name="${k}"></textarea></label><button type="button" data-dictate="${k}">Dikte insight ${t}</button>`,
        )
        .join(
          '',
        )}<p>Ketik atau gunakan mikrofon. Periksa transkrip sebelum mengirim.</p><button type="submit">Kirim evaluasi</button></form>`;
      const form = panel.firstChild;
      form.querySelectorAll('[data-dictate]').forEach(
        btn =>
          (btn.onclick = () => {
            const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
            if (!Speech) {
              message(host, 'Gunakan mikrofon pada keyboard perangkat atau ketik insight.');
              return;
            }
            const voice = new Speech();
            voice.lang = 'id-ID';
            voice.onresult = e => {
              const field = form.elements[btn.dataset.dictate];
              field.value = (field.value + ' ' + e.results[0][0].transcript).trim();
            };
            voice.onerror = () =>
              message(host, 'Dikte terhenti. Coba lagi atau ketik insight.', true);
            voice.start();
          }),
      );
      form.onsubmit = async e => {
        e.preventDefault();
        const f = new FormData(form);
        if (!confirm('Kirim evaluasi pekan ini? Jawaban akan dikunci.')) return;
        try {
          const z = await apiRef('elevate/review/submit', {
            week: r.week,
            answers: r.questions.map((_, i) =>
              f.get('q' + i) === '' ? null : Number(f.get('q' + i)),
            ),
            favorite: f.get('favorite'),
            personal: f.get('personal'),
            villa: f.get('villa'),
          });
          show({submitted: true, score: z.score});
          window.refreshElevateReminder?.();
        } catch (err) {
          message(host, err.message, true);
        }
      };
    };
    show(await apiRef('elevate/review'));
  }

  async function board(host, body, x, token) {
    const week = body.dataset.boardWeek || x.week;
    const r = await apiRef('elevate/leaderboard?week=' + week);
    if (token !== view) return;
    body.innerHTML = `<h4>Leaderboard pekan ${dateText(r.week)}</h4><label>Pilih Senin awal pekan <input type="date" data-board-week step="7" min="2026-11-09" value="${r.week}"></label><p class="note">Hadiah menarik menanti di akhir leaderboard. Pengumuman pada pertengahan Desember. Kuis untuk belajar dan saling mendukung.</p><div class="tablewrap"><table><thead><tr><th>Peringkat</th><th>Ubu Maker</th><th>Poin</th><th>Total uji coba / 24</th><th>Total durasi</th></tr></thead><tbody>${r.rows.map(p => `<tr class="${p.mine ? 'elevate-mine' : ''}"><td>${p.rank}</td><td>${staffNameLabel(p.name)}${p.mine ? ' · Anda' : ''}</td><td><b>${p.score}</b></td><td>${p.pilotScore}</td><td>${p.completed ? p.duration + ' detik' : '—'}</td></tr>`).join('') || '<tr><td colspan="4">Belum ada peserta.</td></tr>'}</tbody></table></div>`;
    body.querySelector('[data-board-week]').onchange = e => {
      body.dataset.boardWeek = e.target.value;
      board(host, body, x, token).catch(err => message(host, err.message, true));
    };
  }
  async function recap(host, body, x, token) {
    body.innerHTML = `<div class="row spread"><h4>Rekap My Bite · HR, Nandar & Kunto</h4><label>Tanggal<input data-date type="date" min="2026-11-11" max="${x.date}" value="${x.date}"></label><button data-export class="secondary">Unduh CSV</button></div><div data-recap></div>`;
    let r = null,
      request = 0;
    const draw = async () => {
      const id = ++request;
      try {
        const next = await apiRef('elevate/recap?date=' + body.querySelector('[data-date]').value);
        if (token !== view || id !== request) return;
        r = next;
        body.querySelector('[data-recap]').innerHTML =
          `<p class="message">${r.completed} dari ${r.total} sudah mengerjakan · ${r.total - r.completed} belum mengirim</p><div class="tablewrap"><table class="elevate-recap"><thead><tr><th>Ubu Maker</th><th>Bacaan / status</th><th>Kuis Jumat</th><th>Pekan ini</th><th>Insight & aksi</th></tr></thead><tbody>${r.rows.map(p => `<tr><td><b>${staffNameLabel(p.nickname)}</b><br><small>${esc(p.division)}</small></td><td>${esc(p.lesson)}<br><span class="badge">${esc(p.status)}</span></td><td>${p.score === null ? '—' : p.score + ' / 6'}${p.submitted ? '<br><small>' + new Date(p.submitted * 1000).toLocaleTimeString('id-ID', {timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit'}) + ' WIB</small>' : ''}</td><td>${p.weekScore} poin<br><small>${p.weekCompleted} hari</small></td><td>${esc(p.insight) || '—'}${p.action ? '<br><small>Aksi: ' + esc(p.action) + '</small>' : ''}</td></tr>`).join('')}</tbody></table></div>`;
      } catch (e) {
        message(host, e.message, true);
      }
    };
    body.querySelector('[data-date]').onchange = draw;
    body.querySelector('[data-export]').onclick = () => {
      if (!r) return;
      const cell = s =>
          '"' +
          String(s ?? '')
            .replace(/^[=+@-]/, "'$&")
            .replaceAll('"', '""') +
          '"',
        rows = [
          [
            'Tanggal',
            'Nama',
            'ID',
            'Divisi',
            'Bacaan',
            'Status',
            'Skor harian',
            'Skor pekan',
            'Kuis selesai',
            'Insight',
            'Aksi',
            'Evaluasi',
            'Favorit',
            'Insight pribadi',
            'Insight UVI',
          ],
          ...r.rows.map(p => [
            r.date,
            p.nickname,
            p.employee,
            p.division,
            p.lesson,
            p.status,
            p.score,
            p.weekScore,
            p.weekCompleted,
            p.insight,
            p.action,
            p.weekly?.score,
            p.weekly?.favorite,
            p.weekly?.personal,
            p.weekly?.villa,
          ]),
        ];
      const blob = new Blob(['\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n')], {
          type: 'text/csv;charset=utf-8',
        }),
        url = URL.createObjectURL(blob),
        a = document.createElement('a');
      a.href = url;
      a.download = 'My_Bite_' + r.date + '.csv';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    };
    await draw();
  }
  async function settings(host, body, x, token) {
    body.innerHTML = `<h4>Atur bacaan hari kerja</h4><p class="note">Pilih bacaan yang seimbang: pengembangan diri, soft skill, dan technical skill short-term rental management. Setiap bacaan memerlukan tiga soal, kunci, dan pembahasan. Pekan berjalan dikunci mulai Senin pukul 06.00 WIB.</p><label>Senin awal pekan<input data-week type="date" value="${x.week}" min="${x.week}"></label><button data-load class="secondary">Muat pekan</button><form data-editor></form>`;
    let updated = 0;
    const load = async () => {
      try {
        const week = body.querySelector('[data-week]').value,
          r = await apiRef('elevate/weeks?week=' + week);
        if (token !== view) return;
        const p = r.plan || {...r.template, week, startDate: week};
        updated = r.plan?.updated || 0;
        const f = body.querySelector('[data-editor]');
        f.innerHTML = `<label>Tema pekan<input name="title" maxlength="150" required value="${esc(p.title)}"></label><label>Tanggal mulai<input name="startDate" type="date" required value="${esc(p.startDate)}"></label>${p.lessons
          .map(
            (l, i) =>
              `<details class="elevate-edit" ${i === 0 ? 'open' : ''}><summary>Bacaan ${i + 1} · ${esc(l.title)}</summary><input name="id${i}" type="hidden" value="${esc(l.id)}">${[
                ['title', 'Judul buku'],
                ['author', 'Penulis'],
                ['category', 'Kategori / keterampilan'],
                ['source', 'Link bacaan HTTPS'],
                ['focus', 'Fokus bagian yang dibaca'],
                ['minutes', 'Estimasi menit'],
                ['application', 'Materi praktik kehidupan / UVI'],
              ]
                .map(
                  ([k, label]) =>
                    `<label>${label}${k === 'application' ? `<textarea name="${k}${i}" required maxlength="4000">${esc(l[k])}</textarea>` : `<input name="${k}${i}" type="${k === 'minutes' ? 'number' : k === 'source' ? 'url' : 'text'}" ${k === 'minutes' ? 'min="1" max="120"' : ''} required value="${esc(l[k])}">`}</label>`,
                )
                .join(
                  '',
                )}${l.questions.map((q, j) => `<fieldset><legend>Soal ${j + 1}</legend><label>Pertanyaan<input name="prompt${i}_${j}" required maxlength="500" value="${esc(q.prompt)}"></label><label>Opsi · satu pilihan per baris<textarea name="options${i}_${j}" required>${esc(q.options.join('\n'))}</textarea></label><label>Nomor opsi benar (mulai dari 1)<input type="number" name="correct${i}_${j}" min="1" max="5" required value="${q.correct + 1}"></label><label>Pembahasan<input name="explanation${i}_${j}" required required maxlength="800" value="${esc(q.explanation)}"></label></fieldset>`).join('')}</details>`,
          )
          .join('')}<p><button>Terbitkan bacaan</button></p>`;
        f.onsubmit = async ev => {
          ev.preventDefault();
          const b = new FormData(f),
            lessons = p.lessons.map((l, i) => {
              const v = {id: b.get('id' + i)};
              for (const k of [
                'title',
                'author',
                'category',
                'source',
                'focus',
                'minutes',
                'application',
              ])
                v[k] = k === 'minutes' ? Number(b.get(k + i)) : b.get(k + i);
              v.questions = [0, 1, 2].map(j => ({
                prompt: b.get(`prompt${i}_${j}`),
                options: String(b.get(`options${i}_${j}`))
                  .split('\n')
                  .map(s => s.trim())
                  .filter(Boolean),
                correct: Number(b.get(`correct${i}_${j}`)) - 1,
                explanation: b.get(`explanation${i}_${j}`),
              }));
              return v;
            });
          if (!window.confirm('Terbitkan kumpulan bacaan ini untuk seluruh Ubu Maker?')) return;
          const btn = f.querySelector('button');
          btn.disabled = true;
          try {
            const z = await apiRef('elevate/publish', {
              week,
              title: b.get('title'),
              startDate: b.get('startDate'),
              lessons,
              expectedUpdated: updated,
            });
            await load();
            message(host, z.message);
          } catch (e) {
            message(host, e.message, true);
          } finally {
            btn.disabled = false;
          }
        };
      } catch (e) {
        message(host, e.message, true);
      }
    };
    body.querySelector('[data-load]').onclick = load;
    await load();
  }
  window.openElevate = (me, api) => {
    person = me;
    apiRef = api;
    open();
  };
  let reminderTimer = null;
  window.mountElevateReminder = (me, api) => {
    clearInterval(reminderTimer);
    const anchor = document.querySelector('#elevate-reminder');
    if (!anchor) return;
    const refresh = async () => {
      if (!anchor.isConnected) {
        clearInterval(reminderTimer);
        return;
      }
      try {
        const x = await api('elevate/state');
        if (!anchor.isConnected) return;
        const weekly = x.reviewOpen ? await api('elevate/review') : null;
        const pending =
          (weekly && !weekly.submitted) || (x.status === 'open' && !x.entry?.submitted);
        anchor.hidden = !pending;
        if (pending) {
          anchor.innerHTML = `<span><b>My Bite belum selesai.</b> ${x.serverNow >= Date.parse(x.closesAt) - 3600000 ? 'Pengingat: ' : ''}${weekly && !weekly.submitted ? 'Evaluasi pekanan ditutup Senin ' + x.deadline + '.' : 'Kuis hari ini ditutup ' + x.deadline + '.'}</span><button class="secondary">Buka My Bite</button>`;
          anchor.querySelector('button').onclick = () => window.openElevate(me, api);
        }
      } catch {
        anchor.hidden = true;
      }
    };
    window.refreshElevateReminder = refresh;
    refresh();
    reminderTimer = setInterval(refresh, 60000);
  };
})();
