(() => {
  const esc = v =>
    String(v ?? '').replace(
      /[&<>"']/g,
      c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c],
    );
  const app = () =>
    (matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) &&
    /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent);
  const deadline =
    '<p><b>Batas pengisian: 11 November 2026 pukul 08.00 WIB.</b> Rapat: 11 November 2026.</p>';
  const heading = '<h3>Kuis dan persiapan rapat</h3>';
  function field(f, i) {
    const name = 'f' + i;
    const opts = arr => arr.map(s => '<option>' + esc(s) + '</option>').join('');
    let control;
    if (f.type === 'stars')
      control =
        '<div class="quiz-stars">' +
        [1, 2, 3, 4, 5]
          .map(
            n =>
              '<label><input required type="radio" name="' +
              name +
              '" value="' +
              n +
              '">' +
              n +
              ' ★</label>',
          )
          .join('') +
        '</div>';
    else if (f.type === 'select')
      control =
        '<select required name="' +
        name +
        '"><option value="">Pilih</option>' +
        opts(f.choices) +
        '</select>';
    else if (f.type === 'paragraph')
      control = '<textarea required maxlength="2500" name="' + name + '" rows="3"></textarea>';
    else if (['number', 'percent'].includes(f.type))
      control =
        '<input required type="number" step="any" min="0" ' +
        (f.type === 'percent' ? 'max="100"' : '') +
        ' name="' +
        name +
        '"><label><input type="checkbox" data-unknown="' +
        name +
        '"> Belum tersedia</label>';
    else if (f.type === 'date') control = '<input required type="date" name="' + name + '">';
    else control = '<input required maxlength="350" name="' + name + '">';
    return '<fieldset><legend>' + esc(f.label) + '</legend>' + control + '</fieldset>';
  }
  function meetingFields(fields) {
    const sections = new Set();
    return fields
      .map((f, i) => {
        if (!f.section) return field(f, i);
        if (sections.has(f.section)) return '';
        sections.add(f.section);
        const group = fields
          .map((v, index) => ({...v, index}))
          .filter(v => v.section === f.section);
        const months = [...new Set(group.map(v => v.col))];
        const hint =
          f.type === 'poolStars'
            ? 'Klik satu nilai per bulan. 1 ★ sangat jelek, 2 ★ jelek, 3 ★ cukup, 4 ★ baik, 5 ★ sangat baik.'
            : f.section.startsWith('Jumlah konten')
              ? 'Isi jumlah konten yang diproduksi tiap bulan untuk akun ini. Hitung post feed, reel, dan story secara terpisah. Isi 0 jika tidak ada.'
              : f.section === 'Reservasi Oktober 2026 per villa'
                ? 'Isi jumlah transaksi booking OTA, total transaksi booking dari seluruh channel (termasuk OTA), dan jumlah unit villa terdaftar. Persentase OTA dihitung dari transaksi OTA dibagi total transaksi.'
                : '';
        return (
          '<fieldset class="monthly-grid"><legend>' +
          esc(f.section) +
          '</legend>' +
          (hint ? '<p>' + esc(hint) + '</p>' : '') +
          '<div class="tablewrap"><table><thead><tr><td></td>' +
          months.map(m => '<td><b>' + esc(m) + '</b></td>').join('') +
          '</tr></thead><tbody>' +
          [...new Set(group.map(v => v.row))]
            .map(
              row =>
                '<tr><td>' +
                esc(row) +
                '</td>' +
                group
                  .filter(v => v.row === row)
                  .map(v => {
                    const name = 'f' + v.index,
                      attrs = ' required aria-label="' + esc(v.label) + '" name="' + name + '"';
                    const control =
                      v.type === 'poolStars'
                        ? '<div class="pool-stars">' +
                          v.choices
                            .map(
                              (value, j) =>
                                '<label title="' +
                                esc(value) +
                                '"><input required type="radio" name="' +
                                name +
                                '" value="' +
                                esc(value) +
                                '" aria-label="' +
                                esc(v.label + ' — ' + value) +
                                '"><span>' +
                                (j < 5 ? j + 1 + ' ★' : 'Belum dinilai') +
                                '</span></label>',
                            )
                            .join('') +
                          '</div>'
                        : v.type === 'text' || v.type === 'paragraph'
                          ? '<textarea rows="2" maxlength="' +
                            (v.type === 'text' ? 350 : 2500) +
                            '"' +
                            attrs +
                            '></textarea>'
                          : v.choices
                            ? '<select' +
                              attrs +
                              '><option value="">Pilih</option>' +
                              v.choices.map(o => '<option>' + esc(o) + '</option>').join('') +
                              '</select>'
                            : '<input type="number" step="1" ' +
                              (['number', 'count'].includes(v.type) ? 'min="0"' : '') +
                              attrs +
                              '><label><input type="checkbox" data-unknown="' +
                              name +
                              '"> N/A</label>';
                    return '<td>' + control + '</td>';
                  })
                  .join('') +
                '</tr>',
            )
            .join('') +
          '</tbody></table></div></fieldset>'
        );
      })
      .join('');
  }
  function showReceipt(host, preview) {
    const dialog = document.createElement('dialog');
    dialog.className = 'quiz-receipt';
    dialog.setAttribute('aria-labelledby', 'oct-receipt-title');
    dialog.innerHTML =
      '<img src="/ubu-team-desember.webp" alt="Tim Ubu bersorak bersama di tepi kolam villa"><h3 id="oct-receipt-title">' +
      (preview ? 'Contoh konfirmasi' : 'Jawabanmu sudah tersimpan!') +
      '</h3><p>Terima kasih, Ubu Maker! Yuk, sambut tamu dengan sepenuh hati. Bersama menuju okupansi 100% di Desember 2026! 🌿</p><button autofocus>Siap, semangat!</button>';
    host.append(dialog);
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.onclose = () => dialog.remove();
    dialog.showModal();
  }
  window.octQuiz = async (me, api, archiveHost) => {
    const host = archiveHost || document.querySelector('#content');
    const paint = html =>
      (host.innerHTML =
        (me.employee === 'U01019' ? '<h3>Kuis perbandingan website</h3>' : heading) +
        deadline +
        html);
    const error = err => {
      const msg = host.querySelector('[role=status]');
      if (msg) msg.textContent = err.message;
    };
    if (['U01001', 'U01003'].includes(me.employee)) {
      try {
        const {rows} = await api('quiz/meeting');
        paint(
          '<h4>Jawaban persiapan rapat</h4>' +
            (!rows.length
              ? '<p>Belum ada jawaban yang dikirim untuk Rahmat, Nandar, dan Kunto.</p>'
              : rows
                  .map(
                    r =>
                      '<details><summary>' +
                      esc(r.name) +
                      '</summary>' +
                      r.extra
                        .map(f => '<p><b>' + esc(f.label) + '</b><br>' + esc(f.value) + '</p>')
                        .join('') +
                      '</details>',
                  )
                  .join('')),
        );
      } catch (err) {
        paint('<p>' + esc(err.message) + '</p>');
      }
      return;
    }
    if (me.employee === 'U01002') {
      try {
        const {rows} = await api('quiz/summary'),
          done = rows
            .filter(r => r.submitted)
            .sort((a, b) => b.score / b.total - a.score / a.total || a.ms - b.ms);
        paint(
          '<p>' +
            done.length +
            ' dari ' +
            rows.length +
            ' peserta sudah submit.</p><h4>Peringkat</h4>' +
            (!done.length
              ? '<p>Belum ada hasil.</p>'
              : '<ol>' +
                done
                  .map(
                    r =>
                      '<li><strong>' +
                      esc(r.name) +
                      '</strong> · ' +
                      r.score +
                      '/' +
                      r.total +
                      ' · ' +
                      (r.ms / 1000).toFixed(1) +
                      ' detik <progress max="' +
                      r.total +
                      '" value="' +
                      r.score +
                      '"></progress></li>',
                  )
                  .join('') +
                '</ol>') +
            '<h4>Rekap peserta</h4>' +
            rows
              .map(
                r =>
                  '<details><summary>' +
                  esc(r.name) +
                  ' · ' +
                  (r.submitted ? 'Sudah submit' : r.started ? 'Sedang mengisi' : 'Belum mulai') +
                  '</summary>' +
                  r.answers
                    .map(
                      a =>
                        '<p>' +
                        esc(a.label) +
                        '<br>' +
                        esc(a.value) +
                        ' ' +
                        (a.correct ? '✓' : '✗') +
                        '</p>',
                    )
                    .join('') +
                  r.extra
                    .map(a => '<p><b>' + esc(a.label) + '</b><br>' + esc(a.value) + '</p>')
                    .join('') +
                  '</details>',
              )
              .join(''),
        );
      } catch (err) {
        paint('<p>' + esc(err.message) + '</p>');
      }
      return;
    }
    if (archiveHost) {
      paint('<p>Arsip kuis telah ditutup. Jawaban yang sudah dikirim tetap tersimpan.</p>');
      return;
    }
    if (!app() && !me.preview) {
      paint(
        '<p>Pasang Ubu Hospitality di HP, lalu buka dari ikon aplikasi di layar utama untuk mengaktifkan kuis. Di iPhone gunakan Safari → Bagikan → Tambahkan ke Layar Utama.</p>',
      );
      return;
    }
    paint(
      '<p>' +
        (me.employee === 'U01019'
          ? 'Jawab 9 soal tentang persamaan dan perbedaan ubu.team dan ubuvilla.com, termasuk otomasi dan Ask Ubu. Perbandingan mengacu konten yang ditinjau pada 9 November 2026; tidak menyimpulkan seluruh kemampuan backend web lama.'
          : 'Jawab 7 soal lintas divisi.') +
        ' Waktu dihitung sejak menekan Mulai hingga pilihan dikunci. Jawaban rapat, jika ada, dikirim bersama hasil kuis.</p><button id="quiz-start">Mulai / lanjutkan kuis</button><p role="status"></p>',
    );
    const call = (p, b = {}) => api('quiz/' + p, {...b, mobileApp: app()});
    host.querySelector('button').onclick = async e => {
      e.target.disabled = true;
      try {
        const state = await call('start');
        if (state.submitted) {
          paint('<p>Jawaban Anda sudah terkirim. Terima kasih! 🌿</p>');
          return;
        }
        const extra = () => {
          paint(
            '<form id="oct-extra">' +
              (state.fields.length
                ? '<h4>Persiapan rapat untuk Rahmat Hidayat, Nandar, dan Kunto</h4>'
                : '<p>Pilihan sudah dikunci.</p>') +
              meetingFields(state.fields) +
              (me.employee === 'U01005' ? '<output id="ota-shares"></output>' : '') +
              '<button>Kirim kuis dan jawaban</button><p role="status"></p></form>',
          );
          const f = host.querySelector('form');
          (state.previousExtra || []).forEach((v, i) => {
            const input = f.elements['f' + i],
              unknown = f.querySelector('[data-unknown="f' + i + '"]');
            if (!input) return;
            if (unknown && v === 'Belum tersedia') {
              unknown.checked = true;
              input.disabled = true;
            } else input.value = v;
          });
          f.oninput = () => {
            for (const box of f.querySelectorAll('[data-unknown]'))
              f.elements[box.dataset.unknown].disabled = box.checked;
            if (me.employee === 'U01005') {
              f.querySelector('output').textContent = ['Pulowatu', 'Nara', 'Amara', 'Amarta']
                .map((v, i) => {
                  const a = f.elements['f' + 3 * i],
                    b = f.elements['f' + (3 * i + 1)];
                  return (
                    v +
                    ': ' +
                    (!a.disabled && !b.disabled && a.value !== '' && Number(b.value) > 0
                      ? ((100 * a.value) / b.value).toFixed(1) + '%'
                      : '—')
                  );
                })
                .join(' · ');
            }
          };
          f.onsubmit = async e => {
            e.preventDefault();
            const btn = e.submitter;
            btn.disabled = true;
            try {
              await call('submit', {
                extra: state.fields.map((_, i) =>
                  f.querySelector('[data-unknown="f' + i + '"]')?.checked
                    ? 'Belum tersedia'
                    : f.elements['f' + i].value.trim(),
                ),
              });
              paint(
                '<p role="status">' +
                  (me.preview
                    ? 'Simulasi selesai.'
                    : 'Kuis dan jawaban sudah terkirim. Terima kasih! 🌿') +
                  '</p>',
              );
              showReceipt(host, me.preview);
            } catch (err) {
              error(err);
              btn.disabled = false;
            }
          };
        };
        if (state.locked) {
          extra();
          return;
        }
        paint(
          '<form>' +
            state.questions
              .map(
                (q, i) =>
                  '<fieldset><legend>' +
                  (i + 1) +
                  '. ' +
                  esc(q.prompt) +
                  '</legend>' +
                  q.options
                    .map(
                      (v, j) =>
                        '<label class="quiz-option"><input type="radio" required name="q' +
                        i +
                        '" value="' +
                        j +
                        '"> ' +
                        String.fromCharCode(65 + j) +
                        '. ' +
                        esc(v) +
                        '</label>',
                    )
                    .join('') +
                  '</fieldset>',
              )
              .join('') +
            '<button>Kunci ' +
            state.questions.length +
            ' pilihan dan lanjutkan</button><p role="status"></p></form>',
        );
        host.querySelector('form').onsubmit = async e => {
          e.preventDefault();
          e.submitter.disabled = true;
          try {
            const d = new FormData(e.target);
            await call('lock', {answers: state.questions.map((_, i) => Number(d.get('q' + i)))});
            extra();
          } catch (err) {
            error(err);
            e.submitter.disabled = false;
          }
        };
      } catch (err) {
        error(err);
        e.target.disabled = false;
      }
    };
  };
})();
