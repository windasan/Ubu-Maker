const HTML =
  '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ubu Villa | Web Administrator Assessment</title><style>\n:root{--ink:#173e36;--paper:#f6f4ed;--gold:#c1a66b}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:#233e36;font:16px/1.6 system-ui,sans-serif}header{padding:22px 6%;border-bottom:1px solid #d9ded6;display:flex;justify-content:space-between}header span{font-size:12px;letter-spacing:2px}main{max-width:1100px;margin:auto;padding:42px 24px}h1{font:clamp(34px,5vw,56px)/1.12 Georgia,serif;margin:12px 0 22px}h2{font:30px Georgia,serif}h3{margin-top:0}p{max-width:760px}.eyebrow{font-size:12px;letter-spacing:2px;text-transform:uppercase}.hero{display:grid;grid-template-columns:2fr 1fr;gap:35px}.panel,.case{background:white;border:1px solid #dce2db;border-radius:14px;padding:26px;margin:18px 0}.dark{background:var(--ink);color:white}.chips{display:flex;gap:10px;flex-wrap:wrap}.chip{padding:7px 12px;border:1px solid #cdd7cd;border-radius:30px;font-size:13px}button{border:0;background:var(--ink);color:white;padding:12px 20px;border-radius:7px;cursor:pointer;font:inherit}button.secondary{background:#e6ece4;color:var(--ink)}nav{display:flex;gap:8px;flex-wrap:wrap;margin:24px 0}nav button[aria-selected=true]{background:#a17d37;color:white}label{display:block;margin:16px 0 5px;font-weight:600;font-size:14px}input,select,textarea{width:100%;font:inherit;padding:11px;border:1px solid #bccbc0;border-radius:6px;background:white;color:#233e36}textarea{min-height:110px;resize:vertical}pre{white-space:pre-wrap;background:#f0f3ee;padding:18px;font:13px/1.7 Consolas,monospace;border-radius:6px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:20px}.hidden{display:none!important}.muted,small{color:#62736a}a{color:inherit}.status{padding:14px;background:#edf2e9;margin-top:14px}.topline{display:flex;justify-content:space-between;align-items:center;gap:15px}.timer{font-variant-numeric:tabular-nums;font-size:20px}footer{padding:30px;text-align:center;font-size:12px;color:#617368}progress{width:100%;accent-color:var(--ink)}@media(max-width:700px){.hero,.grid{grid-template-columns:1fr}header{padding:18px}main{padding:25px 16px}.panel,.case{padding:20px}}\n</style></head><body><header><b>ubu villa<span> / HOSPITALITY</span></b><span>PEOPLE & OPERATIONS</span></header><main>\n<div class="hero"><div><div class="eyebrow">Recruitment • Work sample 01</div><h1>Bagaimana Anda<br>menjaga website<br>tetap bekerja?</h1><p>Simulasi pekerjaan Web Administrator Ubu Villa: tangani laporan operasional, lakukan perubahan aman, dan koordinasikan perbaikan dengan vendor.</p><div class="chips"><span class="chip">75 menit + verifikasi 15 menit</span><span class="chip">5 kasus • 100 poin</span><span class="chip">Tanpa hosting / software berbayar</span></div></div><aside class="panel dark"><h3>Seperti hari kerja nyata.</h3><p>Semua data adalah fiktif. Tidak perlu mengakses website Ubu Villa, memasang WordPress, atau menggunakan akun dan data pelanggan asli.</p><small style="color:#d5e0d5">Hasil dinilai manual oleh HR dan reviewer teknis. Tidak ada keputusan hiring otomatis.</small></aside></div>\n<section id="intro" class="panel"><h2>Sebelum mulai</h2><p class="status"><b>Deadline: Jumat, 30 Oktober 2026 pukul 21.00 WIB.</b><br>Submit setelah deadline tetap diterima. Potongan 5 poin per 24 jam yang sudah dimulai, maksimal 20 poin dari 100. Waktu diterima server menjadi acuan. Skor teknis dinilai reviewer, lalu potongan diterapkan. Setelah submit final, jawaban tidak dapat diubah.</p><p>Kerjakan dengan laptop/desktop. Boleh mencari referensi dan menggunakan AI; catat bantuannya dan verifikasi sendiri. Semua kandidat mendapat soal dan batas waktu yang sama. Waktu adalah panduan, bukan pengawas otomatis. Jika terganggu koneksi, catat durasi gangguan.</p><p>Jawaban tersimpan di browser ini selama penyimpanan tersedia. Unduh hasil sebelum menutup halaman. Saat submit, hasil dikirim ke database rekrutmen Ubu dan notifikasi untuk empat reviewer yang ditunjuk. Draft belum tersimpan di server.</p><label>Kode kandidat (dari HR)</label><input id="code" placeholder="Contoh: UV01" maxlength="60"><label>Nama lengkap</label><input id="name" autocomplete="name" maxlength="120"><label><input id="consent" type="checkbox" style="width:auto"> Saya memahami hasil digunakan untuk evaluasi rekrutmen dan dibagikan kepada Vestika, Deany, Kunto, dan Nandar untuk penilaian.</label><button id="start">Mulai / lanjutkan simulasi</button><p id="introError" role="alert"></p></section>\n<section id="work" class="hidden"><div class="topline"><div><div class="eyebrow">Workspace kandidat</div><b id="identity"></b></div><div><span class="timer" id="timer">75:00</span><div><small>Waktu tersisa (panduan)</small></div></div></div><nav id="tabs" aria-label="Bagian tes"></nav><progress id="progress" max="5" value="0"></progress><div id="content"></div><div class="panel"><label>Referensi, penggunaan AI, asumsi, dan kendala selama tes</label><textarea data-key="references" placeholder="Sebutkan sumber/bantuan, bagian yang dibantu, cara memverifikasi, serta gangguan bila ada."></textarea><div class="topline"><span id="saved" role="status">Tersimpan lokal</span><button id="export" class="secondary">Unduh salinan (.json)</button><button id="submit">Submit final ke HR</button></div><p><small>Unduhan berisi nama, jawaban tes dan survei. Submit final menyimpan hasil di server; periksa nomor receipt sebagai bukti. Unduhan adalah salinan cadangan. HR menentukan masa simpan dan akses; jangan isi nomor identitas, password, atau data rekening.</small></p><p id="receipt" class="status" role="status">Belum submit final.</p><button class="secondary" id="erase">Hapus data saya dari browser ini</button></div></section>\n</main><footer>UBU VILLA • WEB ADMINISTRATOR ASSESSMENT • v1.0 • Simulasi fiktif</footer><script src="/ubu-maker-to-be/identity.js"></script><script src="/ubu-maker-to-be/app.js"></script></body></html>\n';
