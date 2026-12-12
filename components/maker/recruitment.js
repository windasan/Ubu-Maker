(() => {
  const esc = s =>
    String(s ?? '').replace(
      /[&<>"']/g,
      c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c],
    );
  const date = s =>
    s
      ? new Date(s).toLocaleString('id-ID', {
          timeZone: 'Asia/Jakarta',
          dateStyle: 'medium',
          timeStyle: 'short',
        }) + ' WIB'
      : 'Belum submit';
  const num = n => (n == null ? '—' : Number(n).toFixed(1));
  const max = [25, 20, 20, 15, 20];
  const names = [
    'Booking & payment',
    'Konten & tautan',
    'Website lambat',
    'Akses & keamanan',
    'Kerja bersama vendor',
  ];
  const labels = {
    c0_triage: 'Booking: langkah awal',
    c0_diagnosis: 'Booking: diagnosis',
    c0_safety: 'Booking: batas kewenangan',
    c1_qa: 'Konten: checklist QA',
    c2_plan: 'Performance: prioritas',
    c2_measure: 'Performance: pengukuran',
    c3_response: 'Keamanan: respons',
    c4_ticket: 'Vendor: tiket',
    c4_uat: 'Vendor: UAT',
    c4_handover: 'Vendor: handover',
    references: 'Referensi / AI / kendala',
    survey_salary: 'Gaji bruto / negosiasi / benefit',
    survey_employment: 'Pola kerja / full-time kantor',
    survey_days: 'Hari kerja kantor',
    survey_hours: 'Jam kerja WIB',
    survey_location: 'Lokasi / perjalanan / relokasi',
    survey_startdate: 'Mulai / notice period',
    survey_commitment: 'Komitmen pekerjaan lain',
    survey_support: 'Insiden di luar jam kerja',
    survey_verify: 'Pertanyaan ke HR',
  };
  const rubrics = [
    'Prioritas & koordinasi 5; diagnosis berbasis log 6; mitigasi/tamu 5; duplikasi & rekonsiliasi 5; eskalasi 4. Jangan anggap korelasi WAF sebagai bukti pasti atau menandai paid tanpa verifikasi.',
    'Preview: kamar 2, tamu 2, harga 2, periode 2, tautan 2. Persetujuan/backup 4, mobile/tautan/konten 4, verifikasi & rollback 2. Sumber benar: 2 kamar, 4 tamu, mulai Rp1.250.000, 1–30 Nov 2026, /booking?villa=sim-selatan.',
    'Ukuran/format/dimensi gambar 5; prioritas pemuatan hero 4; pengukuran mobile berulang & sebanding 5; acceptance terukur/visual 4; keputusan server berbasis bukti 2.',
    'Verifikasi kanal resmi 4; tidak berbagi password/akun 3; peran minimum & MFA 4; approval, durasi, audit, revoke 4.',
    'Tiket reproduktif 5; owner/prioritas/update 3; >=5 UAT dengan expected result termasuk duplikat/gagal 7; gate rilis, rollback, monitor, handover 5.',
  ];
  window.openRecruitmentArchive = async (me, api) => {
    const root = document.querySelector('#content');
    root.innerHTML = '<p>Memuat perbandingan kandidat…</p>';
    try {
      const x = await api('recruitment/summary');
      root.innerHTML = `<h3>Arsip · Seleksi Web Administrator 2026</h3><p class="message">Seleksi ditutup dan diarsipkan. Jawaban dan nilai lama disimpan sebagai riwayat.</p><p class="note">Deadline ${date(x.dueAt)}. Terlambat: 5 poin per 24 jam yang sudah dimulai, maksimal 20. Skor akhir = rata-rata total reviewer dikurangi potongan (minimum 0). Survei kerja tidak dinilai sebagai kompetensi.</p><div class="team-chips"><span>Submit ${x.submitted}/5</span><span>Dinilai ${x.reviewed}/5</span><span>Rata-rata akhir ${num(x.meanFinal)}</span></div><p class="note">${x.recipients ? 'Penerima notifikasi: ' + x.recipients.map(r => esc(r.nickname) + ' (' + esc(r.email) + ')').join(', ') : 'Penerima belum lengkap: empat akun aktif dengan email unik diperlukan.'} ${x.appsScriptConfigured ? 'Endpoint email dikonfigurasi; status per kandidat menunjukkan konfirmasi layanan.' : 'Email belum aktif; hasil tetap tersimpan di dashboard.'}</p><div class="tablewrap"><table><thead><tr><th>Kandidat</th><th>Submit WIB / email</th>${max.map((m, i) => '<th>K' + (i + 1) + ' /' + m + '</th>').join('')}<th>Reviewer</th><th>Asli /100</th><th>Potongan</th><th>Akhir</th><th></th></tr></thead><tbody>${x.rows.map(r => `<tr><td><b>${esc(r.name)}</b><br>${esc(r.code)}</td><td>${date(r.submittedAt)}<br>${r.emailStatus === 'sent' ? 'Email diterima layanan kirim' : r.submittedAt ? 'Email antre/pending' : '—'}</td>${max.map((m, i) => '<td>' + num(r.scores?.[i]) + '</td>').join('')}<td>${r.reviewerCount}</td><td>${num(r.rawScore)}</td><td>${r.penalty ?? '—'}</td><td><b>${num(r.finalScore)}</b></td><td>${r.submittedAt ? '<button data-detail="' + esc(r.code) + '">Jawaban & nilai</button>' : ''}</td></tr>`).join('')}</tbody></table></div><h4>Perbandingan gaji & jadwal kantor</h4><p class="note">Ditampilkan sesuai jawaban kandidat, belum diverifikasi. Buka detail untuk jawaban lengkap dan komitmen pekerjaan lain.</p><div class="tablewrap"><table><thead><tr><th>Kandidat</th><th>Gaji / benefit</th><th>Pola kerja</th><th>Hari kantor</th><th>Jam WIB</th><th>Mulai</th></tr></thead><tbody>${x.rows.map(r => '<tr><td>' + esc(r.name) + '</td>' + ['salary', 'employment', 'days', 'hours', 'startdate'].map(k => '<td class="preline">' + esc(r.survey?.[k] || '—') + '</td>').join('') + '</tr>').join('')}</tbody></table></div><p class="note">Belum ada skor berarti belum dinilai, bukan nilai nol. Semua lima kandidat ditampilkan tanpa ranking dari skor seleksi lama. Rekomendasi hire tetap memerlukan verifikasi dan kecocokan kerja.</p><button id="refresh-recruitment" class="secondary">Perbarui ringkasan</button><div id="candidate-detail"></div>`;
      root.querySelector('#refresh-recruitment').onclick = () =>
        window.openRecruitmentArchive(me, api);
      root
        .querySelectorAll('[data-detail]')
        .forEach(b => (b.onclick = () => detail(b.dataset.detail)));
      async function detail(code) {
        const el = root.querySelector('#candidate-detail');
        el.innerHTML = '<p>Memuat jawaban…</p>';
        try {
          const d = await api('recruitment/detail?code=' + encodeURIComponent(code));
          const mine = d.myReview ? JSON.parse(d.myReview.scores) : [];
          el.innerHTML = `<section class="panel"><h3>${esc(d.result.name)} · ${esc(code)}</h3><p class="note">Receipt ${esc(d.receipt)} · ${date(d.submittedAt)} · potongan ${d.penalty}</p><h4>Survei gaji & ketersediaan</h4>${Object.entries(
            labels,
          )
            .filter(([k]) => k.startsWith('survey_'))
            .map(
              ([k, l]) =>
                '<details><summary>' +
                esc(l) +
                '</summary><p class="preline">' +
                esc(d.result[k] || 'Belum diisi') +
                '</p></details>',
            )
            .join('')}<h4>Jawaban troubleshooting</h4>${Object.entries(labels)
            .filter(([k]) => !k.startsWith('survey_'))
            .map(
              ([k, l]) =>
                '<details><summary>' +
                esc(l) +
                '</summary><p class="preline">' +
                esc(d.result[k] || '—') +
                '</p></details>',
            )
            .join(
              '',
            )}<details><summary>Preview CMS tersimpan</summary><pre>${esc(JSON.stringify(d.result.previewSnapshot, null, 2))}</pre></details><h4>Penilaian Anda</h4><p class="note">0: kosong/berbahaya; 25%: umum; 50%: sebagian; 75%: tepat dengan gap; 100%: lengkap, aman, dapat dikerjakan. Catat bukti dan verifikasi lisan 15 menit. Pilihan berbahaya yang dipertahankan harus dibahas sebelum akses produksi mandiri.</p><form id="recruitment-score">${max.map((m, i) => '<label>' + esc(names[i]) + ' / ' + m + '<input name="s' + i + '" type="number" step="0.5" min="0" max="' + m + '" required value="' + (mine[i] ?? '') + '"></label><small>' + esc(rubrics[i]) + '</small>').join('')}<label>Bukti, gap, hasil verifikasi, catatan safety, dan rekomendasi bersyarat<textarea name="note" maxlength="6000" required>${esc(d.myReview?.note || '')}</textarea></label><p><button>Simpan penilaian saya</button> <button type="button" id="retry-recruitment" class="secondary">Coba kirim ulang notifikasi pending</button></p><p id="recruitment-message" role="status"></p></form><h4>Catatan reviewer</h4>${d.reviews.length ? d.reviews.map(r => '<details><summary>' + esc(r.reviewerName) + ' · ' + r.scores.reduce((a, b) => a + b, 0) + '/100</summary><p class="preline">' + esc(r.note) + '</p></details>').join('') : '<p>Belum ada penilaian.</p>'}<button id="download-recruitment" class="secondary">Unduh hasil kandidat JSON</button></section>`;
          el.querySelector('#recruitment-score')
            .querySelectorAll('input,textarea,button')
            .forEach(b => (b.disabled = true));
          el.querySelector('#recruitment-score').onsubmit = async e => {
            e.preventDefault();
            const f = e.target,
              b = e.submitter;
            b.disabled = true;
            try {
              await api('recruitment/score', {
                code,
                scores: max.map((_, i) => Number(f.elements['s' + i].value)),
                note: f.elements.note.value,
              });
              await window.openRecruitmentArchive(me, api);
            } catch (err) {
              el.querySelector('#recruitment-message').textContent = err.message;
              b.disabled = false;
            }
          };
          el.querySelector('#retry-recruitment').onclick = async () => {
            try {
              const r = await api('recruitment/retry-email', {code});
              el.querySelector('#recruitment-message').textContent =
                r.emailStatus === 'sent'
                  ? 'Layanan email mengonfirmasi pengiriman.'
                  : 'Masih pending. Periksa konfigurasi Apps Script; hasil tidak hilang.';
            } catch (e) {
              el.querySelector('#recruitment-message').textContent = e.message;
            }
          };
          el.querySelector('#download-recruitment').onclick = () => {
            const url = URL.createObjectURL(
              new Blob([JSON.stringify(d, null, 2)], {type: 'application/json'}),
            );
            const a = document.createElement('a');
            a.href = url;
            a.download = 'UbuMaker-' + code + '.json';
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          };
        } catch (e) {
          el.textContent = e.message;
        }
      }
    } catch (e) {
      root.textContent = e.message;
    }
  };
})();
