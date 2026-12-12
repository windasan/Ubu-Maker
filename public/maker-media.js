(() => {
  const questions = [
    'Apa hal yang membuatmu bahagia hari ini?',
    'Apa yang paling menyenangkan bekerja di Ubu Villa?',
    'Apa arti keluarga untukmu?',
    'Hal kecil apa yang kamu syukuri hari ini?',
    'Kebaikan sederhana apa yang ingin kamu lakukan hari ini?',
  ];
  let cleanup = () => {};
  window.stopMakerMedia = () => cleanup();
  window.addEventListener('pagehide', () => cleanup());
  window.mountMakerMedia = (host, options = {}) => {
    cleanup();
    let photo,
      voice,
      photoRequired = true,
      duration = 0,
      stream,
      recorder,
      timer,
      urls = [],
      closed = false;
    const stopTracks = () => {
      stream?.getTracks().forEach(t => t.stop());
      stream = null;
    };
    cleanup = () => {
      closed = true;
      clearInterval(timer);
      if (recorder?.state === 'recording') recorder.stop();
      stopTracks();
      urls.forEach(URL.revokeObjectURL);
    };
    host.innerHTML = `<fieldset class="media-block"><legend data-photo-legend>Pasfoto tim · wajib</legend><p>Gunakan latar polos, cahaya dari depan, dan kamera sejajar mata. Wajah serta bahu terlihat jelas, tanpa filter.</p><div class="row"><label class="file-label">Upload foto<input data-photo type="file" accept="image/jpeg,image/png,image/webp,image/heic"></label><button type="button" class="secondary" data-camera>Buka kamera</button></div><div class="camera-frame" hidden><video autoplay playsinline muted></video><div class="portrait-guide"></div><span>Posisikan wajah di dalam garis</span></div><div class="row"><button type="button" data-capture hidden>Ambil foto</button><button type="button" class="secondary" data-close hidden>Tutup kamera</button></div><img class="portrait-preview" data-preview alt="Pratinjau pasfoto" hidden><p class="note">Periksa hasilnya; Anda dapat mengganti foto sebelum menyimpan.</p></fieldset><fieldset class="media-block"><legend>Cerita singkat dari Anda</legend><label>Pilih satu pertanyaan<select data-question>${questions.map(q => `<option>${q}</option>`).join('')}</select></label><p>Jawab dengan suara Anda. Santai saja, 20–45 detik cukup (maksimal 60 detik).</p><div class="row"><button type="button" data-record>Mulai rekam</button><button type="button" class="secondary" data-stop disabled>Selesai</button><span data-time aria-live="off">0:00</span></div><audio data-audio controls preload="none" hidden></audio><label class="file-label">Atau upload rekaman suara<input data-voice type="file" accept="audio/*"></label><p class="note">Dengarkan kembali sebelum menyimpan. Rekam ulang jika diperlukan.</p></fieldset><p data-message role="status" aria-live="polite"></p>`;
    if (options.voiceOnly) host.querySelector('fieldset').hidden = true;
    photoRequired = !options.voiceOnly;
    const $ = s => host.querySelector(s),
      say = s => ($('[data-message]').textContent = s),
      url = b => {
        const u = URL.createObjectURL(b);
        urls.push(u);
        return u;
      };
    async function photoFrom(source, w, h) {
      const canvas = document.createElement('canvas');
      canvas.width = 450;
      canvas.height = 600;
      const ratio = 3 / 4,
        sw = w / h > ratio ? h * ratio : w,
        sh = w / h > ratio ? h : w / ratio;
      canvas.getContext('2d').drawImage(source, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, 450, 600);
      photo = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.85));
      if (closed) return;
      const img = $('[data-preview]');
      img.src = url(photo);
      img.hidden = false;
      say('Pasfoto siap. Pastikan wajah tidak terpotong.');
    }
    $('[data-photo]').onchange = async e => {
      const f = e.target.files[0];
      if (!f) return;
      if (f.size > 15000000) return say('Pilih foto maksimal 15 MB.');
      try {
        const img = new Image();
        img.src = url(f);
        await img.decode();
        if (!closed) await photoFrom(img, img.naturalWidth, img.naturalHeight);
      } catch {
        say('Foto tidak dapat dibuka. Gunakan JPG, PNG atau WebP.');
      }
    };
    const closeCamera = () => {
      stopTracks();
      $('.camera-frame').hidden = true;
      $('[data-capture]').hidden = true;
      $('[data-close]').hidden = true;
    };
    $('[data-close]').onclick = closeCamera;
    $('[data-camera]').onclick = async () => {
      try {
        if (recorder?.state === 'recording')
          return say('Selesaikan rekaman suara terlebih dahulu.');
        stopTracks();
        const s = await navigator.mediaDevices.getUserMedia({
          video: {facingMode: 'user', width: {ideal: 900}, height: {ideal: 1200}},
          audio: false,
        });
        if (closed) {
          s.getTracks().forEach(t => t.stop());
          return;
        }
        stream = s;
        $('video').srcObject = s;
        $('.camera-frame').hidden = false;
        $('[data-capture]').hidden = false;
        $('[data-close]').hidden = false;
        say('Cahaya dari depan, pandangan ke kamera, bahu rileks.');
      } catch {
        say('Kamera tidak tersedia atau izin belum diberikan. Silakan gunakan Upload foto.');
      }
    };
    $('[data-capture]').onclick = async () => {
      const v = $('video');
      if (!v.videoWidth) return;
      await photoFrom(v, v.videoWidth, v.videoHeight);
      closeCamera();
    };
    function previewAudio(blob, seconds) {
      voice = blob;
      duration = seconds;
      const a = $('[data-audio]');
      a.src = url(blob);
      a.hidden = false;
      say('Rekaman siap. Dengarkan sebelum menyimpan.');
    }
    $('[data-question]').onchange = () => {
      voice = null;
      duration = 0;
      $('[data-audio]').hidden = true;
      $('[data-audio]').removeAttribute('src');
      say('Pertanyaan berubah. Silakan buat rekaman untuk pertanyaan ini.');
    };
    $('[data-record]').onclick = async () => {
      try {
        if (!window.MediaRecorder) throw Error();
        closeCamera();
        const s = await navigator.mediaDevices.getUserMedia({audio: true, video: false});
        if (closed) {
          s.getTracks().forEach(t => t.stop());
          return;
        }
        stream = s;
        const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t =>
          MediaRecorder.isTypeSupported(t),
        );
        recorder = new MediaRecorder(s, type ? {mimeType: type} : undefined);
        const chunks = [];
        let size = 0;
        const start = Date.now();
        voice = null;
        $('[data-audio]').hidden = true;
        $('[data-record]').disabled = true;
        $('[data-stop]').disabled = false;
        $('[data-question]').disabled = true;
        $('[data-voice]').disabled = true;
        recorder.ondataavailable = e => {
          if (e.data.size) {
            chunks.push(e.data);
            size += e.data.size;
            if (size > 3300000 && recorder.state === 'recording') recorder.stop();
          }
        };
        recorder.onstop = () => {
          clearInterval(timer);
          stopTracks();
          if (closed) return;
          $('[data-record]').disabled = false;
          $('[data-stop]').disabled = true;
          $('[data-question]').disabled = false;
          $('[data-voice]').disabled = false;
          const seconds = Math.min(60, (Date.now() - start) / 1000);
          if (seconds < 1) return say('Rekam setidaknya satu detik.');
          previewAudio(new Blob(chunks, {type: recorder.mimeType}), seconds);
        };
        recorder.start(250);
        timer = setInterval(() => {
          const sec = Math.floor((Date.now() - start) / 1000);
          $('[data-time]').textContent = '0:' + String(sec).padStart(2, '0');
          if (sec >= 60 && recorder.state === 'recording') recorder.stop();
        }, 250);
        say('Sedang merekam…');
      } catch {
        stopTracks();
        say('Mikrofon tidak tersedia atau izin belum diberikan. Silakan upload rekaman suara.');
      }
    };
    $('[data-stop]').onclick = () => {
      if (recorder?.state === 'recording') recorder.stop();
    };
    $('[data-voice]').onchange = async e => {
      const f = e.target.files[0];
      if (!f) return;
      if (f.size > 3500000) return say('Rekaman maksimal 3,5 MB.');
      const a = new Audio();
      a.preload = 'metadata';
      a.onloadedmetadata = () => {
        if (closed) return;
        if (!Number.isFinite(a.duration) || a.duration < 1 || a.duration > 60)
          return say('Rekaman harus berdurasi 1–60 detik.');
        previewAudio(f, a.duration);
      };
      a.onerror = () =>
        say('Format suara tidak dapat diputar. Gunakan M4A, WebM, OGG, MP3 atau WAV.');
      a.src = url(f);
    };
    return {
      setPhotoRequired(value) {
        photoRequired = !!value;
        $('[data-photo-legend]').textContent =
          'Pasfoto tim · ' + (photoRequired ? 'wajib' : 'opsional');
      },
      form(data) {
        if (recorder?.state === 'recording')
          throw Error('Selesaikan rekaman suara terlebih dahulu.');
        if (photoRequired && !photo) throw Error('Pasfoto wajib untuk laki-laki.');
        if (!voice && options.required !== false) throw Error('Lengkapi rekaman suara.');
        const f = new FormData();
        f.append(
          'data',
          JSON.stringify({
            ...data,
            voiceQuestion: $('[data-question]').value,
            voiceDuration: duration,
          }),
        );
        if (photo) f.append('photo', photo, 'portrait.jpg');
        if (voice) f.append('voice', voice, 'voice');
        return f;
      },
    };
  };
})();