const APP =
  "const KEY='ubu-assessment-v1-'+window.candidate.code;let data={};try{data=JSON.parse(localStorage.getItem(KEY)||'{}')}catch{}if(window.candidate){data.code=window.candidate.code;data.name=window.candidate.name;}let tab=0;\nconst cases=[\n{title:'01 · Booking & payment',points:25,brief:'Pukul 09.10 reservasi melaporkan tamu sudah membayar, tetapi booking masih pending. Tamu meminta kamar segera dikonfirmasi.',evidence:'Booking SIM-1042 | total Rp1.500.000 | status pending\\nPayment dashboard: captured Rp1.500.000 | reference SIM-1042\\nWebhook 08:57: POST /payment/callback → HTTP 403\\nDeploy vendor 08:45: aturan WAF baru\\nInventori: tersisa 1 unit. Data ini belum memverifikasi ketersediaan akhir.\\nCatatan: korelasi waktu belum membuktikan akar masalah.',q:[['triage','Apa tiga langkah pertama Anda? Jelaskan prioritas, pihak yang memverifikasi pembayaran/inventori, dan tindakan sementara untuk tamu.'],['diagnosis','Buat hipotesis, bukti yang mendukung, dan pemeriksaan untuk membuktikan atau menolaknya.'],['safety','Tindakan apa yang boleh Anda lakukan sendiri, apa yang perlu vendor, dan bagaimana mencegah booking/pembayaran ganda?']]},\n{title:'02 · Konten & tautan',points:20,brief:'Tim operasional menyetujui promo untuk villa fiktif di bawah. Perbaiki draft CMS di sandbox dan lakukan preview. Tidak ada perubahan ke website asli.',evidence:'SUMBER DISETUJUI OPERASIONAL\\nVilla Simulasi Selatan | 2 kamar | maksimum 4 tamu\\nHarga mulai Rp1.250.000/malam | berlaku 1–30 November 2026\\nTautan booking internal: /booking?villa=sim-selatan\\nDRAFT CMS SAAT INI\\nVilla Simulasi Selatan | 3 kamar | maksimum 6 tamu\\nRp1.000.000/malam | berlaku Oktober 2026\\nTautan: /bookng?villa=sim-selatan',q:[['qa','Apa checklist sebelum publish dan sesudah publish? Jelaskan persetujuan, mobile, tautan, dan cara rollback.']],sandbox:true},\n{title:'03 · Website lambat',points:20,brief:'Halaman villa terasa lambat di ponsel. Vendor mengusulkan upgrade server hari ini. Tentukan langkah berdasarkan bukti.',evidence:'Mobile, pengujian tunggal, koneksi 4G simulasi\\nLCP 6,2 detik | TTFB 0,4 detik | CLS 0,04\\nHero JPG: 7,8 MB, dimensi 6000 × 4000\\nViewport: 390 px | hero dimuat lazy-load\\nDesktop: LCP 2,0 detik\\nBelum ada data lapangan atau pengukuran berulang.',q:[['plan','Pilih dua perbaikan pertama, alasan dan siapa yang mengerjakannya. Apakah upgrade server sudah dapat dibenarkan?'],['measure','Bagaimana mengukur sebelum/sesudah secara sebanding, memastikan kualitas gambar, dan menetapkan acceptance criteria?']]},\n{title:'04 · Akses & keamanan',points:15,brief:'Seseorang mengaku dari vendor melalui chat pribadi. Ia meminta akun administrator bersama dan menanyakan password hosting untuk memperbaiki promo.',evidence:'Permintaan tidak tercatat dalam tiket resmi.\\nBelum ada konfirmasi dari PIC vendor.\\nCMS mendukung akun individual, peran editor, dan MFA.\\nTidak ada bukti insiden atau kebocoran saat ini.',q:[['response','Tuliskan respons Anda dan langkah memberi akses jika permintaan terbukti sah. Jelaskan izin minimum, persetujuan, durasi, pencatatan, dan pencabutan akses.']]},\n{title:'05 · Kerja bersama vendor',points:20,brief:'Vendor berkata: “Callback sudah diperbaiki di staging, silakan approve agar kami deploy.” Anda menjadi PIC internal Ubu Villa.',evidence:'Staging berisi data dummy dan gateway pembayaran sandbox.\\nVendor belum melampirkan hasil pengujian.\\nKasus awal: booking tetap pending setelah pembayaran berhasil.\\nJadwal deploy dan PIC rollback belum disepakati.',q:[['ticket','Buat satu tiket vendor yang dapat ditindaklanjuti: judul, dampak/prioritas, langkah reproduksi, expected/actual, bukti, penanggung jawab, dan usulan waktu update.'],['uat','Tuliskan minimal 5 skenario UAT dengan hasil yang diharapkan, termasuk callback berulang dan pembayaran gagal.'],['handover','Apa syarat go-live, rencana rollback, monitoring awal dan bahan handover yang harus diterima Ubu Villa?']]}\n];\nfunction save(){try{localStorage.setItem(KEY,JSON.stringify(data));document.querySelector('#saved').textContent='Jawaban tersimpan di browser ini'}catch{document.querySelector('#saved').textContent='Penyimpanan tidak tersedia — unduh hasil sebelum keluar'}updateProgress()}\nfunction field(key,label,type='textarea'){const el=document.createElement('div'),l=document.createElement('label'),i=document.createElement(type==='textarea'?'textarea':'input');l.textContent=label;i.id='field_'+key;l.htmlFor=i.id;i.dataset.key=key;if(type!=='textarea')i.type=type;el.append(l,i);return el}\nfunction bind(){document.querySelectorAll('[data-key]').forEach(e=>{e.value=data[e.dataset.key]??'';e.oninput=()=>{data[e.dataset.key]=e.value;save()}})}\nfunction updateProgress(){document.querySelector('#progress').value=cases.filter((c,n)=>c.q.every(q=>(data['c'+n+'_'+q[0]]||'').trim())&&(!c.sandbox||data.previewSnapshot)).length}\nfunction render(){document.querySelectorAll('#tabs button').forEach((b,i)=>b.setAttribute('aria-selected',String(i===tab)));const root=document.querySelector('#content');root.replaceChildren();const box=document.createElement('section');box.className='case';root.append(box);if(tab<5){const c=cases[tab];const h=document.createElement('h2');h.textContent=c.title;const p=document.createElement('p');p.textContent=c.brief;const pre=document.createElement('pre');pre.textContent=c.evidence;box.append(h,p,pre);const tag=document.createElement('small');tag.textContent=c.points+' poin • Jelaskan proses dan bukti, bukan hanya kesimpulan.';box.append(tag);if(c.sandbox){const sub=document.createElement('div');sub.className='panel';sub.innerHTML='<h3>Sandbox CMS</h3><p>Ubah draft lalu tampilkan preview. Draft tersimpan terpisah dari preview terakhir.</p>';[['rooms','Jumlah kamar','3'],['guests','Maksimum tamu','6'],['price','Harga mulai (Rp)','1000000'],['period','Masa berlaku','Oktober 2026'],['link','Tautan booking','/bookng?villa=sim-selatan']].forEach(([k,l,v])=>{if(data['cms_'+k]===undefined)data['cms_'+k]=v;sub.append(field('cms_'+k,l,'text'))});const b=document.createElement('button');b.textContent='Simpan & lihat preview';const preview=document.createElement('div');preview.className='status';preview.id='preview';const paint=()=>{const s=data.previewSnapshot;preview.textContent=s?`PREVIEW: Villa Simulasi Selatan • ${s.rooms} kamar • ${s.guests} tamu • Rp${s.price}/malam • ${s.period} • ${s.link}`:'Belum ada preview.'};b.onclick=()=>{data.previewSnapshot=Object.fromEntries(['rooms','guests','price','period','link'].map(k=>[k,data['cms_'+k]]));paint();save()};paint();sub.append(b,preview);box.append(sub)}c.q.forEach(([k,l])=>box.append(field('c'+tab+'_'+k,l)))}else{box.innerHTML='<h2>Survei ketersediaan & ekspektasi</h2><p>Jawaban ini tidak menambah atau mengurangi skor teknis. Belum ada penawaran gaji atau jadwal resmi. HR akan memverifikasi kecocokan dan mendiskusikan ketentuan kerja.</p>';const qs=[['salary','Ekspektasi gaji bruto bulanan (Rp), rentang yang dapat dinegosiasikan, serta benefit yang diharapkan'],['employment','Pilihan hubungan kerja: full-time di kantor / hybrid / freelance. Jelaskan prioritas dan kesiapan hadir penuh di kantor Ubu Villa.'],['days','Hari yang bersedia bekerja di kantor per minggu dan nama harinya; kesiapan Sabtu/Minggu bila diperlukan serta hari istirahat yang diharapkan'],['hours','Jam masuk–pulang yang tersedia (WIB), total jam kerja yang diharapkan, serta batasan jadwal rutin'],['location','Kesiapan perjalanan/relokasi ke kantor Ubu Villa (alamat akan dikonfirmasi HR) dan kendala yang perlu didiskusikan'],['startdate','Tanggal mulai paling awal dan notice period'],['commitment','Komitmen agency/freelance/pekerjaan lain saat ini, jam yang dibutuhkan, dan rencana mencegah konflik kepentingan'],['support','Kesiapan menangani insiden di luar jam kerja dan ketentuan kompensasi/pengaturan yang diharapkan'],['verify','Hal yang ingin dikonfirmasi kepada HR (lokasi, jadwal, status kontrak, fasilitas, atau lainnya)']];qs.forEach(([k,l])=>box.append(field('survey_'+k,l)))}bind();updateProgress()}\nfor(let n=0;n<6;n++){let b=document.createElement('button');b.className='secondary';b.textContent=n<5?'Kasus '+(n+1):'Survei kerja';b.onclick=()=>{tab=n;render()};document.querySelector('#tabs').append(b)}\ndocument.querySelector('#code').value=data.code||'';document.querySelector('#name').value=data.name||'';document.querySelector('#start').onclick=()=>{const code=document.querySelector('#code').value.trim(),name=document.querySelector('#name').value.trim();if(!code||!name||!document.querySelector('#consent').checked){document.querySelector('#introError').textContent='Isi kode, nama, dan persetujuan untuk mulai.';return}data.code=code;data.name=name;data.startedAt=data.startedAt||new Date().toISOString();document.querySelector('#intro').classList.add('hidden');document.querySelector('#work').classList.remove('hidden');document.querySelector('#identity').textContent=code+' · '+name;save();render()};\nsetInterval(()=>{if(!data.startedAt)return;const seconds=Math.max(0,4500-Math.floor((Date.now()-Date.parse(data.startedAt))/1000));document.querySelector('#timer').textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');if(!seconds)document.querySelector('#timer').title='Waktu panduan berakhir; jawaban tetap dapat diunduh.'},1000);\ndocument.querySelector('#export').onclick=()=>{const incomplete=cases.some((c,n)=>c.q.some(q=>!(data['c'+n+'_'+q[0]]||'').trim())||(c.sandbox&&!data.previewSnapshot));if(incomplete&&!confirm('Ada bagian tes yang belum lengkap. Tetap unduh?'))return;const result={assessmentVersion:'1.1',exportedAt:new Date().toISOString(),elapsedMinutes:Math.round((Date.now()-Date.parse(data.startedAt))/60000),...data};const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='UbuVilla-'+data.code.replace(/[^a-z0-9_-]/gi,'_')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);document.querySelector('#saved').textContent='Salinan diunduh. Periksa status Submit final untuk memastikan hasil tersimpan di HR.'};\ndocument.querySelector('#erase').onclick=()=>{if(confirm('Hapus seluruh jawaban lokal? Unduh hasil dahulu bila dibutuhkan.')){localStorage.removeItem(KEY);location.reload()}};\nif(window.candidate){document.querySelector('#code').readOnly=true;document.querySelector('#name').readOnly=true;}\nconst submitButton=document.querySelector('#submit');\nfunction showReceipt(r){document.querySelector('#receipt').textContent='Submit final tersimpan • '+r.receipt+' • '+new Date(r.submittedAt).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB • Potongan terlambat: '+r.penalty+' poin. '+(r.emailStatus==='sent'?'Layanan email mengonfirmasi notifikasi.':'Notifikasi email dalam antrean; hasil sudah tersimpan untuk reviewer.');submitButton.disabled=true;submitButton.textContent='Sudah submit final';}\nif(data.receipt)showReceipt(data.receipt);\nsubmitButton.onclick=async()=>{const missing=cases.some((c,n)=>c.q.some(q=>!(data['c'+n+'_'+q[0]]||'').trim())||(c.sandbox&&!data.previewSnapshot));if(missing){document.querySelector('#receipt').textContent='Lengkapi semua jawaban kasus dan simpan preview CMS sebelum submit.';return}if(!confirm('Submit final kepada HR? Jawaban tidak dapat diubah setelah tersimpan. Deadline 30 Oktober 2026 pukul 21.00 WIB; terlambat dipotong 5 poin per 24 jam yang sudah dimulai, maksimal 20.'))return;submitButton.disabled=true;data.submissionId=data.submissionId||crypto.randomUUID();save();try{const r=await fetch('/ubu-maker-to-be/submit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({submissionId:data.submissionId,result:data})});const x=await r.json();if(!r.ok)throw Error(x.error||'Submit gagal. Coba lagi.');data.receipt=x;save();showReceipt(x)}catch(e){document.querySelector('#receipt').textContent=e.message;submitButton.disabled=false}};\n";
