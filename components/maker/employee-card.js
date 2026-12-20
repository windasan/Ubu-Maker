import {api} from './core.js';

// Remove edge-connected plain backgrounds; feather and decontaminate the cutout edge.
export const cleanCardPortrait = im => {
  const {width: w, height: h, data: px} = im,
    n = w * h,
    mask = new Uint8Array(n),
    original = new Uint8ClampedArray(px);
  const seeds = [0, w - 1],
    refs = seeds.map(i => Array.from(px.slice(i * 4, i * 4 + 3)));
  // Never remove a dark background based on hair touching a top corner.
  refs.forEach((ref, k) => {
    if (Math.min(...ref) < 165 || Math.max(...ref) - Math.min(...ref) > 65) return;
    const stack = [seeds[k]];
    while (stack.length) {
      const i = stack.pop();
      if (mask[i] || ref.some((v, j) => Math.abs(px[4 * i + j] - v) > 48)) continue;
      mask[i] = 1;
      if (i % w) stack.push(i - 1);
      if (i % w < w - 1) stack.push(i + 1);
      if (i >= w) stack.push(i - w);
      if (i < n - w) stack.push(i + w);
    }
  });
  // Only alter a narrow band connected to the removed background, not eyes or clothing inside.
  const edge = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (mask[i]) continue;
    let near = false;
    for (let dy = -2; dy <= 2 && !near; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const x = (i % w) + dx,
          y = Math.floor(i / w) + dy;
        if (x >= 0 && x < w && y >= 0 && y < h && mask[y * w + x]) {
          near = true;
          break;
        }
      }
    if (near) edge[i] = 1;
  }
  for (let i = 0; i < n; i++) {
    if (mask[i]) {
      px[i * 4 + 3] = 0;
      continue;
    }
    if (!edge[i]) continue;
    // Bright fringe pixels on a light backdrop are mixed with white; recover the nearest interior tone.
    let best = -1,
      distance = Infinity;
    const x = i % w,
      y = Math.floor(i / w);
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const xx = x + dx,
          yy = y + dy;
        if (xx < 0 || xx >= w || yy < 0 || yy >= h) continue;
        const j = yy * w + xx,
          d = dx * dx + dy * dy;
        if (!mask[j] && !edge[j] && d < distance) {
          best = j;
          distance = d;
        }
      }
    if (best < 0) continue;
    const light = (original[i * 4] + original[i * 4 + 1] + original[i * 4 + 2]) / 3,
      inside = (original[best * 4] + original[best * 4 + 1] + original[best * 4 + 2]) / 3;
    if (light > inside + 12) {
      const a = Math.max(0.08, Math.min(1, (255 - light) / Math.max(1, 255 - inside)));
      px[i * 4 + 3] = Math.round(original[i * 4 + 3] * a);
      for (let j = 0; j < 3; j++)
        px[i * 4 + j] = Math.max(0, Math.min(255, (original[i * 4 + j] - 255 * (1 - a)) / a));
    }
  }
  return im;
};
export const mountEmployeeCard = async host => {
  const data = await api('employee-card/view');
  if (!host.isConnected) return;
  host.className =
    'employee-card ' +
    (data.category === 'Internship'
      ? 'intern'
      : /^(Villa|Tuan rumah)/.test(data.category)
        ? 'villa'
        : 'office');
  host.innerHTML =
    '<div class="card-logos"><span class="card-villa-emblem" role="img" aria-label="Logo Ubu Villa"><img src="/assets/ubu-logo-official.jpg" alt=""></span><b>Ubu Villa Indonesia</b><img src="/assets/makers-card-transparent.png" alt="Ubu Makers"></div><div class="card-person"><div><strong></strong><p></p><small class="card-number"></small><small class="card-since"></small></div><img class="card-silhouette" alt="" width="240" height="300"><canvas class="card-photo" width="240" height="300" hidden></canvas></div><div class="card-qr"><button type="button">Tampilkan QR · 45 detik</button><div data-code></div></div><i class="card-motto">Ubu Maker, aku bisa. Kami grow-up. Kita juaraa. Hari ini.</i>';
  host.querySelector('strong').textContent = data.name;
  host.querySelector('p').textContent = data.nick;
  host.querySelector('.card-number').textContent = data.employee;
  const joined = /^(\d{4})-(\d{2})-(\d{2})/.exec(data.join || '');
  host.querySelector('.card-since').textContent = joined
    ? 'Sejak ' + joined[3] + '-' + joined[2] + '-' + joined[1].slice(-2)
    : 'Sejak —';
  if (host.classList.contains('villa'))
    host.querySelector('.card-motto').textContent =
      'Senyum kita. Senyum tamu. Senyum semua. Hari ini';
  const fallback = host.querySelector('.card-silhouette');
  fallback.src =
    '/assets/card-silhouette-' + (data.gender === 'female' ? 'female' : 'male') + '.svg';
  fallback.alt =
    data.gender === 'female'
      ? 'Siluet perempuan berjilbab tanpa detail wajah'
      : 'Siluet tanpa detail wajah';
  if (data.photo) {
    const img = new Image();
    img.onload = () => {
      try {
        const c = host.querySelector('.card-photo');
        if (!c) return;
        const g = c.getContext('2d'),
          z = Math.max(c.width / img.width, c.height / img.height);
        g.drawImage(img, (c.width - img.width * z) / 2, 0, img.width * z, img.height * z);
        const im = g.getImageData(0, 0, c.width, c.height);
        cleanCardPortrait(im);
        g.putImageData(im, 0, 0);
        c.hidden = false;
        fallback.hidden = true;
        host.classList.add('has-photo');
      } catch {
        host.classList.remove('has-photo');
      }
    };
    img.onerror = () => {
      host.classList.remove('has-photo');
    };
    img.src = '/api/employee-card/photo';
  }
  const button = host.querySelector('button'),
    area = host.querySelector('[data-code]');
  button.onclick = async () => {
    button.disabled = true;
    try {
      if (!window.MakerQR)
        await new Promise((ok, no) => {
          const s = document.createElement('script');
          s.src = '/maker-qr.js';
          s.onload = ok;
          s.onerror = no;
          document.head.append(s);
        });
      const r = await api('employee-card/token', {});
      if (!host.isConnected) return;
      const qr = new window.MakerQR(4, 1);
      qr.addData(r.token);
      qr.make();
      const n = qr.getModuleCount(),
        c = document.createElement('canvas');
      c.width = c.height = (n + 8) * 5;
      const g = c.getContext('2d');
      g.fillStyle = 'white';
      g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = 'black';
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x + 4) * 5, (y + 4) * 5, 5, 5);
      area.replaceChildren(c);
      const until = Date.now() + 45000;
      const timer = setInterval(() => {
        const left = Math.ceil((until - Date.now()) / 1000);
        if (left <= 0 || !host.isConnected) {
          clearInterval(timer);
          area.replaceChildren();
          button.textContent = 'Tampilkan QR · 45 detik';
          button.disabled = false;
        } else button.textContent = 'QR aktif · ' + left + ' detik';
      }, 250);
    } catch {
      area.textContent = 'QR belum tersedia. Silakan coba kembali.';
      button.disabled = false;
    }
  };
};
