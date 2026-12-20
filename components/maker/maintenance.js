import {api, el as createElement} from './core.js';
import {ownerRequestPanel} from './owner-office.js';

export const openMaintenance = async function (survey = false) {
  const host = document.querySelector('#content'),
    root = document.createElement('section');
  host.replaceChildren(root);
  const el = (tag, text, parent = root) => createElement(tag, text, parent);
  root.textContent = 'Memuat alur…';
  try {
    const s = await api('maintenance/state');
    if (!root.isConnected) return;
    root.replaceChildren();
    const p = s.policy,
      choices = ['Perlu verifikasi', 'Full', 'Semi', 'Nonaktif'];
    el('h3', 'Maintenance & Renovasi');
    el(
      'p',
      p
        ? 'Alur diperbarui oleh ' + p.by + ' · ' + new Date(p.date).toLocaleDateString('id-ID')
        : 'Panduan awal · skema historis menunggu konfirmasi pimpinan.',
    );
    const names = Object.keys(s.villas).sort();
    if (survey && !s.eligible) {
      el('p', 'Survei ini khusus akun Pak Nandar atau Pak Deany.');
      return;
    }
    function select(parent, items, value) {
      const x = el('select', '', parent);
      for (const v of items) x.add(new Option(v, v));
      x.value = value;
      return x;
    }
    if (survey && s.eligible && !p) {
      const form = el('form', '');
      root.append(form);
      el('h4', 'Konfirmasi kontrak dan keputusan alur', form);
      el(
        'p',
        'Verifikasi daftar terhadap PKS aktif. Pilih Perlu verifikasi bila belum dapat dipastikan. Satu kiriman lengkap dari Pak Nandar atau Pak Deany langsung menerbitkan alur.',
        form,
      );
      const inputs = {},
        schemes = {};
      for (const n of names) {
        const lab = el(
          'label',
          n + (s.confirmedSchemes[n] ? ' · terkonfirmasi ' : ' · data historis ') + s.villas[n],
          form,
        );
        schemes[n] = select(lab, choices, s.confirmedSchemes[n] || 'Perlu verifikasi');
        schemes[n].disabled = !!s.confirmedSchemes[n];
      }
      for (const [key, q] of s.questions) {
        const lab = el('label', q, form);
        const a = el('textarea', '', lab);
        a.required = true;
        a.maxLength = 1600;
        inputs[key] = a;
      }
      const btn = el('button', 'Kirim dan terapkan alur', form);
      const msg = el('p', '', form);
      msg.setAttribute('role', 'status');
      form.onsubmit = async e => {
        e.preventDefault();
        btn.disabled = true;
        const values = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.value]));
        try {
          await api('maintenance/publish', {answers: values(inputs), schemes: values(schemes)});
          openMaintenance();
        } catch (err) {
          msg.textContent = err.message;
          btn.disabled = false;
        }
      };
      return;
    }
    if (s.eligible && !p)
      el('button', 'Isi survei keputusan').onclick = () => openMaintenance(true);
    const label = el('label', 'Pilih villa');
    const pick = select(
      label,
      [
        'Pilih villa',
        ...names.filter(n => (p?.schemes[n] || s.villas[n]) !== 'Nonaktif'),
        'Villa lainnya',
      ],
      'Pilih villa',
    );
    const box = el('section', '');
    function draw() {
      box.replaceChildren();
      function step(title, detail, key) {
        el('h4', title, box);
        el('p', detail, box);
        if (p?.answers[key]) el('p', 'Ketentuan pimpinan · ' + p.answers[key], box);
      }
      step(
        'Inspeksi dan tiket',
        'Tuan Rumah mengisi checklist sebelum check-in. Simpan jika tidak ada temuan. Jika ada, buat atau tautkan tiket dengan lokasi, gejala, foto dan dampak. Koordinator Operasional memvalidasi dan menentukan kebutuhan pelaksana.',
        'triage',
      );
      const route = p ? p.schemes[pick.value] : s.villas[pick.value];
      if (!route || choices.indexOf(route) < 1 || route === 'Nonaktif') {
        el(
          'p',
          route === 'Nonaktif'
            ? 'Villa nonaktif.'
            : 'Pilih villa dengan skema teridentifikasi atau minta Koordinator memverifikasi PKS.',
          box,
        );
        return;
      }
      el(
        'h4',
        route +
          ' Operate' +
          (p || s.confirmedSchemes[pick.value] ? '' : ' · pratinjau berdasarkan data historis'),
        box,
      );
      if (route === 'Semi') {
        if (s.canOwner) ownerRequestPanel(box, pick.value);
        step(
          'Koordinator dan Owner',
          'Koordinator meneruskan dampak dan usulan. Owner menentukan PIC, biaya, jadwal dan pelaksana.',
          'semi',
        );
        step(
          'Pemeriksaan dan handover',
          'Koordinator menguji fungsi. Jika gagal, kembalikan ke Owner untuk koreksi. Jika lolos, serahkan ke Operasional, simpan bukti dan tutup tiket.',
          'close',
        );
      } else {
        step(
          'Penugasan oleh SPV',
          'Tetapkan prioritas, lingkup, jadwal dan PIC. Tanpa pengeluaran, pelaksana langsung bekerja.',
          'urgent',
        );
        step(
          'Jika perlu pengeluaran',
          'SPV bersama vendor atau pemasok menyusun RAB dan penawaran.',
          'budget',
        );
        step(
          'Pemeriksaan Finance',
          'Periksa kewajaran, plafon, sumber dana dan izin Owner bila diperlukan.',
          'finance',
        );
        step(
          'Keputusan GM atau Direksi',
          'Setujui sesuai kewenangan. RAB yang perlu revisi kembali ke penyusun.',
          'approve',
        );
        step(
          'Revisi atau penundaan',
          'Catat keputusan, alasan, PIC dan tindak lanjut bila ditunda atau ditolak.',
          'revise',
        );
        step(
          'Pelaksanaan sampai laporan',
          'Pelaksana mencatat pekerjaan dan biaya. SPV menguji fungsi dan mengembalikan untuk koreksi bila perlu. Setelah lolos, serahkan ke Tuan Rumah atau Operasional, simpan bukti, biaya dan laporan akhir, lalu tutup tiket.',
          'close',
        );
      }
    }
    pick.onchange = draw;
    draw();
  } catch (e) {
    root.textContent = e.message;
  }
};