const enc = new TextEncoder();
const attempts = new Map();
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
async function mac(value, secret) {
  const k = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    {name: 'HMAC', hash: 'SHA-256'},
    false,
    ['sign'],
  );
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(value)));
}
async function hash(password, salt) {
  const k = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  return hex(
    await crypto.subtle.deriveBits(
      {name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000},
      k,
      256,
    ),
  );
}
function equal(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
const login = (error = '') =>
  `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Masuk | Ubu Villa Assessment</title><style>body{margin:0;background:#f6f4ed;color:#173e36;font:16px/1.6 system-ui}main{max-width:440px;margin:10vh auto;padding:30px}h1{font:42px Georgia}form{background:white;padding:28px;border:1px solid #dce2db;border-radius:14px}label{display:block;margin-top:15px}input,button{box-sizing:border-box;width:100%;padding:12px;font:inherit;border:1px solid #b8c7ba;border-radius:6px}button{background:#173e36;color:white;margin-top:24px;cursor:pointer}small{color:#62736a}</style><script src="/ubu-maker-to-be/password-toggle.js" defer></script><main><small>UBU VILLA / HOSPITALITY</small><h1>Selamat datang.</h1><p>Simulasi Web Administrator</p><form method="post" action="/ubu-maker-to-be/login"><label>Kode kandidat</label><input name="code" autocomplete="username" required maxlength="20" placeholder="UV01"><label>Password</label><input name="password" type="password" autocomplete="current-password" required maxlength="100"><button>Masuk</button><p role="alert">${error}</p><small>Gunakan akun dari HR. Sesi berlaku 8 jam. Jangan membagikan password. Draft tersimpan di perangkat. Gunakan Submit final untuk menyimpan hasil ke HR; receipt menjadi bukti penerimaan.</small></form></main></html>`;
function response(body, status = 200, type = 'text/html; charset=utf-8', extra = {}) {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Robots-Tag': 'noindex, nofollow',
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      ...extra,
    },
  });
}
function redirect(cookie) {
  return response('', 303, 'text/plain', {
    Location: '/ubu-maker-to-be',
    ...(cookie ? {'Set-Cookie': cookie} : {}),
  });
}
const handler = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!env.CANDIDATE_ACCOUNTS || !env.SESSION_SECRET)
      return response('Tes belum dibuka. Silakan hubungi HR.', 503);
    if (url.pathname === '/password-toggle.js')
      return response(
        "document.addEventListener('click',e=>{const b=e.target.closest('[data-show-password]');if(!b)return;const input=b.previousElementSibling;input.type=input.type==='password'?'text':'password';b.textContent=input.type==='password'?'Lihat password':'Sembunyikan password';});const attachPasswordToggles=()=>{document.querySelectorAll('input[type=password]').forEach(i=>{if(i.dataset.toggleReady)return;i.dataset.toggleReady='1';const b=document.createElement('button');b.type='button';b.className='secondary';b.dataset.showPassword='1';b.textContent='Lihat password';i.after(b);});};new MutationObserver(attachPasswordToggles).observe(document.documentElement,{childList:true,subtree:true});attachPasswordToggles();",
        200,
        'application/javascript',
      );
    let accounts;
    try {
      accounts = JSON.parse(env.CANDIDATE_ACCOUNTS).map(a => ({
        ...a,
        code: a.code.replace('-', ''),
      }));
    } catch {
      return response('Konfigurasi belum tersedia.', 503);
    }
    if (Date.now() > Date.parse(env.ASSESSMENT_CLOSES_AT))
      return response('Periode tes telah berakhir. Hubungi HR untuk penjadwalan.', 403);
    const cookie = (request.headers.get('Cookie') || '')
      .split(';')
      .map(s => s.trim())
      .find(s => s.startsWith('uvsession='))
      ?.slice(10);
    let account = null;
    if (cookie) {
      try {
        const [code, expires, sig] = cookie.split('.');
        if (
          Number(expires) > Date.now() &&
          equal(sig, await mac(code + '.' + expires, env.SESSION_SECRET))
        )
          account = accounts.find(a => a.code === code);
      } catch {}
    }
    if (request.method === 'POST') {
      if (
        request.headers.get('Origin') !== 'https://ubu.team' &&
        request.headers.get('Origin') !== url.origin
      )
        return response('Permintaan tidak diizinkan.', 403);
      if (url.pathname === '/submit') {
        const j = (v, s = 200) => response(JSON.stringify(v), s, 'application/json');
        if (!account) return j({error: 'Sesi berakhir. Login lagi sebelum submit.'}, 401);
        if (account.demo)
          return j({
            demo: true,
            receipt: 'DEMO',
            submittedAt: new Date().toISOString(),
            penalty: 0,
          });
        if (!env.RECRUITMENT_BRIDGE_SECRET)
          return j({error: 'Submit belum aktif. Hubungi HR.'}, 503);
        if (Number(request.headers.get('Content-Length') || 0) > 110000)
          return j({error: 'Jawaban terlalu besar.'}, 413);
        let b;
        try {
          const text = await request.text();
          if (new TextEncoder().encode(text).length > 110000)
            return j({error: 'Jawaban terlalu besar.'}, 413);
          b = JSON.parse(text);
        } catch {
          return j({error: 'Data tidak valid.'}, 400);
        }
        const payload = JSON.stringify({
          action: 'submit',
          timestamp: Date.now(),
          submissionId: b.submissionId,
          code: account.code.replace('UV', 'UV-'),
          result: b.result,
        });
        try {
          const r = await fetch('https://ubu.team/api/recruitment/receive', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Ubu-Signature': await mac(payload, env.RECRUITMENT_BRIDGE_SECRET),
            },
            body: payload,
            signal: AbortSignal.timeout(45000),
          });
          const result = await r.json();
          return j(result, r.status);
        } catch {
          return j(
            {
              error:
                'Belum menerima konfirmasi server. Jawaban tetap lokal; coba submit kembali dengan akun yang sama. Jika server sudah menyimpan, receipt yang sama dikembalikan.',
            },
            503,
          );
        }
      }
      if (url.pathname === '/logout')
        return redirect(
          'uvsession=; Path=/ubu-maker-to-be; HttpOnly; Secure; SameSite=Strict; Max-Age=0',
        );
      if (url.pathname !== '/login') return response('Tidak ditemukan', 404);
      if (Number(request.headers.get('Content-Length') || 0) > 2048)
        return response('Permintaan terlalu besar', 413);
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const now = Date.now();
      let a = attempts.get(ip);
      if (!a || now - a.time > 900000) {
        a = {time: now, count: 0};
        attempts.set(ip, a);
      }
      if (a.count >= 10)
        return response(login('Terlalu banyak percobaan. Coba lagi dalam 15 menit.'), 429);
      a.count++;
      if (attempts.size > 10000)
        for (const [k, v] of attempts) if (now - v.time > 900000) attempts.delete(k);
      let f;
      try {
        f = await request.formData();
      } catch {
        return response(login('Data login tidak valid.'), 400);
      }
      const code = String(f.get('code') || '')
        .trim()
        .toUpperCase()
        .replace('-', '');
      const password = String(f.get('password') || '');
      const found = accounts.find(x => x.code === code);
      const digest = await hash(password, found?.salt || 'invalid-account-salt');
      if (!found || !equal(digest, found.hash))
        return response(login('Kode atau password tidak sesuai.'), 401);
      attempts.delete(ip);
      const expires = Date.now() + 8 * 60 * 60 * 1000;
      const value = code + '.' + expires;
      return redirect(
        'uvsession=' +
          value +
          '.' +
          (await mac(value, env.SESSION_SECRET)) +
          '; Path=/ubu-maker-to-be; HttpOnly; Secure; SameSite=Strict; Max-Age=28800',
      );
    }
    if (request.method !== 'GET') return response('Metode tidak didukung', 405);
    if (!account) return response(login(), url.pathname === '/' ? 200 : 401);
    if (url.pathname === '/identity.js')
      return response(
        'window.candidate=' +
          JSON.stringify({code: account.code, name: account.name, demo: !!account.demo}) +
          ';',
        200,
        'application/javascript',
      );
    if (url.pathname === '/app.js')
      return response(account.demo ? demoApp() : APP, 200, 'application/javascript');
    if (url.pathname !== '/') return response('Tidak ditemukan', 404);
    return response(
      (account.demo ? demoHtml() : HTML).replace(
        '<section id="intro"',
        `<form action="/ubu-maker-to-be/logout" method="post"><button class="secondary">Keluar dari akun</button></form><section id="intro"`,
      ),
    );
  },
};

