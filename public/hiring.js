(() => {
  const esc = v =>
    String(v ?? '').replace(
      /[&<>"']/g,
      c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c],
    );
  const stages = {
    screening: 'Screening CV',
    shortlisted: 'Shortlist',
    interview: 'Wawancara',
    assessment: 'Tes / assessment',
    hr_review: 'Review HR',
    management_review: 'Persetujuan Nandar',
    approved: 'Disetujui manajemen',
    rejected: 'Tidak dilanjutkan',
    archived: 'Arsip',
  };
  window.openHiring = async (me, api) => {
    const root = document.querySelector('#content');
    window.stopMakerMedia();
    let state;
    async function home(message = '') {
      try {
        state = await api('hiring/state');
        root.innerHTML = `<p class="eyebrow">Rekrutmen · Ubu Makers</p><h3>Ubu Maker to be</h3><p class="note">Kelola lowongan, CV, shortlist, wawancara dan persetujuan manajemen. Data kandidat hanya untuk HR dan manajemen.</p><p class="message" role="status">${esc(message)}</p><div class="row">${state.access.team ? '<button id="hiring-position">Tambah lowongan</button>' : ''}${state.access.canEdit ? '<button id="hiring-add">Tambah kandidat / unggah CV</button>' : ''}<button id="hiring-pending" class="secondary">Persetujuan HR (${state.pending.length})</button>${['U01002', 'U01003', 'U01009', 'U01019'].includes(me.employee) ? '<button id="hiring-archive" class="secondary">Arsip seleksi Web Administrator 2026</button>' : ''}</div><h4>Lowongan</h4><div class="hiring-position-grid">${state.positions.map(p => `<article class="hr-change"><b>${esc(p.title)}</b><p>${esc(p.department)} · ${esc({open: 'Dibuka', closed: 'Ditutup', archived: 'Arsip'}[p.status])}</p><p>${esc(p.description)}</p>${state.access.approve ? `<button class="secondary" data-position="${esc(p.id)}" data-status="${p.status === 'open' ? 'closed' : 'open'}">${p.status === 'open' ? 'Tutup lowongan' : 'Buka kembali'}</button>` : ''}</article>`).join('') || '<p>Belum ada lowongan. Tambahkan posisi yang dibutuhkan.</p>'}</div><h4>Kandidat</h4><div class="hr-desk-filters"><label>Cari kandidat<input id="hiring-find" type="search" placeholder="Nama kandidat"></label><label>Lowongan<select id="hiring-filter-position"><option value="">Semua lowongan</option>${state.positions.map(p => '<option value="' + esc(p.id) + '">' + esc(p.title) + '</option>').join('')}</select></label><label>Tahap<select id="hiring-filter-stage"><option value="">Semua tahap</option>${Object.entries(
          stages,
        )
          .map(([k, v]) => '<option value="' + k + '">' + v + '</option>')
          .join(
            '',
          )}</select></label></div><div class="tablewrap"><table><thead><tr><th>Nama</th><th>Posisi</th><th>Tahap</th><th>Tindakan</th></tr></thead><tbody id="hiring-rows"></tbody></table></div>`;
        const draw = () => {
          const term = root.querySelector('#hiring-find').value.toLowerCase(),
            pos = root.querySelector('#hiring-filter-position').value,
            stage = root.querySelector('#hiring-filter-stage').value;
          root.querySelector('#hiring-rows').innerHTML =
            state.candidates
              .filter(
                c =>
                  (!term || c.name?.toLowerCase().includes(term)) &&
                  (!pos || c.position === pos) &&
                  (!stage || c.stage === stage),
              )
              .map(
                c =>
                  `<tr><td><b>${esc(c.name)}</b></td><td>${esc(state.positions.find(p => p.id === c.position)?.title || '—')}</td><td><span class="badge">${esc(stages[c.stage])}</span></td><td><button data-candidate="${esc(c.id)}">Buka kandidat</button></td></tr>`,
              )
              .join('') || '<tr><td colspan="4">Belum ada kandidat yang sesuai.</td></tr>';
          root
            .querySelectorAll('[data-candidate]')
            .forEach(b => (b.onclick = () => candidate(b.dataset.candidate)));
        };
        draw();
        for (const id of ['hiring-find', 'hiring-filter-position', 'hiring-filter-stage'])
          root.querySelector('#' + id).oninput = draw;
        if (root.querySelector('#hiring-position'))
          root.querySelector('#hiring-position').onclick = position;
        if (root.querySelector('#hiring-add'))
          root.querySelector('#hiring-add').onclick = () => candidate();
        root.querySelector('#hiring-pending').onclick = () =>
          window
            .openHrDesk(me, api)
            .then(() => document.querySelector('[data-hr-tab="requests"]')?.click());
        if (root.querySelector('#hiring-archive'))
          root.querySelector('#hiring-archive').onclick = () =>
            window.openRecruitmentArchive(me, api);
        root.querySelectorAll('[data-position]').forEach(
          b =>
            (b.onclick = async () => {
              try {
                await api('hiring/position-status', {
                  id: b.dataset.position,
                  status: b.dataset.status,
                });
                await home('Status lowongan diperbarui.');
              } catch (e) {
                root.querySelector('[role=status]').textContent = e.message;
              }
            }),
        );
      } catch (e) {
        root.textContent = e.message;
      }
    }
    function position() {
      root.innerHTML =
        '<button class="secondary" id="hiring-back">← Kembali</button><h3>Tambah lowongan</h3><form id="hiring-position-form"><label>Nama posisi<input name="title" maxlength="150" required></label><label>Divisi<input name="department" maxlength="100"></label><label>Kebutuhan / kriteria<textarea name="description" maxlength="3000" rows="5"></textarea></label><button>Simpan lowongan</button><p role="status"></p></form>';
      root.querySelector('#hiring-back').onclick = () => home();
      const f = root.querySelector('form');
      f.onsubmit = async e => {
        e.preventDefault();
        e.submitter.disabled = true;
        try {
          await api('hiring/position', Object.fromEntries(new FormData(f)));
          await home('Lowongan dibuat. Tambahkan kandidat dan unggah CV.');
        } catch (err) {
          f.querySelector('[role=status]').textContent = err.message;
          e.submitter.disabled = false;
        }
      };
    }
    async function candidate(id = '') {
      try {
        const x = id
            ? await api('hiring/detail?id=' + encodeURIComponent(id))
            : {candidate: {data: {}, stage: 'screening', version: 0}, events: []},
          c = x.candidate,
          d = c.data;
        const fields = items =>
          items
            .map(
              ([key, label]) =>
                `<label class="wide">${label}<textarea name="${key}" rows="3" maxlength="${{experience: 4000, education: 2000, skills: 2000, english: 1500, languages: 1500, notes: 3000}[key] || 2400}">${esc(d[key])}</textarea></label>`,
            )
            .join('');
        root.innerHTML = `<button class="secondary" id="hiring-back">← Kembali ke rekrutmen</button><h3>${id ? 'Data & tahapan kandidat' : 'Tambah kandidat / unggah CV'}</h3><p class="note">Unggah PDF untuk membaca teks dan mengisi data awal. Periksa kembali hasil ekstraksi sebelum menyimpan. PDF hasil scan dapat dilengkapi manual.</p><form id="hiring-candidate-form" class="hr-form"><label>Lowongan<select name="position" required><option value="">Pilih posisi</option>${state.positions
          .filter(p => p.status === 'open' || p.id === c.position)
          .map(
            p =>
              '<option value="' +
              esc(p.id) +
              '" ' +
              (c.position === p.id ? 'selected' : '') +
              '>' +
              esc(p.title) +
              (p.status !== 'open' ? ' · ditutup' : '') +
              '</option>',
          )
          .join(
            '',
          )}</select></label><label>Nama kandidat<input name="name" value="${esc(d.name || '')}" required maxlength="150"></label><label class="wide">CV PDF · maksimal 4 MB<input id="hiring-cv" type="file" accept="application/pdf,.pdf"><small id="cv-extract-status" role="status">${esc(d.cvName || 'Pilih file PDF dari perangkat.')}</small></label>${d.cvName ? '<p class="wide"><a class="btn secondary" target="_blank" rel="noopener" href="/api/hiring/cv?id=' + encodeURIComponent(id) + '">Unduh CV tersimpan</a></p>' : ''}<label>Email<input name="email" type="email" value="${esc(d.email || '')}" maxlength="180"></label><label>Nomor HP / WhatsApp<input name="phone" type="tel" value="${esc(d.phone || '')}" maxlength="30"></label>${fields(
          [
            ['education', 'Pendidikan'],
            ['experience', 'Pengalaman kerja'],
            ['english', 'Kemampuan bahasa Inggris'],
            ['languages', 'Bahasa lainnya'],
            ['skills', 'Keahlian'],
          ],
        )}
<h4 class="wide">Evaluasi CV untuk posisi yang dipilih</h4>
${fields([
  ['strengths', 'Tiga kekuatan berdasarkan CV'],
  ['clarifications', 'Tiga hal untuk diklarifikasi saat wawancara'],
])}
<label class="wide">Hasil DISC PDF · opsional, maksimal 4 MB<input id="hiring-disc" type="file" accept="application/pdf,.pdf"><small role="status" id="disc-extract-status">${esc(d.discName || '')}</small></label>
${d.discName ? '<a class="wide" href="/api/hiring/disc?id=' + encodeURIComponent(id) + '">Unduh laporan DISC</a>' : ''}
${fields([
  ['discStrengths', 'DISC · kekuatan menurut laporan'],
  ['discDevelopment', 'DISC · area pengembangan menurut laporan'],
  ['discQuestions', 'DISC · hal yang perlu diklarifikasi'],
  ['notes', 'Catatan HR'],
])}<label>Tahap seleksi<select name="stage">${Object.entries(stages)
          .filter(([k]) => !['approved'].includes(k) || c.stage === k)
          .map(
            ([k, v]) =>
              '<option value="' +
              k +
              '" ' +
              (c.stage === k ? 'selected' : '') +
              '>' +
              v +
              '</option>',
          )
          .join(
            '',
          )}</select></label><label class="wide">Alasan perubahan / hasil tahap<textarea name="note" required maxlength="1500" rows="3"></textarea></label><label class="wide"><span style="display:flex;align-items:center;gap:.6rem"><input style="width:auto;flex:none;margin:0" type="checkbox" name="checked" required> Saya telah memeriksa data kandidat dan hasil pembacaan CV.</span></label><div class="wide"><button ${!state.access.canEdit ? 'disabled' : ''}>${state.access.approve ? 'Simpan & beri notifikasi' : 'Ajukan ke HR Supervisor'}</button></div><p class="wide" id="hiring-save-status" role="status"></p></form>${c.stage === 'management_review' && (state.access.management || state.access.owner) ? '<section class="panel"><h4>Keputusan manajemen</h4><form id="hiring-decision"><label>Catatan keputusan<textarea name="note" required maxlength="1500"></textarea></label><button value="approved">Setujui kandidat</button> <button class="secondary" value="rejected">Tidak dilanjutkan</button><p role="status"></p></form></section>' : ''}<h4>Riwayat seleksi</h4>${x.events.map(v => '<p><b>' + esc(stages[v.stage] || v.stage) + '</b> · ' + esc(v.actor_name) + '<br>' + esc(v.note) + '</p>').join('') || '<p>Belum ada riwayat.</p>'}`;
        if (id && state.access.owner && ['approved', 'management_review'].includes(c.stage)) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'secondary';
          button.textContent = 'Siapkan profil draf UbuMaker';
          root.querySelector('h3').after(button);
          button.onclick = () =>
            window.openStaffTransition(root, api, {
              path: 'draft',
              id,
              version: c.version,
              name: d.name,
              title: state.positions.find(p => p.id === c.position)?.title,
              back: () => candidate(id),
              done: (message, newId) => window.openHrDesk(me, api, newId),
            });
        }
        if (x.webAiAssessment) window.renderWebAiReview(root, x.webAiAssessment);
        root.querySelector('#hiring-back').onclick = () => home();
        const f = root.querySelector('#hiring-candidate-form'),
          file = root.querySelector('#hiring-cv'),
          save = f.querySelector('button');
        let extracting = 0;
        const disc = root.querySelector('#hiring-disc');
        const picked = () => f.elements.position.selectedOptions[0]?.textContent || '';
        const prior = {};
        let cvSource = '';
        function fill(values) {
          for (const [key, value] of Object.entries(values)) {
            const el = f.elements[key];
            if (el && (!el.value || el.value === prior[key])) {
              el.value = value;
              prior[key] = value;
            }
          }
        }
        f.elements.position.onchange = () => {
          if (cvSource) fill(reviewCv(cvSource, picked()));
        };
        for (const [input, status, isDisc] of [
          [file, 'cv-extract-status', false],
          [disc, 'disc-extract-status', true],
        ]) {
          input.onchange = async () => {
            const pdf = input.files[0];
            if (!pdf) return;
            extracting++;
            save.disabled = true;
            input.disabled = true;
            const message = root.querySelector('#' + status);
            message.textContent = 'Membaca PDF…';
            try {
              if (pdf.size > 4000000) {
                input.value = '';
                throw Error('PDF maksimal 4 MB.');
              }
              const result = await function reviewCv(source, position) {
                if (!source.trim()) return {strengths: '', clarifications: ''};
                const general = [
                  [/villa|hotel|hospitality|penginapan/i, 'operasional akomodasi'],
                  [/tamu|guest|customer service/i, 'layanan tamu'],
                  [/tim|team|supervis/i, 'koordinasi tim'],
                ];
                const focus = /web|digital/i.test(position)
                  ? [
                      [/web|wordpress|javascript/i, 'pengembangan web'],
                      [/booking|reservasi|conversion/i, 'alur reservasi'],
                      [/analytics|seo|tracking/i, 'pengukuran performa digital'],
                    ]
                  : /housekeeping/i.test(position)
                    ? [
                        [/housekeeping|kebersihan|cleaning/i, 'standar kebersihan'],
                        [/inspeksi|inspection|quality/i, 'inspeksi kesiapan vila'],
                        [/linen|laundry|inventor/i, 'pengelolaan linen dan stok'],
                      ]
                    : /general manager/i.test(position)
                      ? [
                          [/budget|anggaran|p&l|revenue/i, 'pengelolaan keuangan'],
                          [/operations|operasional|multi.property/i, 'operasional properti'],
                          [/leader|manager|memimpin/i, 'kepemimpinan tim'],
                        ]
                      : general;
                const lines = source
                  .split(/\n/)
                  .map(x => x.trim())
                  .filter(x => x.length > 5);
                const used = new Set(),
                  points = [];
                for (const [pattern, label] of [...focus, ...general]) {
                  const line = lines.find(l => pattern.test(l) && !used.has(l));
                  if (line) {
                    used.add(line);
                    points.push(label + ' · ' + line.slice(0, 220));
                  }
                  if (points.length === 3) break;
                }
                while (points.length < 3)
                  points.push(
                    'Bukti tambahan belum teridentifikasi. Lengkapi setelah memeriksa CV.',
                  );
                return {
                  strengths: points.map((v, i) => i + 1 + '. ' + v).join('\n'),
                  clarifications: focus
                    .map(
                      ([pattern, label], i) =>
                        i +
                        1 +
                        '. ' +
                        (pattern.test(source)
                          ? 'Apa peran pribadi dan hasil terukur terkait '
                          : 'Adakah contoh pengalaman terkait ') +
                        label +
                        ' untuk vila sewa harian di Jogja?',
                    )
                    .join('\n'),
                };
              };
              function reviewDisc(source) {
                const groups = {discStrengths: [], discDevelopment: [], discQuestions: []};
                let current = '';
                for (const line of source.split(/\n/)) {
                  const m = line
                    .trim()
                    .match(
                      /^(strengths?|kekuatan|kelebihan|areas? for (?:improvement|development)|development areas?|weaknesses|kelemahan|area pengembangan|tantangan|interview questions|klarifikasi|pertanyaan)\b\s*[:–-]?\s*(.*)/i,
                    );
                  if (m) {
                    current = /strength|kekuatan|kelebihan/i.test(m[1])
                      ? 'discStrengths'
                      : /interview|klarifikasi|pertanyaan/i.test(m[1])
                        ? 'discQuestions'
                        : 'discDevelopment';
                    if (m[2]) groups[current].push(m[2]);
                  } else if (
                    /^(profil|profile|summary|ringkasan|motivasi|motivators|grafik|graph)\b/i.test(
                      line,
                    )
                  )
                    current = '';
                  else if (current && line.trim() && groups[current].length < 4)
                    groups[current].push(line.trim());
                }
                if (!groups.discQuestions.length && groups.discDevelopment.length)
                  groups.discQuestions.push(
                    'Dalam situasi kerja apa area berikut muncul, dan bagaimana Anda mengatasinya? ' +
                      groups.discDevelopment[0],
                  );
                return Object.fromEntries(
                  Object.entries(groups).map(([k, v]) => [k, v.join('\n').slice(0, 2400)]),
                );
              }
              window.readCandidatePdf(pdf);
              if (isDisc) fill(reviewDisc(result.cvText));
              else {
                cvSource = result.cvText;
                fill({...result, ...reviewCv(cvSource, picked())});
              }
              message.textContent = result.cvText
                ? 'Periksa hasil pembacaan dan lengkapi kolom yang kosong.'
                : 'Teks tidak terbaca. Lengkapi kolom secara manual.';
            } catch (err) {
              message.textContent = err.message + ' Periksa dokumen dan lengkapi secara manual.';
            } finally {
              input.disabled = false;
              extracting--;
              save.disabled = !!extracting || !state.access.canEdit;
            }
          };
        }
        f.onsubmit = async e => {
          e.preventDefault();
          if (extracting) return;
          save.disabled = true;
          try {
            const {position, stage, note, checked, ...data} = Object.fromEntries(new FormData(f));
            const payload = {id: c.id, version: c.version, position, stage, note, data};
            const body = new FormData();
            body.append('data', JSON.stringify(payload));
            if (file.files[0]) body.append('cv', file.files[0]);
            if (disc.files[0]) body.append('disc', disc.files[0]);
            const r = await api('hiring/save', body);
            await home(r.message);
          } catch (err) {
            root.querySelector('#hiring-save-status').textContent = err.message;
            save.disabled = false;
          }
        };
        const decision = root.querySelector('#hiring-decision');
        if (decision)
          decision.onsubmit = async e => {
            e.preventDefault();
            e.submitter.disabled = true;
            try {
              const r = await api('hiring/decision', {
                id,
                version: c.version,
                stage: e.submitter.value,
                note: decision.elements.note.value,
              });
              await home(r.message);
            } catch (err) {
              decision.querySelector('[role=status]').textContent = err.message;
              e.submitter.disabled = false;
            }
          };
        if (!state.access.canEdit) for (const el of f.elements) el.disabled = true;
      } catch (e) {
        root.textContent = e.message;
      }
    }
    await home();
  };
  window.openRecruitment = async (me, api) => {
    try {
      await api('hiring/state');
      return window.openHiring(me, api);
    } catch (e) {
      if (['U01019'].includes(me.employee)) return window.openRecruitmentArchive(me, api);
      document.querySelector('#content').textContent = e.message;
    }
  };
  window.readCandidatePdf = async file => {
    const pdfjs = await import('/vendor/pdfjs/pdf.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.mjs';
    const loading = pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      isEvalSupported: false,
      useSystemFonts: true,
    });
    const doc = await loading.promise;
    try {
      if (doc.numPages > 30)
        throw Error('Pembacaan otomatis maksimal 30 halaman; gunakan CV ringkas.');
      let all = '';
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i),
          content = await page.getTextContent();
        for (const item of content.items)
          if ('str' in item) all += item.str + (item.hasEOL ? '\n' : ' ');
        all += '\n';
        if (all.length > 40000) break;
      }
      const lines = all
          .split(/\n/)
          .map(s => s.trim())
          .filter(Boolean),
        email = all.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || '',
        phone = all.match(/(?:\+62|\+974|08|62)[\d\s()-]{7,20}\d/)?.[0]?.trim() || '';
      const section = (start, end) => {
        const i = lines.findIndex(s => start.test(s));
        if (i < 0) return '';
        const j = lines.slice(i + 1).findIndex(s => end.test(s));
        return lines.slice(i + 1, j < 0 ? i + 12 : i + 1 + j).join('\n');
      };
      const name =
        lines.find(
          s =>
            s.length >= 3 &&
            s.length < 100 &&
            !/@|\d{5}|curriculum|resume|riwayat hidup|https?:|linkedin|portfolio|curriculum vitae/i.test(
              s,
            ),
        ) || '';
      const heading =
        /^(?:languages?|bahasa|kemampuan bahasa|language proficiency)(?:\s*:\s*|\s*$)/i;
      const langStart = lines.findIndex(l => heading.test(l));
      const endHeading =
        /^(?:experience|skills|education|pendidikan|pengalaman|keahlian|references|sertifikat|profil|kontak|contact|awards|penghargaan|hobbies|organisasi)\b/i;
      const languageRows = [];
      if (langStart >= 0) {
        languageRows.push(lines[langStart].replace(heading, ''));
        for (const line of lines.slice(langStart + 1, langStart + 14)) {
          if (endHeading.test(line)) break;
          if (
            /^(?:[ABC][12]|fluent|fasih|native|advanced|intermediate|basic|pemula|menengah|mahir)$/i.test(
              line,
            ) &&
            languageRows.at(-1)
          ) {
            languageRows[languageRows.length - 1] += ' · ' + line;
          } else languageRows.push(line);
        }
      }
      const named =
        /^(?:bahasa\s+)?(?:english|inggris|indonesian?|mandarin|arabic|arab|japanese|jepang|french|prancis|javanese|jawa|korean?|german|jerman|malay|melayu|spanish|spanyol)\b/i;
      for (const line of lines) {
        if (
          named.test(line) &&
          line.length < 160 &&
          !languageRows.some(row => row.startsWith(line))
        )
          languageRows.push(line);
      }
      const mentions = [
        ...new Set(
          languageRows
            .flatMap(x => x.split(/[,;|]/))
            .map(x => x.trim())
            .filter(Boolean),
        ),
      ];
      const en = /\b(english|inggris)\b/i;
      return {
        name,
        email,
        phone,
        english: mentions
          .filter(x => en.test(x))
          .join('\n')
          .slice(0, 1500),
        languages: mentions
          .filter(x => !en.test(x))
          .join('\n')
          .slice(0, 1500),
        education: section(
          /^(education|pendidikan|pendidikan formal)\b/i,
          /^(experience|pengalaman|skills|keahlian|organisasi|sertifikasi|certification)\b/i,
        ).slice(0, 2000),
        experience: section(
          /^(work experience|experience|pengalaman kerja|pengalaman)\b/i,
          /^(education|pendidikan|skills|keahlian|sertifikasi|certification)\b/i,
        ).slice(0, 4000),
        skills: section(
          /^(skills|keahlian|keterampilan)\b/i,
          /^(experience|pengalaman|education|pendidikan|references|referensi)\b/i,
        ).slice(0, 2000),
        cvText: all.trim().slice(0, 14000),
      };
    } finally {
      await loading.destroy();
    }
  };
})();
