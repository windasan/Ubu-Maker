import {api} from './core.js';

export const ownerRequestPanel = function (parent, villa) {
  const panel = document.createElement('details');
  parent.append(panel);
  function add(tag, text, where = panel) {
    const e = document.createElement(tag);
    e.textContent = text;
    where.append(e);
    return e;
  }
  add('summary', 'Persetujuan Owner via WhatsApp');
  const f = add('form', '');
  for (const [key, label, type, max] of [
    ['phone', 'WhatsApp Owner (08… atau kode negara)', 'tel', 25],
    ['reference', 'Nomor tiket / RNV', 'text', 100],
    ['work', 'Temuan, dampak dan usulan pekerjaan', 'textarea', 1600],
    ['pic', 'Usulan PIC / vendor', 'text', 120],
    ['schedule', 'Usulan jadwal', 'text', 120],
    ['cost', 'Estimasi biaya (Rp)', 'number', 16],
  ]) {
    const lab = add('label', label, f),
      input = add(type === 'textarea' ? 'textarea' : 'input', '', lab);
    if (type !== 'textarea') input.type = type;
    input.name = key;
    input.required = true;
    input.maxLength = max;
    if (type === 'number') {
      input.min = '0';
      input.step = '1';
    }
  }
  const btn = add('button', 'Buat tautan konfirmasi', f),
    result = add('p', ''),
    list = add('section', '');
  async function refresh() {
    try {
      const x = await api('maintenance/owner-list?villa=' + encodeURIComponent(villa));
      list.replaceChildren();
      for (const r of x.rows) {
        const a = r.response;
        add(
          'p',
          r.details.reference +
            ' · ' +
            (a
              ? a.decision + ' · ' + a.name + (a.note ? ' · ' + a.note : '')
              : Date.now() > r.expires
                ? 'Kedaluwarsa'
                : 'Menunggu Owner'),
          list,
        );
      }
    } catch (e) {
      list.textContent = e.message;
    }
  }
  panel.ontoggle = () => {
    if (panel.open) refresh();
  };
  f.onsubmit = async e => {
    e.preventDefault();
    btn.disabled = true;
    const data = Object.fromEntries(new FormData(f));
    try {
      const x = await api('maintenance/owner-create', {...data, cost: Number(data.cost), villa});
      result.replaceChildren();
      const link = add('a', 'Buka WhatsApp untuk kirim ke Owner', result);
      link.href =
        'https://wa.me/' +
        x.phone +
        '?text=' +
        encodeURIComponent(
          'Mohon tinjau dan konfirmasi usulan pekerjaan ' +
            villa +
            ' (' +
            data.reference +
            '). Tautan pribadi berlaku 7 hari: ' +
            x.url,
        );
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      await refresh();
    } catch (err) {
      result.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  };
};