export async function candidateAssessment(req, env) {
  const u = new URL(req.url);
  u.pathname = u.pathname.slice('/ubu-maker-to-be'.length) || '/';
  return handler.fetch(new Request(u, req), env);
}

function demoHtml() {
  return HTML.replace(
    '<main>',
    '<main><div class="status"><b>MODE DEMO HR & MANAGEMENT</b><br>Semua kasus dapat dicoba. Jawaban hanya tersimpan di browser ini, tidak dinilai, tidak dilaporkan, dan tidak masuk perbandingan kandidat. Gunakan Hapus jawaban lokal untuk mengulang.</div>',
  )
    .replace(
      /<p class="status"><b>Deadline:[\s\S]*?<\/p>/,
      '<p class="status">Mode latihan: tidak ada skor atau potongan keterlambatan.</p>',
    )
    .replace(
      'Hasil dinilai manual oleh HR dan reviewer teknis. Tidak ada keputusan hiring otomatis.',
      'Demo tidak dinilai dan tidak digunakan untuk keputusan rekrutmen.',
    )
    .replace(
      'Saat submit, hasil dikirim ke database rekrutmen Ubu dan notifikasi untuk empat reviewer yang ditunjuk. Draft belum tersimpan di server.',
      'Tombol Selesaikan demo hanya mensimulasikan submit. Tidak ada pengiriman jawaban ke HR.',
    )
    .replace(
      'Saya memahami hasil digunakan untuk evaluasi rekrutmen dan dibagikan kepada Vestika, Deany, Kunto, dan Nandar untuk penilaian.',
      'Saya memahami ini adalah latihan tanpa penilaian atau pelaporan.',
    )
    .replace('Submit final ke HR', 'Selesaikan demo')
    .replace(
      'Submit final menyimpan hasil di server; periksa nomor receipt sebagai bukti.',
      'Demo tidak menyimpan hasil di server.',
    );
}
function demoApp() {
  return APP.replace(
    /function showReceipt\(r\)\{[\s\S]*?\nif\(data.receipt\)/,
    "function showReceipt(r){document.querySelector('#receipt').textContent='Demo selesai. Jawaban tidak dinilai, tidak dilaporkan, dan tidak masuk perbandingan kandidat.';submitButton.disabled=true;submitButton.textContent='Demo selesai';}\nif(data.receipt)",
  )
    .replace(
      'Submit final kepada HR? Jawaban tidak dapat diubah setelah tersimpan. Deadline 30 Oktober 2026 pukul 21.00 WIB; terlambat dipotong 5 poin per 24 jam yang sudah dimulai, maksimal 20.',
      'Selesaikan latihan? Jawaban tidak dikirim ke HR dan tidak dinilai. Anda dapat menghapus jawaban lokal untuk mengulang.',
    )
    .replace(
      'body:JSON.stringify({submissionId:data.submissionId,result:data})',
      'body:JSON.stringify({demo:true})',
    );
}
