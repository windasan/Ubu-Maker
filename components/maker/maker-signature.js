(() => {
  const accepted = {'image/jpeg': true, 'image/png': true, 'application/pdf': true};
  window.mountMakerSignature = (host, initialName = '') => {
    host.innerHTML =
      '<fieldset class="media-block"><legend>Tanda tangan</legend><p class="note">Pilih satu cara untuk mengonfirmasi data profil Anda.</p><label>Cara tanda tangan <select data-mode required><option value="">Pilih cara</option><option value="draw">Gambar dengan jari, pena atau stylus</option><option value="upload">Unggah foto atau file (PNG, JPG, PDF)</option><option value="typed">Ketik nama dengan tulisan bersambung</option></select></label><div data-draw hidden><canvas class="signature-pad" width="720" height="240" aria-label="Area gambar tanda tangan"></canvas><button data-clear type="button" class="secondary">Hapus gambar</button></div><label data-upload hidden>Foto atau file tanda tangan (maks. 2 MB)<input data-file type="file" accept="image/png,image/jpeg,application/pdf,.png,.jpg,.jpeg,.pdf"></label><label data-typed hidden>Nama lengkap<input data-name maxlength="150" autocomplete="name" class="signature-script"></label><label><span><input data-consent type="checkbox" required> Saya mengonfirmasi data ini dan menyatakan bahwa tanda tangan ini milik saya.</span></label></fieldset>';
    const find = s => host.querySelector(s),
      mode = find('[data-mode]'),
      name = find('[data-name]'),
      canvas = find('canvas'),
      file = find('[data-file]'),
      ctx = canvas.getContext('2d');
    let ink = false,
      pointer = null,
      from = null;
    const clear = () => {
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      ink = false;
    };
    find('[data-clear]').onclick = clear;
    mode.onchange = () => {
      for (const item of ['draw', 'upload', 'typed'])
        find('[data-' + item + ']').hidden = mode.value !== item;
      name.required = mode.value === 'typed';
      file.required = mode.value === 'upload';
      if (mode.value === 'typed' && !name.value)
        name.value = String(typeof initialName === 'function' ? initialName() : initialName || '');
    };
    const point = e => {
      const r = canvas.getBoundingClientRect();
      return [
        ((e.clientX - r.left) * canvas.width) / r.width,
        ((e.clientY - r.top) * canvas.height) / r.height,
      ];
    };
    canvas.onpointerdown = e => {
      if (pointer !== null || !ctx || e.button !== 0) return;
      pointer = e.pointerId;
      from = point(e);
      canvas.setPointerCapture(pointer);
    };
    canvas.onpointermove = e => {
      if (pointer !== e.pointerId || !from) return;
      const to = point(e);
      if (Math.hypot(to[0] - from[0], to[1] - from[1]) < 1) return;
      ctx.strokeStyle = '#173e36';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(...from);
      ctx.lineTo(...to);
      ctx.stroke();
      from = to;
      ink = true;
    };
    const finish = e => {
      if (pointer === e.pointerId) {
        pointer = null;
        from = null;
      }
    };
    canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = finish;
    return {
      async append(data) {
        data.signatureMode = mode.value;
        data.signatureConsent = find('[data-consent]').checked;
        if (!data.signatureConsent || !data.signatureMode)
          throw Error('Pilih cara tanda tangan dan centang pernyataan konfirmasi.');
        let upload;
        if (mode.value === 'typed') {
          data.signatureName = name.value.trim();
          if (!data.signatureName) throw Error('Ketik nama lengkap untuk tanda tangan.');
        } else if (mode.value === 'upload') {
          upload = file.files[0];
          if (
            !upload ||
            upload.size > 2000000 ||
            !(accepted[upload.type] || (!upload.type && /\.(png|jpe?g|pdf)$/i.test(upload.name)))
          )
            throw Error('Pilih file PNG, JPG atau PDF, maksimal 2 MB.');
        } else if (mode.value === 'draw') {
          if (!ink) throw Error('Gambar tanda tangan pada kotak yang tersedia.');
          upload = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
          if (!upload) throw Error('Tanda tangan belum dapat disiapkan. Pilih metode lain.');
        }
        return upload;
      },
    };
  };
})();
