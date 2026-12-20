(() => {
  if (
    [
      'ubu-team.kunto2010.chatgpt.site',
      'ubu-hospitality-meeting-concept.kunto2010.chatgpt.site',
    ].includes(location.hostname)
  ) {
    location.replace('https://ubu.team' + location.pathname + location.search + location.hash);
    return;
  }
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const embedded = /WhatsApp|Instagram|FBAN|FBAV|Line\//i.test(navigator.userAgent);
  const standalone = () =>
    window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let pending = null,
    appInstalled = false;
  if ('serviceWorker' in navigator)
    window.addEventListener('load', () =>
      navigator.serviceWorker.register('/sw.js').catch(() => {}),
    );
  function button() {
    let b = document.getElementById('install-ubu');
    if (!b) {
      b = document.createElement('button');
      b.id = 'install-ubu';
      b.type = 'button';
      b.className = 'install-button';
      (
        document.querySelector('footer .wrap') ||
        document.querySelector('main') ||
        document.body
      ).append(b);
    }
    return b;
  }
  function showHelp() {
    const b = button();
    let help = document.getElementById('install-help');
    if (!help) {
      help = document.createElement('p');
      help.id = 'install-help';
      help.setAttribute('role', 'status');
      b.after(help);
    }
    help.hidden = false;
    help.textContent = ios
      ? 'iPhone / iPad: buka link ini di Safari. Ketuk Bagikan (kotak dengan panah ke atas) → Tambahkan ke Layar Utama / Add to Home Screen. Aktifkan Buka sebagai App Web / Open as Web App jika tersedia, lalu ketuk Tambah / Add. Jika pilihan tidak terlihat, gulir menu Bagikan atau pilih Edit Tindakan / Edit Actions.'
      : 'Android: buka link ini di Chrome. Ketuk menu ⋮ → Install aplikasi / Tambahkan ke layar utama → Install. Jika belum tersedia, muat ulang halaman dan coba lagi.';
    if (embedded)
      help.textContent =
        'Link sedang dibuka di browser dalam aplikasi. Gunakan menu aplikasi untuk membuka di ' +
        (ios ? 'Safari' : 'Chrome') +
        ', atau salin link ke browser tersebut. ' +
        help.textContent;
    if (ios || embedded) {
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'install-button';
      copy.textContent = 'Salin link untuk dibuka di ' + (ios ? 'Safari' : 'Chrome');
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(location.href);
          copy.textContent = 'Link disalin ✓';
        } catch {
          const link = document.createElement('a');
          link.href = location.href;
          link.textContent = location.href;
          copy.replaceWith(link);
        }
      };
      help.append(document.createElement('br'), copy);
    }
    if (b.hasAttribute('data-compact-install')) {
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'secondary';
      close.textContent = 'Tutup petunjuk';
      close.onclick = () => {
        help.hidden = true;
      };
      help.append(document.createElement('br'), close);
    }
  }
  function bind() {
    const b = button(),
      done = standalone() || appInstalled;
    const label = done
      ? 'Ubu Makers sudah terpasang'
      : ios
        ? 'Pasang di iPhone / iPad'
        : 'Install Ubu Makers';
    if (b.hasAttribute('data-compact-install')) {
      b.setAttribute('aria-label', label);
      b.querySelector('[data-install-label]').textContent = done ? 'Terpasang ✓' : 'Install';
    } else b.textContent = label;
    b.disabled = done;
    b.onclick = async () => {
      if (pending && !ios && !embedded) {
        const prompt = pending;
        pending = null;
        try {
          await prompt.prompt();
          const result = await prompt.userChoice;
          if (result.outcome === 'accepted') appInstalled = true;
          else showHelp();
        } catch {
          showHelp();
        }
        bind();
        return;
      }
      showHelp();
    };
    if (done) {
      const help = document.getElementById('install-help');
      if (help) help.hidden = true;
    }
  }
  bind();
  window.addEventListener('beforeinstallprompt', ev => {
    ev.preventDefault();
    pending = ev;
    bind();
  });
  window.addEventListener('appinstalled', () => {
    appInstalled = true;
    pending = null;
    bind();
  });
  window.addEventListener('pageshow', bind);
  const display = window.matchMedia('(display-mode: standalone)');
  if (display.addEventListener) display.addEventListener('change', bind);
})();
