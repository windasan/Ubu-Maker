import {api, esc, navigate} from './core.js';
import {registerMakerMediaCleanup, stopMakerMedia} from './maker-media.js';

const statuses = {hadir: 'Hadir', terlambat: 'Terlambat', pulang_awal: 'Pulang lebih awal'};
const kinds = {sakit: 'Sakit', keperluan_keluarga: 'Keperluan keluarga', lainnya: 'Lainnya'};
const dateText = date =>
  new Date(date + 'T12:00:00+07:00').toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  });
const clockIcon =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';

/** @param {import('../../types/frontend').Member} me */
export async function openAttendance(me, tab = 'today') {
  stopMakerMedia();
  const root = document.createElement('section');
  root.className = 'attendance-view';
  document.querySelector('#content').replaceChildren(root);
  let disposed = false,
    stream = null;
  const stopCamera = () => {
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
  };
  registerMakerMediaCleanup(() => {
    disposed = true;
    stopCamera();
  });
  const alive = () => !disposed && root.isConnected;
  const $ = selector => root.querySelector(selector);
  const notice = (text, bad = false) => {
    if (!alive()) return;
    $('#attendance-message').textContent = text;
    $('#attendance-message').className = text ? 'message' + (bad ? ' error' : '') : '';
  };
  root.innerHTML = '<p role="status">Memuat presensi…</p>';
  try {
    const state = await api('attendance/state');
    if (!alive()) return;
    root.innerHTML = `<div class="attendance-heading"><span class="report-eyebrow">Tuan Rumah</span><h3>Presensi</h3><p class="note">Catat kehadiran dan lihat riwayat Anda di sini.</p></div><nav class="attendance-tabs" aria-label="Presensi">${[
      ['today', 'Hari ini'],
      ['history', 'Riwayat'],
      ['leave', 'Ajukan izin'],
    ]
      .map(
        ([id, label]) =>
          `<button type="button" data-attendance-tab="${id}"${tab === id || (id === 'today' && ['masuk', 'pulang'].includes(tab)) ? ' aria-current="page"' : ''}${!state.configured ? ' disabled' : ''}>${label}</button>`,
      )
      .join(
        '',
      )}</nav><div id="attendance-message" role="status" aria-live="polite"></div><div id="attendance-body"></div>`;
    root.querySelectorAll('[data-attendance-tab]').forEach(button => {
      button.onclick = () => navigate('attendance', button.dataset.attendanceTab);
    });
    if (!state.configured) {
      $('#attendance-body').innerHTML =
        '<section class="attendance-empty"><h4>Presensi belum diaktifkan</h4><p>Hubungi pengelola untuk menghubungkan akun dan layanan presensi Anda.</p><button type="button" class="secondary" data-reload>Cek kembali</button></section>';
      $('[data-reload]').onclick = () => navigate('attendance');
      return;
    }
    if (tab === 'history') return history();
    if (tab === 'leave') return leave();
    if (
      ['masuk', 'pulang'].includes(tab) &&
      state.ready &&
      !state.schedule.timeOff &&
      (tab === 'masuk' ? !state.today?.timeIn : state.today?.timeIn && !state.today?.timeOut)
    )
      return capture(tab);
    today();

    function today() {
      const row = state.today;
      const done = Boolean(row?.timeOut);
      const disabled = !state.ready || state.schedule.timeOff || done;
      $('#attendance-body').innerHTML =
        `<div class="attendance-day"><p>${esc(dateText(state.date))}</p><h4>${esc(state.villa)}</h4><span>${esc(state.schedule.timeOff ? 'Time Off' : 'Jadwal ' + state.schedule.start + ' – ' + state.schedule.end)}</span></div><div class="attendance-times"><article><span>Masuk</span><strong>${esc(row?.timeIn || '--:--')}</strong></article><article><span>Pulang</span><strong>${esc(row?.timeOut || '--:--')}</strong></article></div>${row ? `<p class="attendance-status">${esc(statuses[row.status] || 'Tercatat')}${row.late && row.status === 'pulang_awal' ? ' · Masuk terlambat' : ''}</p>` : ''}<button type="button" class="attendance-main-action" data-record ${disabled ? 'disabled' : ''}>${clockIcon}${done ? 'Presensi hari ini selesai' : state.schedule.timeOff ? 'Hari ini Time Off' : row?.timeIn ? 'Absen pulang' : 'Absen masuk'}</button><p class="note">Foto dan lokasi diambil saat Anda melakukan presensi. Waktu pencatatan mengikuti server, zona WIB.</p><button type="button" class="text-button" data-reload>Muat ulang status</button>`;
      $('[data-record]').onclick = () => navigate('attendance', row?.timeIn ? 'pulang' : 'masuk');
      $('[data-reload]').onclick = () => navigate('attendance');
      if (!state.ready)
        notice(
          state.areaReady
            ? 'Layanan presensi belum siap. Hubungi pengelola.'
            : 'Area presensi villa belum ditetapkan. Hubungi pengelola.',
          true,
        );
    }
    async function history() {
      $('#attendance-body').innerHTML =
        `<label>Bulan<input id="attendance-month" type="month" value="${esc(state.date.slice(0, 7))}"></label><div id="attendance-history" aria-live="polite"></div>`;
      let request = 0;
      const load = async () => {
        const token = ++request;
        const host = $('#attendance-history');
        host.textContent = 'Memuat riwayat…';
        try {
          const result = await api(
            'attendance/history?month=' + encodeURIComponent($('#attendance-month').value),
          );
          if (!alive() || token !== request) return;
          host.innerHTML = `<h4>Riwayat kehadiran</h4>${
            result.records.length
              ? result.records
                  .map(
                    row =>
                      `<article class="attendance-history-card"><div><b>${esc(dateText(row.date))}</b><span class="badge">${esc(statuses[row.status] || 'Tercatat')}</span></div><p>Masuk <b>${esc(row.timeIn || '--:--')}</b> <span aria-hidden="true">·</span> Pulang <b>${esc(row.timeOut || '--:--')}</b></p><div class="row">${[
                        ['photoIn', 'Foto masuk'],
                        ['photoOut', 'Foto pulang'],
                      ]
                        .filter(([key]) => row[key])
                        .map(
                          ([key, label]) =>
                            `<a href="/api/attendance/photo?id=${encodeURIComponent(row[key])}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`,
                        )
                        .join('')}</div></article>`,
                  )
                  .join('')
              : '<p class="note">Belum ada presensi pada bulan ini.</p>'
          }<h4>Pengajuan izin</h4>${result.leaves.length ? result.leaves.map(row => `<article class="attendance-history-card"><b>${esc(row.start)} – ${esc(row.end)}</b><p>${esc(kinds[row.kind] || row.kind)} · ${esc(row.status)}</p><p>${esc(row.note)}</p></article>`).join('') : '<p class="note">Belum ada pengajuan izin pada bulan ini.</p>'}`;
        } catch (error) {
          if (alive()) host.textContent = error.message;
        }
      };
      $('#attendance-month').onchange = load;
      await load();
    }
    function leave() {
      const operationId = crypto.randomUUID();
      $('#attendance-body').innerHTML =
        `<h4>Ajukan izin</h4><p class="note">Pengajuan menunggu keputusan pengelola. Mengirim pengajuan belum berarti izin disetujui.</p><form id="attendance-leave" class="attendance-leave"><label>Dari tanggal<input type="date" name="start" value="${esc(state.date)}" required></label><label>Sampai tanggal<input type="date" name="end" value="${esc(state.date)}" required></label><label>Jenis izin<select name="kind">${Object.entries(
          kinds,
        )
          .map(([id, label]) => `<option value="${id}">${label}</option>`)
          .join(
            '',
          )}</select></label><label>Keterangan<textarea name="note" maxlength="500" rows="4" required placeholder="Tuliskan alasan pengajuan izin"></textarea></label><button>Kirim pengajuan</button></form>`;
      $('#attendance-leave').onsubmit = async event => {
        event.preventDefault();
        const button = event.submitter || event.target.querySelector('button');
        button.disabled = true;
        try {
          const input = {...Object.fromEntries(new FormData(event.target)), operationId};
          if (input.end < input.start)
            throw Error('Tanggal selesai tidak boleh sebelum tanggal mulai.');
          await api('attendance/leave', input);
          if (!alive()) return;
          event.target.replaceWith(
            Object.assign(document.createElement('p'), {
              className: 'message',
              textContent: 'Pengajuan izin terkirim dan menunggu keputusan pengelola.',
            }),
          );
        } catch (error) {
          notice(error.message, true);
          if (alive()) button.disabled = false;
        }
      };
    }
    function capture(kind) {
      let photo = '',
        evidence = null,
        working = false;
      const body = $('#attendance-body');
      body.innerHTML = `<button type="button" class="text-button" data-back>← Status hari ini</button><h4>Absen ${kind === 'masuk' ? 'masuk' : 'pulang'}</h4><p class="note">1. Ambil foto dari kamera. 2. Ambil lokasi Anda. 3. Kirim presensi.</p><div class="attendance-camera"><p data-camera-hint>Foto diambil langsung dari kamera perangkat.</p><video autoplay muted playsinline hidden></video><img alt="Foto presensi yang akan dikirim" hidden></div><div class="attendance-capture-actions"><button type="button" class="secondary" data-camera>Buka kamera</button><button type="button" data-snap hidden>Ambil foto</button></div><button type="button" class="secondary attendance-location" data-location disabled>Ambil lokasi saya</button><p class="note" data-gps role="status">Lokasi belum diambil.</p><button type="button" class="attendance-main-action" data-submit disabled>Kirim presensi ${kind === 'masuk' ? 'masuk' : 'pulang'}</button><button type="button" class="text-button" data-reload>Muat ulang status</button>`;
      $('[data-back]').onclick = $('[data-reload]').onclick = () => navigate('attendance');
      const ready = () => {
        if (alive()) $('[data-submit]').disabled = !photo || !evidence || working;
      };
      $('[data-camera]').onclick = async () => {
        if (!navigator.mediaDevices?.getUserMedia)
          return notice(
            'Kamera belum tersedia. Gunakan browser dengan HTTPS dan izinkan akses kamera.',
            true,
          );
        stopCamera();
        photo = '';
        evidence = null;
        ready();
        $('[data-location]').disabled = true;
        try {
          const media = await navigator.mediaDevices.getUserMedia({
            video: {facingMode: 'user'},
            audio: false,
          });
          if (!alive()) {
            media.getTracks().forEach(track => track.stop());
            return;
          }
          stream = media;
          const video = $('video');
          video.srcObject = media;
          video.hidden = false;
          $('img').hidden = true;
          $('[data-camera-hint]').hidden = true;
          await video.play();
          if (!alive()) {
            stopCamera();
            return;
          }
          $('[data-snap]').hidden = false;
          notice('Kamera siap. Pastikan wajah terlihat jelas.');
        } catch {
          stopCamera();
          notice('Kamera belum dapat dibuka. Periksa izin kamera browser Anda.', true);
        }
      };
      $('[data-snap]').onclick = () => {
        const video = $('video');
        if (!video.videoWidth || !video.videoHeight)
          return notice('Kamera sedang disiapkan. Coba lagi sebentar.', true);
        const canvas = document.createElement('canvas');
        const scale = Math.min(480 / video.videoWidth, 640 / video.videoHeight, 1);
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        const context = canvas.getContext('2d');
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        // This caption is a preview aid; the authoritative time/location and photo hash are signed on the server.
        context.fillStyle = '#000a';
        context.fillRect(0, canvas.height - 52, canvas.width, 52);
        context.fillStyle = 'white';
        context.font = '12px sans-serif';
        context.fillText(String(me.nickname).slice(0, 45), 10, canvas.height - 31);
        context.fillText(
          String(state.villa).slice(0, 45) + ' · ' + state.date,
          10,
          canvas.height - 12,
        );
        let quality = 0.8;
        do {
          photo = canvas.toDataURL('image/jpeg', quality);
          quality -= 0.1;
        } while (photo.length > 45000 && quality >= 0.2);
        if (photo.length > 45000) {
          photo = '';
          return notice('Foto terlalu besar. Coba ambil foto dengan latar lebih sederhana.', true);
        }
        stopCamera();
        video.hidden = true;
        $('[data-snap]').hidden = true;
        $('img').src = photo;
        $('img').hidden = false;
        $('[data-camera]').textContent = 'Ambil ulang foto';
        $('[data-location]').disabled = false;
        evidence = null;
        ready();
        notice('Foto siap. Berikutnya ambil lokasi Anda.');
      };
      $('[data-location]').onclick = async () => {
        if (!navigator.geolocation)
          return notice('Browser belum mendukung lokasi. Gunakan browser lain.', true);
        evidence = null;
        working = true;
        ready();
        $('[data-location]').disabled = true;
        try {
          const challenge = await api('attendance/challenge', {kind});
          const samples = [];
          const started = Date.now();
          while (samples.length < 3 || samples.at(-1).timestamp - samples[0].timestamp < 1500) {
            if (!alive()) return;
            if (Date.now() - started > 45000)
              throw Error('Lokasi belum cukup akurat. Coba lagi di area terbuka.');
            const position = await new Promise((resolve, reject) =>
              navigator.geolocation.getCurrentPosition(resolve, reject, {
                enableHighAccuracy: true,
                maximumAge: 0,
                timeout: 10000,
              }),
            );
            if (!alive()) return;
            const {latitude: lat, longitude: lng, accuracy} = position.coords;
            if (
              accuracy > 0 &&
              accuracy <= 100 &&
              !samples.some(sample => sample.timestamp === position.timestamp)
            )
              samples.push({lat, lng, accuracy, timestamp: position.timestamp});
            $('[data-gps]').textContent = 'Mengambil lokasi ' + Math.min(samples.length, 3) + '/3…';
            if (samples.length < 3 || samples.at(-1).timestamp - samples[0].timestamp < 1500)
              await new Promise(resolve => setTimeout(resolve, 1000));
          }
          evidence = {challenge: challenge.challenge, expiresAt: challenge.expiresAt, samples};
          $('[data-gps]').textContent =
            'Lokasi siap · akurasi ±' +
            Math.round(samples.at(-1).accuracy) +
            ' meter. Kirim presensi sekarang.';
          notice('Foto dan lokasi siap. Periksa lalu kirim presensi.');
        } catch (error) {
          notice(
            error.code === 1
              ? 'Izin lokasi ditolak. Aktifkan izin lokasi pada browser Anda.'
              : error.message || 'Lokasi belum dapat diambil. Coba lagi di area terbuka.',
            true,
          );
        } finally {
          working = false;
          if (alive()) {
            $('[data-location]').disabled = false;
            ready();
          }
        }
      };
      $('[data-submit]').onclick = async () => {
        if (!photo || !evidence || working) return;
        if (
          Date.now() > evidence.expiresAt ||
          Date.now() - evidence.samples.at(-1).timestamp > 15000
        ) {
          evidence = null;
          ready();
          return notice('Lokasi sudah kedaluwarsa. Ambil lokasi kembali.', true);
        }
        working = true;
        ready();
        $('[data-location]').disabled = true;
        $('[data-camera]').disabled = true;
        try {
          const result = await api('attendance/record', {
            kind,
            photo,
            challenge: evidence.challenge,
            samples: evidence.samples,
            clientNow: Date.now(),
            operationId: crypto.randomUUID(),
          });
          if (!alive()) return;
          stopCamera();
          photo = '';
          evidence = null;
          body.innerHTML = `<section class="attendance-success"><h4>Presensi ${kind === 'masuk' ? 'masuk' : 'pulang'} tercatat</h4><strong>${esc(result.time)} WIB</strong><p>${esc(dateText(result.date))}</p><p>Nomor bukti <b>${esc(result.receipt)}</b></p><button type="button" data-done>Lihat status hari ini</button></section>`;
          $('[data-done]').onclick = () => navigate('attendance');
          notice('');
        } catch (error) {
          notice(error.message, true);
          // Do not blindly resend an attendance write after an ambiguous network response.
          if (alive()) {
            $('[data-reload]').className = 'secondary';
            $('[data-submit]').textContent = 'Periksa status sebelum mencoba kembali';
          }
        }
      };
    }
  } catch (error) {
    if (!alive()) return;
    root.replaceChildren();
    const title = document.createElement('h3');
    title.textContent = 'Presensi';
    const message = document.createElement('p');
    message.className = 'message error';
    message.textContent = error.message;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Coba lagi';
    retry.onclick = () => navigate('attendance');
    root.append(title, message, retry);
  }
}
