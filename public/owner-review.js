(async () => {
  const form = document.querySelector('form'),
    msg = document.querySelector('[role=status]'),
    dl = document.querySelector('dl'),
    token = location.hash.slice(1);
  async function call(action, fields = {}) {
    const r = await fetch('/api/owner-review/' + action, {
      method: 'POST',
      credentials: 'omit',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({token, ...fields}),
      cache: 'no-store',
    });
    const x = await r.json();
    if (!r.ok) throw Error(x.error);
    return x;
  }
  try {
    const x = await call('read'),
      d = x.details;
    for (const [k, v] of Object.entries({
      Villa: x.villa,
      Referensi: d.reference,
      Pekerjaan: d.work,
      PIC: d.pic,
      Jadwal: d.schedule,
      'Estimasi biaya': new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
      }).format(d.cost),
    })) {
      const t = document.createElement('dt'),
        a = document.createElement('dd');
      t.textContent = k;
      a.textContent = v;
      dl.append(t, a);
    }
    form.hidden = !!x.decision;
    msg.textContent = x.decision
      ? 'Keputusan tersimpan · ' + x.decision
      : 'Tinjau usulan di atas sebelum mengirim konfirmasi.';
    form.elements.decision.onchange = () =>
      (form.elements.note.required = form.elements.decision.value !== 'Setuju');
    form.onsubmit = async e => {
      e.preventDefault();
      const btn = form.querySelector('button');
      btn.disabled = true;
      try {
        await call('submit', Object.fromEntries(new FormData(form)));
        form.hidden = true;
        msg.textContent = 'Terima kasih. Konfirmasi Anda sudah tersimpan.';
      } catch (err) {
        msg.textContent = err.message;
      } finally {
        btn.disabled = false;
      }
    };
  } catch (err) {
    msg.textContent = err.message;
  }
})();
