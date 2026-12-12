window.openCreativeBoard = async function (user, api, initialView) {
  const root = document.createElement('section');
  root.className = 'studio';
  document.querySelector('#content').replaceChildren(root);
  const esc = v =>
    String(v ?? '').replace(
      /[&<>"']/g,
      k => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[k],
    );
  const params = new URL(location.href).searchParams;
  const today = new Date().toLocaleDateString('en-CA', {timeZone: 'Asia/Jakarta'});
  const views = [
    'Ikhtisar',
    'Proyek & tugas',
    'Tugas Saya',
    'Feed planner',
    'Kalender',
    'Koordinasi',
    'Aset',
    'Sosmed',
    'Event',
    'KOL',
    'Anggaran',
  ];
  const types = {
    task: 'Tugas',
    issue: 'Kendala',
    meeting: 'Meeting',
    comment: 'Diskusi',
    asset: 'Berkas',
    social: 'Metrik sosmed',
    event: 'Event',
    kol: 'KOL',
    budget: 'Anggaran',
  };
  const metrics = {
    social: {reach: 'Reach per konten', views: 'Views', clicks: 'Klik', engagement: 'Interaksi'},
    event: {goal: 'Target peserta', actual: 'Peserta hadir', enquiries: 'Enquiry'},
    kol: {fee: 'Fee (Rp)', views: 'Views', clicks: 'Klik'},
    budget: {planned: 'Anggaran (Rp)', spent: 'Realisasi (Rp)'},
  };
  const metricView = {Sosmed: 'social', Event: 'event', KOL: 'kol', Anggaran: 'budget'};
  let view = initialView || (matchMedia('(max-width:650px)').matches ? 'Tugas Saya' : 'Ikhtisar'),
    focus = params.has('studio') ? params.get('card') || '' : '';
  let campaign = '',
    month = today.slice(0, 7),
    period = 'month',
    channel = '',
    person = '',
    edit = null,
    mode = 'task',
    state,
    selected,
    visibleEntries;
  const $ = s => root.querySelector(s);
  const name = id =>
    state.people.find(p => p.id === id)?.name ||
    (id === user.id ? user.preferred || user.nickname : 'Anggota tim');
  const villa = c => state.villas.find(v => v.id === c.villa);
  const owner = c => (c.stage === 0 ? c.creator : c.stage === 1 ? '' : c.publisher);
  const ownerName = c => (c.stage === 1 ? 'Koordinator' : name(owner(c)));
  const mine = c => c.stage < 4 && (c.stage === 1 ? state.lead : owner(c) === user.id);
  const due = c => (c.stage === 0 ? c.due : (c.scheduled || c.target).slice(0, 10));
  const late = c => c.stage < 4 && due(c) < today;
  const number = n => Number(n).toLocaleString('id-ID');
  const nice = d =>
    d
      ? new Date(d.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
        })
      : '';
  const options = (list, value = '') =>
    list
      .map(
        ([k, v]) => `<option value="${esc(k)}"${k === value ? ' selected' : ''}>${esc(v)}</option>`,
      )
      .join('');
  const sel = (key, label, list, value, required = false) =>
    `<label>${label}<select name="${key}" ${required ? 'required' : ''}>${options(list, value)}</select></label>`;
  const input = (key, label, type = 'text', value = '', required = true) =>
    `<label>${label}<input type="${type}" name="${key}" value="${esc(value)}" ${required ? 'required' : ''} ${type === 'number' ? 'min="0" max="1000000000000" step="1"' : ''}></label>`;
  const area = (key, label, value = '', required = false) =>
    `<label class="st-wide">${label}<textarea name="${key}" ${required ? 'required' : ''}>${esc(value)}</textarea></label>`;
  const btn = (title, attr = '') =>
    `<button type="button" class="secondary" ${attr}>${esc(title)}</button>`;
  const box = (title, body) => `<section class="st-box"><h3>${esc(title)}</h3>${body}</section>`;
  const empty = s => `<p class="st-empty">${esc(s)}</p>`;
  const head = (a, b) => `<div class="st-head"><h2>${esc(a)}</h2><span>${esc(b)}</span></div>`;
  const tiles = arr =>
    `<div class="st-stats">${arr.map(([label, value]) => `<div><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`).join('')}</div>`;
  const table = (cols, rows) =>
    rows.length
      ? `<div class="st-scroll"><table><thead><tr>${cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
      : empty('Belum ada data yang sesuai.');
  const url = id => {
    const u = new URL('/ubu-maker', location.origin);
    u.searchParams.set('studio', '1');
    if (id) u.searchParams.set('card', id);
    return u;
  };
  function openCard(id) {
    focus = id;
    edit = null;
    history.replaceState(null, '', url(id));
    draw();
  }
  const cardLink = c =>
    `<a data-card="${esc(c.id)}" href="${esc(url(c.id).href)}">${esc(c.title)}</a>`;
  const media = c => {
    const v = villa(c),
      f = c.photo || v?.photos[0];
    return f
      ? `<img src="${esc(f.startsWith('https://') ? f : '/assets/' + encodeURIComponent(f))}" alt="${esc(v.name)}" loading="lazy">`
      : `<div class="st-noimage">${esc(c.channel)}</div>`;
  };
  const cardInfo = c =>
    `<small>${esc(c.channel)} · ${esc(c.campaign)}</small><h4>${cardLink(c)}</h4><p>${esc(ownerName(c))} · ${esc(nice(due(c)))} ${late(c) ? '<b class="st-late">Lewat tenggat</b>' : ''}</p>`;
  function overview() {
    const active = selected.filter(c => c.stage < 4);
    const projects = [...new Set(selected.map(c => c.campaign))];
    const tasks = visibleEntries.filter(e => e.kind === 'task' && !e.closed);
    const loads = new Map();
    for (const item of [...active.map(c => ownerName(c)), ...tasks.map(e => name(e.person))])
      loads.set(item, (loads.get(item) || 0) + 1);
    return (
      tiles([
        ['Kampanye', projects.length],
        ['Menunggu review', active.filter(c => c.stage === 1).length],
        ['Lewat tenggat', active.filter(late).length + tasks.filter(e => e.day < today).length],
        ['Sudah tayang', selected.length - active.length],
      ]) +
      `<div class="st-pair">${box(
        'Progres kampanye',
        projects
          .map(k => {
            const all = selected.filter(c => c.campaign === k),
              done = all.filter(c => c.stage === 4).length;
            return `<div class="st-progress"><strong>${esc(k)}</strong><span>${done}/${all.length} tayang</span><progress value="${done}" max="${all.length}"></progress></div>`;
          })
          .join('') || empty('Mulai dengan satu brief konten.'),
      )}${box(
        'Beban kerja',
        table(
          ['PIC', 'Konten atau tugas aktif'],
          [...loads].sort((a, b) => b[1] - a[1]).map(([k, v]) => [esc(k), v]),
        ),
      )}</div>` +
      box(
        'Tenggat terdekat',
        table(
          ['Konten', 'Tahap', 'PIC', 'Tenggat'],
          active
            .sort((a, b) => due(a).localeCompare(due(b)))
            .slice(0, 8)
            .map(c => [
              cardLink(c),
              esc(state.stages[c.stage]),
              esc(ownerName(c)),
              esc(nice(due(c))),
            ]),
        ),
      )
    );
  }
  function newBrief() {
    if (!state.canCreate) return '';
    const list = [['', 'Pilih anggota'], ...state.people.map(p => [p.id, p.name])];
    return `<details class="st-box"><summary>Tambah brief konten</summary><form data-form="create">${input('campaign', 'Kampanye', 'text', campaign)}${input('title', 'Judul konten')}${input('channel', 'Kanal (mis. Web Ubu atau IG Reels)')}${sel('creator', 'PIC produksi', list, '', true)}${sel('publisher', 'PIC publikasi', list, '', true)}${input('due', 'Tenggat draf', 'date')}${input('target', 'Target tayang', 'date')}${area('brief', 'Brief', '', true)}<button>Simpan brief</button></form></details>`;
  }
  function timeline() {
    if (!selected.length) return '';
    const start = Math.min(...selected.map(c => Date.parse(c.due)));
    const finish = c =>
      Math.max(Date.parse(c.due), Date.parse((c.scheduled || c.target).slice(0, 10)));
    const span = Math.max(86400000, Math.max(...selected.map(finish)) - start + 86400000);
    return selected
      .map(c => {
        const from = ((Date.parse(c.due) - start) * 100) / span,
          width = ((finish(c) - Date.parse(c.due) + 86400000) * 100) / span;
        return (
          '<div class="st-timeline">' +
          cardLink(c) +
          '<div><i style="margin-left:' +
          from +
          '%;width:' +
          width +
          '%"></i></div><small>' +
          esc(nice(c.due)) +
          ' – ' +
          esc(nice(c.scheduled || c.target)) +
          '</small></div>'
        );
      })
      .join('');
  }
  function project() {
    return (
      newBrief() +
      box(
        'Papan produksi',
        `<div class="st-board">${state.stages
          .map(
            (s, i) =>
              `<section><h4>${esc(s)} <small>${selected.filter(c => c.stage === i).length}</small></h4>${
                selected
                  .filter(c => c.stage === i)
                  .map(c => `<article>${cardInfo(c)}</article>`)
                  .join('') || '<small>Belum ada konten</small>'
              }</section>`,
          )
          .join('')}</div>`,
      ) +
      box(
        'Lini masa konten',
        timeline() +
          table(
            ['Konten', 'Draf', 'Target', 'Jadwal WIB'],
            selected.map(c => [
              cardLink(c),
              esc(nice(c.due)),
              esc(nice(c.target)),
              esc(c.scheduled?.replace('T', ' ') || '—'),
            ]),
          ),
      ) +
      entries('task')
    );
  }
  function calendar() {
    const [year, m] = month.split('-').map(Number);
    const start = (new Date(Date.UTC(year, m - 1, 1)).getUTCDay() + 6) % 7,
      days = new Date(Date.UTC(year, m, 0)).getUTCDate();
    const cells = Array.from({length: days}, (_, i) => {
      const day = month + '-' + String(i + 1).padStart(2, '0');
      return `<div class="${day === today ? 'st-today' : ''}"><b>${i + 1}</b>${selected
        .filter(c => (c.scheduled || c.target).startsWith(day))
        .map(c => `<p>${c.scheduled ? esc(c.scheduled.slice(11)) : 'Target'} · ${cardLink(c)}</p>`)
        .join('')}</div>`;
    });
    return box(
      'Kalender tayang · WIB',
      `<div class="st-scroll"><div class="st-calendar">${['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(d => `<strong>${d}</strong>`).join('')}${'<div></div>'.repeat(start)}${cells.join('')}</div></div>`,
    );
  }
  function feed() {
    const pillars = new Map();
    for (const c of selected) {
      const p = c.pillar || 'Belum dipilih';
      pillars.set(p, (pillars.get(p) || 0) + 1);
    }
    return (
      box(
        'Rencana feed',
        selected.length
          ? `<div class="st-gallery">${selected.map(c => `<article>${media(c)}${cardInfo(c)}<small>${esc(state.stages[c.stage])}</small></article>`).join('')}</div>`
          : empty('Pilih proyek dan tambahkan brief untuk mengisi feed.'),
      ) +
      box(
        'Komposisi pilar konten',
        table(
          ['Pilar', 'Konten', 'Proporsi'],
          [...pillars].map(([p, n]) => [esc(p), n, Math.round((n / selected.length) * 100) + '%']),
        ),
      )
    );
  }
  function detail(c) {
    const v = villa(c),
      canEdit =
        c.stage === 0 && (state.lead || [c.author, c.creator, c.publisher].includes(user.id));
    const dest = state.pages.find(p => p.path === c.destination) || v;
    const draftExternal =
      c.draft && !c.draft.startsWith('https://ubu.team/ubu-maker?studio=1&card=');
    return (
      btn('Kembali ke studio', 'data-back') +
      head(c.title, c.campaign + ' · ' + state.stages[c.stage]) +
      `<div class="st-pair"><section class="st-box">${media(c)}<h3>${esc(c.channel)}</h3><p>${esc(c.brief)}</p>${dest ? `<a target="_blank" rel="noopener" href="${esc(dest.path)}">Buka ${esc(dest.name)} di ubu.team</a> ${btn('Salin link publik', 'data-public')}` : ''}</section>${box('Penanggung jawab & jadwal', `<p>Produksi · ${esc(name(c.creator))}</p><p>Publikasi · ${esc(name(c.publisher))}</p><p>Draf · ${esc(c.due)}<br>Target · ${esc(c.target)}</p>${c.scheduled ? `<p>Jadwal · ${esc(c.scheduled.replace('T', ' '))} WIB</p>` : ''}<label>Link internal kartu<input readonly value="${esc(url(c.id).href)}"></label>${btn('Salin link kartu', 'data-copy')}`)}</div>` +
      box(
        'Materi konten',
        `<p>${esc(c.pillar || 'Pilar belum dipilih')}</p><p class="st-note">${esc(c.caption || 'Caption belum diisi.')}</p>${draftExternal ? `<a target="_blank" rel="noopener" href="${esc(c.draft)}">Buka draf eksternal</a>` : ''}${c.published ? ` <a target="_blank" rel="noopener" href="${esc(c.published)}">Buka publikasi</a>` : ''}
      ${canEdit ? `<details><summary>Edit materi, villa & foto</summary><form data-form="details">${sel('villa', 'Halaman villa di ubu.team', [['', 'Tanpa villa'], ...state.villas.map(v => [v.id, v.name])], c.villa)}${sel('destination', 'Tujuan link publik', [['', 'Halaman villa yang dipilih'], ...state.pages.map(p => [p.path, p.name])], c.destination)}${sel('photo', 'Foto katalog', [['', 'Foto utama'], ...(v?.photos || []).map((f, i) => [f, 'Foto ' + (i + 1)])], c.photo)}${input('pillar', 'Pilar konten', 'text', c.pillar || '', false)}${area('caption', 'Caption / draf teks', c.caption || '')}<button>Simpan materi</button></form></details>` : ''}`,
      ) +
      (c.revision ? box('Catatan revisi terakhir', esc(c.revision)) : '') +
      (mine(c)
        ? box(
            'Tindak lanjut',
            `<form data-form="update">${input('value', ['Link draf eksternal (opsional jika caption tersimpan)', 'Catatan bila minta revisi', 'Jadwal tayang WIB', 'Link publikasi (opsional)'][c.stage], ['url', 'text', 'datetime-local', 'url'][c.stage], '', c.stage === 2)}<button value="next">${['Kirim untuk review', 'Setujui', 'Simpan jadwal', 'Konfirmasi sudah tayang'][c.stage]}</button>${c.stage === 1 ? '<button value="revise" class="secondary">Minta revisi</button>' : ''}</form>`,
          )
        : '') +
      entries('comment', c.id)
    );
  }
  function entryForm(kind, cardId) {
    const prev = edit?.kind === kind ? edit : null,
      list = (cardId ? [state.cards.find(c => c.id === cardId)] : selected).filter(Boolean);
    if (!list.length) return '';
    const eligible = list.filter(
      c => !['social', 'event'].includes(kind) || state.lead || c.publisher === user.id,
    );
    if (!eligible.length) return '';
    const financial = ['budget', 'kol'].includes(kind);
    if (financial && !state.lead) return '';
    const people = [
      [user.id, name(user.id)],
      ...state.people.filter(p => p.id !== user.id).map(p => [p.id, p.name]),
    ];
    return `<details ${prev ? 'open' : ''}><summary>${prev ? 'Edit' : 'Tambah'} ${esc(types[kind].toLowerCase())}</summary><form data-form="entry" data-kind="${kind}" data-entry="${esc(prev?.id || '')}">${
      prev
        ? `<input type="hidden" name="card" value="${esc(prev.card)}">`
        : sel(
            'card',
            'Kartu terkait',
            eligible.map(c => [c.id, c.title]),
            cardId || '',
            true,
          )
    }${input('title', 'Judul', 'text', prev?.title)}${input('day', ['task', 'issue'].includes(kind) ? 'Tenggat' : 'Tanggal', 'date', prev?.day || today)}${sel('person', 'PIC', people, prev?.person || user.id)}${Object.entries(
      metrics[kind] || {},
    )
      .map(([k, l]) => input(k, l, 'number', prev?.detail[k] ?? ''))
      .join(
        '',
      )}${kind === 'asset' ? input('url', 'Link berkas HTTPS', 'url', prev?.detail.url || '') : ''}${
      kind === 'issue'
        ? sel(
            'priority',
            'Prioritas',
            [
              ['Normal', 'Normal'],
              ['Tinggi', 'Tinggi'],
              ['Rendah', 'Rendah'],
            ],
            prev?.detail.priority || 'Normal',
          )
        : ''
    }${area('note', kind === 'meeting' ? 'Keputusan & tindak lanjut' : 'Catatan', prev?.note || '')}<button>Simpan</button></form></details>`;
  }
  function entries(kind, cardId = '', onlyMe = false) {
    const isMetric = !!metrics[kind];
    const rows = visibleEntries.filter(
      e =>
        e.kind === kind &&
        (!cardId || e.card === cardId) &&
        (!onlyMe || (e.person === user.id && !e.closed)) &&
        (!isMetric || e.day.startsWith(period === 'year' ? month.slice(0, 4) : month)),
    );
    const sums = {};
    for (const k of Object.keys(metrics[kind] || {}))
      sums[k] = rows.reduce((a, e) => a + e.detail[k], 0);
    let summary = Object.entries(metrics[kind] || {}).map(([k, l]) => [l, number(sums[k])]);
    if (kind === 'budget') summary.push(['Sisa (Rp)', number(sums.planned - sums.spent)]);
    if (kind === 'kol')
      summary.push([
        'Biaya/view (Rp)',
        sums.views ? number(Math.round(sums.fee / sums.views)) : '—',
      ]);
    let listing = rows
      .map(e => {
        const c = state.cards.find(c => c.id === e.card),
          can = state.lead || e.author === user.id;
        return `<article class="st-entry"><small>${esc(e.day)} · ${esc(name(e.person))} · ${cardLink(c)}</small><h4>${esc(e.title)} ${['task', 'issue'].includes(kind) ? `<small>${e.closed ? 'Selesai' : e.day < today ? 'Lewat tenggat' : 'Terbuka'}</small>` : ''}</h4>${kind === 'issue' ? '<p>Prioritas · ' + esc(e.detail.priority || 'Normal') + '</p>' : ''}${e.note ? `<p class="st-note">${esc(e.note)}</p>` : ''}${
          isMetric
            ? `<p>${Object.entries(metrics[kind])
                .map(([k, l]) => `${esc(l)} <b>${number(e.detail[k])}</b>`)
                .join(' · ')}</p>`
            : ''
        }${kind === 'asset' ? `<a href="${esc(e.detail.url)}" target="_blank" rel="noopener">Buka berkas</a> ` : ''}${kind === 'meeting' ? btn('Buat tugas tindak lanjut', `data-follow="${esc(e.id)}"`) : ''} ${can ? btn('Edit', `data-edit="${esc(e.id)}"`) : ''} ${['task', 'issue'].includes(kind) && (can || e.person === user.id) ? btn(e.closed ? 'Buka kembali' : 'Selesaikan', `data-close="${esc(e.id)}"`) : ''}</article>`;
      })
      .join('');
    return box(
      types[kind],
      (isMetric ? tiles(summary) : '') +
        entryForm(kind, cardId) +
        (listing || empty('Belum ada catatan pada pilihan ini.')),
    );
  }
  function contents() {
    if (view === 'Ikhtisar') return overview() + newBrief();
    if (view === 'Proyek & tugas') return project();
    if (view === 'Feed planner') return feed();
    if (view === 'Kalender') return calendar();
    if (view === 'Tugas Saya')
      return (
        box(
          'Konten menunggu tindakan saya',
          table(
            ['Konten', 'Tahap', 'Tenggat'],
            selected
              .filter(mine)
              .map(c => [cardLink(c), esc(state.stages[c.stage]), esc(nice(due(c)))]),
          ),
        ) +
        entries('task', '', true) +
        entries('issue', '', true)
      );
    if (view === 'Aset')
      return (
        entries('asset') +
        box(
          'Foto villa dalam kampanye',
          `<div class="st-gallery">${selected
            .filter(c => villa(c))
            .map(c => `<article>${media(c)}${cardLink(c)}</article>`)
            .join('')}</div>`,
        )
      );
    if (view === 'Koordinasi')
      return (
        `<div class="st-tabs">${['issue', 'meeting', 'comment'].map(k => btn(types[k], `data-mode="${k}" aria-pressed="${mode === k}"`)).join('')}</div>` +
        entries(mode)
      );
    return entries(metricView[view]);
  }
  function draw() {
    selected = state.cards
      .filter(c => !campaign || c.campaign === campaign)
      .filter(c => !person || [c.creator, c.publisher].includes(person))
      .filter(c => !channel || c.channel === channel);
    const ids = new Set(selected.map(c => c.id));
    visibleEntries = state.entries.filter(e => ids.has(e.card));
    const card = focus && state.cards.find(c => c.id === focus);
    const nav = views.filter(v => state.lead || !['KOL', 'Anggaran'].includes(v));
    if (focus && card) visibleEntries = state.entries.filter(e => e.card === card.id);
    root.innerHTML = `<aside><strong>Studio Kreatif</strong><nav aria-label="Studio Kreatif">${nav.map(v => btn(v, `data-view="${esc(v)}" aria-current="${!focus && v === view ? 'page' : 'false'}"`)).join('')}</nav></aside><div class="st-main"><p role="alert"></p>${
      focus
        ? card
          ? detail(card)
          : box('Kartu tidak tersedia', btn('Buka studio', 'data-back'))
        : head(view, 'Studio Kreatif · Ubu Makers') +
          `<div class="st-filters">${sel('campaign', 'Kampanye', [['', 'Semua kampanye'], ...[...new Set(state.cards.map(c => c.campaign))].map(k => [k, k])], campaign)}${sel('filterPerson', 'PIC konten', [['', 'Semua PIC'], ...state.people.map(p => [p.id, p.name])], person)}${sel('channelFilter', 'Kanal', [['', 'Semua kanal'], ...[...new Set(state.cards.map(c => c.channel))].map(k => [k, k])], channel)}${
            metricView[view]
              ? sel(
                  'period',
                  'Rekap',
                  [
                    ['month', 'Bulanan'],
                    ['year', 'Tahunan'],
                  ],
                  period,
                )
              : ''
          }${view === 'Kalender' || metricView[view] ? input('month', 'Periode', 'month', month) : ''}</div>` +
          contents()
    }</div>`;
    if (!focus) {
      $('[name=campaign]').onchange = e => {
        campaign = e.target.value;
        edit = null;
        draw();
      };
      $('[name=filterPerson]').onchange = e => {
        person = e.target.value;
        edit = null;
        draw();
      };
      $('[name=channelFilter]').onchange = e => {
        channel = e.target.value;
        edit = null;
        draw();
      };
      if ($('[name=period]'))
        $('[name=period]').onchange = e => {
          period = e.target.value;
          draw();
        };
      if ($('[name=month]'))
        $('[name=month]').onchange = e => {
          month = e.target.value || today.slice(0, 7);
          edit = null;
          draw();
        };
    }
    if ($('[name=villa]'))
      $('[name=villa]').onchange = e => {
        const v = state.villas.find(x => x.id === e.target.value);
        $('[name=photo]').innerHTML = options([
          ['', 'Foto utama'],
          ...(v?.photos || []).map((f, i) => [f, 'Foto ' + (i + 1)]),
        ]);
      };
  }
  const alert = msg => {
    const a = $('[role=alert]');
    if (a) {
      a.textContent = msg;
      a.scrollIntoView({block: 'nearest'});
    }
  };
  async function refresh() {
    state = await api('creative/board');
    if (root.isConnected) draw();
  }
  root.onclick = async e => {
    const a = e.target.closest('a[data-card],button');
    if (!a) return;
    const d = a.dataset;
    if (d.card && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      openCard(d.card);
    }
    if (d.view || 'back' in d) {
      view = d.view || view;
      focus = '';
      edit = null;
      mode = 'issue';
      history.replaceState(null, '', url(''));
      draw();
    }
    if (d.mode) {
      mode = d.mode;
      edit = null;
      draw();
    }
    if (d.follow) {
      const meeting = state.entries.find(r => r.id === d.follow);
      view = 'Proyek & tugas';
      focus = '';
      edit = null;
      draw();
      const f = $('form[data-kind="task"]');
      f.closest('details').open = true;
      f.elements.card.value = meeting.card;
      f.elements.title.value = 'Tindak lanjut: ' + meeting.title;
      f.elements.note.value = meeting.note;
      f.elements.person.value = meeting.person;
      if (!f.elements.person.value) f.elements.person.value = user.id;
      f.scrollIntoView({block: 'center'});
      f.elements.day.focus();
    }
    if (d.edit) {
      edit = state.entries.find(x => x.id === d.edit);
      draw();
      $('details[open]')?.scrollIntoView({block: 'center'});
    }
    if ('public' in d) {
      const card = state.cards.find(c => c.id === focus),
        dest = state.pages.find(p => p.path === card.destination) || villa(card);
      const link = new URL(dest.path, 'https://ubu.team').href;
      try {
        await navigator.clipboard.writeText(link);
        a.textContent = 'Link publik tersalin';
      } catch {
        alert(link);
      }
    }
    if ('copy' in d) {
      try {
        await navigator.clipboard.writeText(url(focus).href);
        a.textContent = 'Link tersalin';
      } catch {
        alert('Salin alamat dari kolom Link internal kartu.');
      }
    }
    if (d.close) {
      const row = state.entries.find(x => x.id === d.close);
      a.disabled = true;
      try {
        await api('creative/close', {
          id: row.card,
          entry: row.id,
          kind: row.kind,
          version: row.version,
        });
        await refresh();
      } catch (err) {
        alert(err.message);
        a.disabled = false;
      }
    }
  };
  root.onsubmit = async e => {
    e.preventDefault();
    const form = e.target,
      action = form.dataset.form,
      kind = form.dataset.kind,
      fields = Object.fromEntries(new FormData(form));
    const card = state.cards.find(c => c.id === focus);
    let body = {...fields, id: focus},
      endpoint = action;
    if (action === 'create') {
      form.dataset.uuid ||= crypto.randomUUID();
      body.id = form.dataset.uuid;
    }
    if (action === 'entry') {
      const prev = state.entries.find(x => x.id === form.dataset.entry);
      form.dataset.uuid ||= crypto.randomUUID();
      body = {
        ...fields,
        id: fields.card,
        entry: prev?.id || form.dataset.uuid,
        kind,
        version: prev?.version || 0,
        detail: fields,
      };
    }
    if (action === 'details') body.version = card.detailVersion;
    if (action === 'update') {
      body.version = card.version;
      body.action = e.submitter?.value || 'next';
    }
    const buttons = [...form.querySelectorAll('button')];
    buttons.forEach(b => (b.disabled = true));
    try {
      await api('creative/' + endpoint, body);
      edit = null;
      if (action === 'create') {
        focus = body.id;
        history.replaceState(null, '', url(focus));
      }
      await refresh();
    } catch (err) {
      alert(err.message);
      buttons.forEach(b => (b.disabled = false));
    }
  };
  mode = 'issue';
  root.textContent = 'Memuat Studio Kreatif…';
  try {
    await refresh();
  } catch (err) {
    root.textContent = err.message;
  }
};
