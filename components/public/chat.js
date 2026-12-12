(() => {
  let dialog,
    history = [],
    busy = false;
  const e = s =>
    String(s).replace(
      /[&<>"']/g,
      c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c],
    );
  function append(text, who, sources = []) {
    const d = document.createElement('div');
    d.className = 'chat-message ' + who;
    d.textContent = text;
    document.querySelector('#chat-messages').append(d);
    for (const source of sources) {
      try {
        const u = new URL(source.url);
        if (u.protocol !== 'https:') continue;
        const a = document.createElement('a');
        a.href = u.href;
        a.textContent = source.title || u.hostname;
        a.target = '_blank';
        a.rel = 'noopener';
        a.className = 'chat-source';
        d.append(document.createElement('br'), a);
      } catch {}
    }
    d.scrollIntoView({block: 'nearest'});
  }
  async function ask(message) {
    if (busy || !message.trim()) return;
    busy = true;
    const send = document.querySelector('#chat-send');
    send.disabled = true;
    append(message, 'user');
    document.querySelector('#chat-status').textContent = 'Ubu sedang menyiapkan jawaban…';
    try {
      const r = await fetch('/api/chat', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({message, history}),
        signal: AbortSignal.timeout(50000),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      if (!d.answer) throw Error('Belum ada jawaban. Silakan coba lagi atau hubungi WhatsApp.');
      append(d.answer, 'assistant', d.sources);
      history.push({role: 'user', content: message}, {role: 'assistant', content: d.answer});
      history = history.slice(-4);
    } catch (err) {
      append(err.message || 'Koneksi terputus. Coba lagi atau hubungi WhatsApp.', 'assistant');
    } finally {
      busy = false;
      send.disabled = false;
      document.querySelector('#chat-status').textContent = '';
    }
  }
  window.openUbuChat = () => {
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'ubu-chat';
      dialog.innerHTML =
        '<div class="chat-head"><div><b>Ask Ubu 🌿</b><small>AI concierge · Ubu Hospitality</small></div><button id="chat-close" aria-label="Tutup chat">×</button></div><div id="chat-messages" role="log" aria-live="polite"></div><div class="chat-quick"><button>Pilih villa</button><button>Cara booking</button><button>Agenda Jogja pekan ini</button></div><p id="chat-status" role="status"></p><form id="chat-form"><input id="chat-input" maxlength="1200" placeholder="Tanya tentang villa atau Jogja…" aria-label="Pertanyaan" required><button id="chat-send">Kirim</button></form><div class="chat-bottom"><a href="https://wa.me/6282320003297" target="_blank" rel="noopener">☏ Lanjut ke tim di WhatsApp ↗</a><small>AI bisa keliru. Konfirmasikan harga dan reservasi ke tim Ubu. Hindari mengirim data pribadi.</small></div>';
      document.body.append(dialog);
      document.querySelector('#chat-close').onclick = () => dialog.close();
      dialog.addEventListener('click', ev => {
        if (ev.target === dialog) dialog.close();
      });
      document.querySelector('#chat-form').onsubmit = ev => {
        ev.preventDefault();
        const i = document.querySelector('#chat-input');
        const m = i.value;
        i.value = '';
        ask(m);
      };
      dialog
        .querySelectorAll('.chat-quick button')
        .forEach(b => (b.onclick = () => ask(b.textContent)));
      append(
        'Halo, Ubu Lovers! 👋 Saya bisa bantu memilih villa Ubu/Buruj, menjelaskan cara booking, atau mencari ide jalan-jalan di Jogja. Mau mulai dari mana?',
        'assistant',
      );
    }
    dialog.showModal();
    document.querySelector('#chat-input').focus();
  };
})();
