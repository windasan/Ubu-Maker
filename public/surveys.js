(() => {
  const esc = v =>
    String(v ?? '').replace(
      /[&<>"']/g,
      c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c],
    );
  window.openQuizSurveys = async (me, api) => {
    const host = document.querySelector('#content');
    if (!host) return;
    host.innerHTML = '<section id="survey-center">Memuat survei…</section>';
    const root = host.firstElementChild;
    async function menu() {
      const s = await api('surveys/state');
      if (!root.isConnected) return;
      root.innerHTML =
        '<h3>Kuis & Survei</h3>' +
        s.forms
          .map(
            f =>
              '<button data-form="' +
              f.id +
              '" ' +
              (f.done ? 'disabled' : '') +
              '>' +
              esc(f.title) +
              (f.done ? ' · Sudah dikirim' : '') +
              '</button>',
          )
          .join(' ') +
        (s.forms.length ? '' : '<p>Belum ada survei untuk akun ini.</p>') +
        (s.publish && !s.live
          ? '<button data-open>Buka evaluasi untuk semua staf Office</button>'
          : '') +
        Object.entries(s.reports)
          .map(
            ([k, t]) =>
              '<p><button class="secondary" data-report="' +
              k +
              '">Hasil · ' +
              esc(t) +
              '</button> ' +
              (s.reset
                ? '<button class="secondary" data-reset="' + k + '">Reset jawaban</button>'
                : '') +
              '</p>',
          )
          .join('') +
        '<details><summary>Arsip kuis 11 November</summary><button data-archive>Lihat arsip</button><div data-old></div></details>';
      if (['U01003', 'U01019'].includes(me.employee)) {
        const b = document.createElement('button');
        b.textContent = 'Keputusan Maintenance & Renovasi';
        b.onclick = () => window.openMaintenance(api, true);
        root.querySelector('h3').after(b);
      }
      root.querySelector('[data-archive]').onclick = () =>
        window.octQuiz(me, api, root.querySelector('[data-old]'));
      root
        .querySelectorAll('[data-form]')
        .forEach(b => (b.onclick = () => form(s.forms.find(f => f.id === b.dataset.form))));
      root
        .querySelectorAll('[data-report]')
        .forEach(b => (b.onclick = () => results(b.dataset.report).catch(e => alert(e.message))));
      root.querySelectorAll('[data-reset]').forEach(
        b =>
          (b.onclick = async () => {
            if (confirm('Hapus seluruh jawaban untuk ' + s.reports[b.dataset.reset] + '?')) {
              await api('surveys/reset', {kind: b.dataset.reset});
              await menu();
            }
          }),
      );
      const open = root.querySelector('[data-open]');
      if (open)
        open.onclick = async () => {
          await api('surveys/publish', {kind: 'office'});
          await menu();
        };
    }
    function form(f) {
      const answers = f.questions.map(q => (q.type === 'rating' ? null : ''));
      root.innerHTML =
        '<button data-back class="secondary">Kembali</button><h3>' +
        esc(f.title) +
        '</h3><p>1 = sangat tidak setuju, 5 = sangat setuju. 3 = netral.</p><form>' +
        (f.id === 'intern'
          ? '<label><input type="checkbox" name="ending" required> Saya sedang menyelesaikan masa internship Ubu.</label>'
          : '') +
        f.questions
          .map(
            (q, i) =>
              '<fieldset class="survey-field"><legend>' +
              (i + 1) +
              '. ' +
              esc(q.label) +
              '</legend>' +
              (q.hint ? '<small class="survey-hint">' + esc(q.hint) + '</small>' : '') +
              (q.type === 'rating'
                ? '<div class="scale-ends"><span>Sangat tidak setuju</span><span>Sangat setuju</span></div><div class="stars">' +
                  [1, 2, 3, 4, 5]
                    .map(
                      n =>
                        '<button type="button" aria-label="' +
                        n +
                        ' dari 5" aria-pressed="false" data-star="' +
                        n +
                        '"><small aria-hidden="true">★</small>' +
                        n +
                        '</button>',
                    )
                    .join('') +
                  '</div><label><input type="checkbox">Tidak tahu / tidak terkait</label>'
                : '<div class="survey-answer"><textarea rows="6" maxlength="' +
                  (f.id === 'intern' ? 4000 : 1500) +
                  '" aria-label="' +
                  esc(q.label) +
                  '"></textarea>' +
                  (window.SpeechRecognition || window.webkitSpeechRecognition
                    ? '<button type="button" class="secondary" data-mic>🎙 Dikte</button>'
                    : '') +
                  '</div>') +
              '</fieldset>',
          )
          .join('') +
        '<button>Kirim survei</button><p role="status"></p></form>';
      root.querySelector('[data-back]').onclick = menu;
      root.querySelectorAll('fieldset').forEach((el, i) => {
        const stars = el.querySelectorAll('[data-star]'),
          check = el.querySelector('input'),
          area = el.querySelector('textarea');
        function set(v) {
          answers[i] = v;
          check.checked = v === 'na';
          stars.forEach((b, j) => {
            b.classList.toggle('on', j < Number(v));
            b.setAttribute('aria-pressed', String(j + 1 === Number(v)));
          });
        }
        stars.forEach(b => (b.onclick = () => set(b.dataset.star)));
        if (check) check.onchange = () => set(check.checked ? 'na' : null);
        if (area) area.oninput = () => (answers[i] = area.value);
        const mic = el.querySelector('[data-mic]');
        if (mic)
          mic.onclick = () => {
            const rec = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
            rec.lang = 'id-ID';
            rec.onresult = e => {
              area.value = (area.value + ' ' + e.results[0][0].transcript)
                .trim()
                .slice(0, area.maxLength);
              answers[i] = area.value;
            };
            rec.onend = () => (mic.disabled = false);
            rec.onerror = () => {
              mic.disabled = false;
            };
            rec.start();
            mic.disabled = true;
          };
      });
      root.querySelector('form').onsubmit = async e => {
        e.preventDefault();
        const missing = answers.flatMap((answer, i) => (answer === null ? [i] : []));
        if (missing.length) {
          const numbers = missing.map(i => i + 1).join(', ');
          window.alert(
            'Pertanyaan nomor ' +
              numbers +
              ' belum dijawab. Pilih nilai atau centang “Tidak tahu / tidak terkait”.',
          );
          const field = e.target.querySelectorAll('fieldset')[missing[0]];
          field.scrollIntoView({block: 'center'});
          field.querySelector('[data-star]').focus({preventScroll: true});
          return;
        }
        const btn = e.submitter;
        btn.disabled = true;
        try {
          await api('surveys/submit', {
            kind: f.id,
            answers,
            ending: !!e.target.elements.ending?.checked,
          });
          await menu();
          if (!root.isConnected) return;
          const d = document.createElement('dialog');
          d.className = 'survey-poster';
          d.innerHTML =
            '<img src="/ubu-team-desember.webp" alt="Tim Ubu di villa"><h2>Terima kasih, Ubu Maker Juara! 🌟</h2><p>Masukanmu sudah tersimpan. Semoga Allah memberkahi kerjamu dan memudahkan langkah kita merawat tamu bersama.</p><button>Tutup</button>';
          root.append(d);
          d.showModal();
          d.querySelector('button').onclick = () => d.close();
        } catch (err) {
          root.querySelector('[role=status]').textContent = err.message;
          window.alert(err.message);
          btn.disabled = false;
        }
      };
    }
    async function results(kind) {
      const d = await api('surveys/results', {kind});
      if (!root.isConnected) return;
      const stats = d.questions.map((q, i) => {
        const vals = d.rows.map(r => Number(r.answers[i])).filter(n => n >= 1 && n <= 5);
        return [
          q.label,
          q.type === 'rating'
            ? vals.length
              ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)
              : '—'
            : '',
          vals.length,
        ];
      });
      root.innerHTML =
        '<button data-back>Kembali</button><h3>' +
        esc(d.title) +
        '</h3><p>' +
        d.rows.length +
        ' responden</p><button data-excel>Unduh Excel</button> <button data-poster>Unduh poster</button><ol>' +
        stats
          .map(
            ([q, m, n]) =>
              '<li>' + esc(q) + (m ? ' · ' + m + ' / 5 (' + n + ' jawaban)' : '') + '</li>',
          )
          .join('') +
        '</ol>';
      root.querySelector('[data-back]').onclick = menu;
      root.querySelector('[data-excel]').onclick = () =>
        window.exportPrivate(
          d.rows.flatMap((r, j) =>
            d.questions.map((q, i) => ({
              index: j + 1,
              date: r.created,
              group: q.group,
              question: q.label,
              answer: r.answers[i] === 'na' ? 'Tidak terkait' : (r.answers[i] ?? ''),
            })),
          ),
          'xlsx',
          {
            index: 'Responden',
            date: 'Tanggal',
            group: 'Topik',
            question: 'Pertanyaan',
            answer: 'Jawaban',
          },
          kind,
        );
      root.querySelector('[data-poster]').onclick = () => {
        const lines = stats.filter(x => x[1]);
        const c = document.createElement('canvas');
        c.width = 1500;
        c.height = 210 + lines.length * 74;
        const g = c.getContext('2d');
        g.fillStyle = '#113f3a';
        g.fillRect(0, 0, c.width, c.height);
        g.fillStyle = '#fff';
        g.font = 'bold 42px sans-serif';
        g.fillText(d.title, 55, 75);
        g.font = '28px sans-serif';
        g.fillText(d.rows.length + ' responden · Rata-rata jawaban valid', 55, 130);
        lines.forEach(([q, m], i) => {
          g.fillText(q, 55, 205 + i * 74, 1210);
          g.fillText(m + ' / 5', 1310, 205 + i * 74);
        });
        const a = document.createElement('a');
        a.download = 'Hasil-' + kind + '.png';
        a.href = c.toDataURL();
        a.click();
      };
    }
    try {
      await menu();
    } catch (e) {
      root.textContent = e.message;
    }
  };
})();
