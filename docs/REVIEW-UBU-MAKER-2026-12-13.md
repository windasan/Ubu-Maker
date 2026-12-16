# Review Ubu Maker / Ubu Team

Tanggal: **13 Desember 2026, Asia/Bangkok**. Sumber: checkout development pada HEAD `22d3968`, termasuk perubahan lokal yang sudah ada sebelum review. Baseline repository berasal dari Sites v90; ini bukan pemeriksaan langsung terhadap deployment produksi.

## 1. Kesimpulan utama

Ubu Maker sudah menjadi aplikasi operasional dengan cakupan luas: akun karyawan, onboarding, data HR, Daily Report, struktur organisasi, rekrutmen, pembelajaran, keputusan Chief, studio kreatif, dan maintenance. Situs publik katalog villa berada dalam aplikasi yang sama.

Struktur sumber **sudah lebih rapi, tetapi belum selesai menjadi aplikasi Next.js dengan halaman React dan routing per fitur**. Yang sudah selesai adalah formatting dan pemisahan sumber frontend dari `public/`. Runtime masih Vinext/Vite di Cloudflare Workers, halaman masih disajikan sebagai HTML, dan antarmuka utama dibangun lewat JavaScript serta manipulasi DOM.

Prioritas terdekat adalah keamanan onboarding, validasi identitas pada pemulihan pemilik, pembaruan dependensi, dan baseline pengujian. Menambah folder atau mengganti nama file saja belum menyelesaikan masalah tersebut.

| Area | Penilaian berdasarkan bukti |
| --- | --- |
| Fitur | Luas dan banyak alur sudah memiliki pengujian integrasi; sebagian modul lama sudah menjadi arsip |
| Arsitektur | Lapisan utama terlihat, tetapi handler, SQL, izin, dan inisialisasi database masih bercampur |
| Struktur file | Formatting dan pemisahan frontend selesai; pemecahan API, domain, dan halaman React belum selesai |
| UI/UX | Navigasi berbasis tugas dan onboarding bertahap sudah ada; URL internal, beban awal, dan konsistensi masih perlu diperbaiki |
| Keamanan | Banyak kontrol dasar tersedia; terdapat dua jalur autentikasi yang harus diprioritaskan dan advisory dependensi kritis |
| Kesiapan perubahan besar | Build lulus, tetapi typecheck, lint, dan tujuh skrip pengujian belum lulus |

## 2. Cakupan dan batas pemeriksaan

Dilakukan: pembacaan kode dan riwayat Git, inventarisasi tabel/sumber katalog, build lokal, pengujian hasil build, 18 skrip pengujian, typecheck, lint, audit dependensi, serta probe akses dengan D1/R2 sintetis melalui Miniflare.

Tidak dilakukan: pengujian penetrasi produksi, pembacaan data karyawan produksi, perubahan akun nyata, pengiriman email nyata, deployment, pengukuran Lighthouse, atau pemeriksaan visual interaktif pada perangkat. Temuan UI/UX di bawah berasal dari kode HTML/CSS/JavaScript; kontras, ukuran sentuh aktual, dan pengalaman pembaca layar masih memerlukan pengujian browser.

Lingkungan validasi: Node.js `26.4.0`, pnpm `11.25.0`. Hasil ini belum menjadi bukti kompatibilitas seluruh versi Node yang diizinkan `engines`.

## 3. Arsitektur yang berjalan sekarang

```mermaid
flowchart TD
    Browser[Browser / PWA] --> Frontend[HTML + JavaScript biasa]
    Frontend --> PublicRoute[app catch-all: halaman publik / ubu-maker]
    Frontend --> ApiRoute[app/api catch-all]
    PublicRoute --> Html[public-pages.json / maker.html]
    ApiRoute --> Router[lib/ubu-api.ts]
    Router --> Domain[Modul reports, HR, hiring, onboarding, dll.]
    Domain --> D1[Cloudflare D1]
    Domain --> R2[Cloudflare R2: berkas privat]
    Router --> AppsScript[Google Apps Script: email bertanda tangan]
    Router --> AI[OpenAI: concierge katalog publik]
```

Fakta penting:

- `pnpm dev` dan `pnpm build` memanggil `scripts/run-framework.mjs`, yang memilih Vinext/Vite. `pnpm start` menjalankan Wrangler lokal. Memiliki dependensi `next` dan `next.config.ts` belum membuktikan runtime native Next.js.
- `app/[[...path]]/route.ts` mengembalikan HTML dari `lib/public-pages.json` atau `public/maker.html`. Portal tidak dirender sebagai pohon komponen React melalui `page.tsx`.
- `app/api/[...path]/route.ts` meneruskan GET/POST ke satu dispatcher `lib/ubu-api.ts`, kemudian ke modul domain.
- Modul domain banyak memakai SQL D1 langsung. `db/index.ts` menyediakan pembungkus Drizzle, tetapi tidak ditemukan impor pembungkus tersebut pada jalur aplikasi yang diperiksa.
- `build/frontend-assets-plugin.ts` menyajikan sumber di `components/` pada URL aset lama seperti `/maker.js` dan `/maker.css`. Ini jembatan kompatibilitas yang perlu dipertahankan selama migrasi bertahap.
- Inventaris sumber menemukan **48 nama tabel**: 23 tercakup skema/migrasi dan 25 dibuat pada runtime. Angka ini bukan hasil menghitung tabel pada database produksi.

Vinext sendiri mendukung pola App Router dan bukan alasan otomatis untuk mengganti hosting. Dokumentasi Cloudflare saat review menjelaskan Vinext sebagai implementasi permukaan API Next.js di atas Vite, dengan status beta dan kebutuhan memeriksa kompatibilitas. Pisahkan keputusan **merapikan konvensi aplikasi** dari keputusan **mengganti runtime**. [Dokumentasi Cloudflare](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/).

Bukti: [runner](../scripts/run-framework.mjs), [route halaman](../app/[[...path]]/route.ts), [route API](../app/api/[...path]/route.ts), [dispatcher](../lib/ubu-api.ts), [plugin aset](../build/frontend-assets-plugin.ts), [skema](../db/schema.ts).

## 4. Review fitur

| Kelompok | Yang tersedia dalam kode | Evaluasi |
| --- | --- | --- |
| Akun dan onboarding | Employee ID, login, undangan email/WhatsApp, ganti password, konfirmasi profil, logout, recovery | Alur bertahap sudah ada; login password sementara harus diperbaiki, lihat S1 |
| Profil pribadi | Identitas, keluarga, KTP, foto, rekaman, tanda tangan, unlock, verifikasi HR | Pemeriksaan akses dan versi tersedia; tanggal lahir hanya penghalang tambahan, bukan MFA |
| Daily Report | Draft, kirim, revisi, acknowledgement supervisor, persetujuan HR, foto, histori, KPI | Pengujian reports lulus; nama status penyimpanan historis berbeda dari istilah bisnis |
| Organisasi | Departemen, level, kategori pegawai, supervisor, scope tim, akses tambahan | Konsep lebih matang dari role tunggal; aturan capability masih tersebar dan sebagian mengunci identitas tertentu |
| HR Desk | Roster, proposal perubahan, persetujuan, arsip/deaktivasi, histori, notifikasi | Pengujian integrasi lulus; perlu menyatukan definisi izin lintas modul |
| Hiring / Ubu Maker to Be | Posisi, kandidat, CV PDF privat, ekstraksi lokal, stage, pengajuan ke manajemen, keputusan | Ada pemeriksaan manusia dan batas file; jangan disamakan dengan arsip seleksi Web Administrator lama |
| Pembelajaran | Elevate / My Bite, pembacaan, entri, kuis, survei | Fitur tersedia; sejumlah endpoint/test lama tidak lagi sesuai kontrak aktif |
| Operasional | Agenda Chief, Studio Kreatif, maintenance, review owner, status kepegawaian, kartu pegawai | Luas; setiap modul membutuhkan dokumentasi pemilik proses dan matriks akses |
| Situs publik | Katalog/detail villa, blog, concierge, tautan WhatsApp, SEO, PWA | Build memverifikasi halaman utama; belum ada skor performa/SEO lapangan |
| Email | Apps Script, HMAC, timestamp, nonce, batas tujuan dan pengirim | Implementasi tersedia; deployment dan delivery nyata belum diverifikasi dalam review ini |

Katalog saat ini memiliki **30 entri** di sumber server dan frontend; ID dan nilai field yang sama pada kedua sumber cocok saat diperiksa. Belum ada drift yang ditemukan pada perbandingan tersebut. Namun, pemeliharaan salinan terpisah tetap berisiko tanpa generator dan pemeriksaan otomatis. README masih menyebut 28 entri.

Notifikasi di dalam aplikasi tidak sama dengan email atau OS push yang sudah terkirim. Endpoint subscription dan kode push tidak cukup untuk membuktikan pengiriman terjadwal aktif.

## 5. Keamanan akses: yang sudah baik

- Session memakai token acak; digest disimpan di database. Cookie login memiliki `HttpOnly`, `Secure`, `SameSite=Strict`, dan TTL.
- POST utama menolak Origin yang berbeda. Bridge rekrutmen memakai jalur autentikasi terpisah melalui signature.
- Password memakai PBKDF2 dengan salt; tidak disimpan sebagai teks biasa pada tabel akun.
- Recovery memakai token acak yang disimpan sebagai hash, memiliki kedaluwarsa 30 menit, dikonsumsi sekali, dan mencabut sesi lama setelah selesai.
- Token email berada di fragment, kemudian dihapus dari URL oleh frontend. Password tidak berubah hanya karena permintaan lupa password dikirim.
- Email recovery diarahkan ke email anggota yang terdaftar, CC `ubuvilla.hrd@gmail.com` dan `ubu.maker@gmail.com`; Apps Script memeriksa akun pengirim `ubu.maker@gmail.com`.
- Respons privat umumnya memakai `no-store`; media diperiksa di server. Service worker hanya meng-cache offline page dan ikon, serta melewati API/portal.
- Validasi unggahan memeriksa ukuran dan signature awal file; CV dikirim sebagai attachment setelah pemeriksaan akses.
- Ada audit trail, version guard, larangan persetujuan laporan sendiri, pembatasan scope laporan, dan pencabutan sesi pada sejumlah perubahan sensitif.

Probe tambahan mengonfirmasi **401** tanpa sesi untuk delapan endpoint: team, employees, reports/list, hr-desk/state, hiring/state, profile/view, media/review/photo, dan preview/hr/me. Ini sampel jalur akses, bukan pembuktian seluruh endpoint aman.

## 6. Temuan keamanan dan urutan prioritas

### S1 — Tinggi: login biasa melewati token undangan

**Bukti terkonfirmasi pada database sintetis.** `onboarding/first-login` mewajibkan token dan password sementara. Namun, `login` di `lib/ubu-api.ts` menerima `invite_hash` sebagai password saat onboarding masih berlangsung, tanpa meminta `invite_token`.

Hasil probe dengan akun undangan sintetis dan tanpa token:

| Jalur | Hasil |
| --- | --- |
| `POST /api/onboarding/first-login` | 401, tidak menerbitkan sesi |
| `POST /api/login` | 200, menerbitkan sesi sementara |

Generator `recoveryPassword()` mempunyai 10 kata dan daftar angka tetap, sehingga hanya menghasilkan **54 kemungkinan password**. Fungsi yang sama dipakai untuk password undangan. Pembatas login saat ini berbasis IP; tidak terlihat batas kegagalan per akun pada jalur tersebut. Kombinasi ini memperkecil upaya menebak password undangan selama masa berlakunya.

**Perbaikan:** semua login dengan kredensial sementara wajib melalui pembuktian token undangan. Pertahankan format delapan karakter sesuai aturan proyek, tetapi jangan jadikan password tersebut satu-satunya bukti kepemilikan. Tambahkan pembatas per akun dan IP, masa berlaku singkat, serta pengujian negatif agar `login` tidak melewati validasi token. Hindari penguncian permanen yang dapat disalahgunakan untuk memblokir karyawan.

Bukti: [login](../lib/ubu-api.ts), sekitar baris 739; [validasi first login](../lib/employee-onboarding.ts), sekitar baris 261; [generator](../lib/team-automation.ts), baris 25.

### S2 — Tinggi; menjadi kritis bila jalur origin terbuka: reset pemilik mempercayai header

`owner/reset` menerima identitas dari `oai-authenticated-user-id` dan email tertentu. Handler tidak memvalidasi assertion bertanda tangan atau meminta sesi Ubu Maker; nilai ID hanya diperiksa keberadaannya.

Probe ke handler langsung dengan database sintetis menunjukkan:

- Tanpa header identitas: 403.
- Origin berbeda dengan header palsu: 403.
- Origin sama dengan header identitas palsu, tanpa sesi: **200 dan password akun pemilik sintetis berubah**.

Middleware development menghapus header identitas dari klien. Repository tidak membuktikan bahwa seluruh jalur deployment/origin produksi selalu melewati komponen tepercaya yang melakukan hal serupa. Karena itu, hasil ini membuktikan kelemahan pada batas kepercayaan handler, **belum membuktikan pengambilalihan akun pada domain produksi**.

**Perbaikan:** gunakan identitas yang diverifikasi secara kriptografis atau konteks server yang tidak dapat dipasok klien, batasi akses langsung ke origin, dan lakukan autentikasi ulang yang sesuai untuk reset pemilik. Catat audit tindakan dan periksa pencabutan token pemulihan lain. Uji jalur baru sebelum memigrasikan runtime.

Bukti: [owner reset](../lib/ubu-api.ts), baris 954; [middleware development](../build/sites-vite-plugin.ts), baris 49; [Worker](../build/sites-worker.ts).

### S3 — Prioritas tinggi: dependensi dengan advisory kritis

`pnpm audit --json` menghasilkan **98 advisory: 5 critical, 38 high, 44 moderate, 11 low**. Ini laporan kecocokan paket/versi, bukan jumlah celah yang sudah terbukti dapat dieksploitasi dalam aplikasi.

Lima advisory kritis mencakup tiga pada `next`, satu pada `react-server-dom-webpack`, dan satu pada `cross-spawn`. Versi yang ditemukan antara lain Next `16.3.4`, RSC `19.2.6`, dan cross-spawn `7.0.6`.

Advisory RSC melaporkan RCE pada versi terdampak; next/og juga memiliki advisory RCE; cross-spawn relevan untuk proses Windows yang memanggil batch dengan input tidak tepercaya. [Advisory RSC](https://github.com/advisories/GHSA-xqc2-xf4c-x3h3), [advisory next/og](https://github.com/advisories/GHSA-vcvr-r3jv-pc5j), [advisory cross-spawn](https://github.com/advisories/GHSA-ghv9-86vm-4v8m).

**Perbaikan:** pilih rilis yang sudah menutup seluruh advisory yang relevan dan kompatibel dengan Vinext, selaraskan paket React/RSC/framework, perbarui lockfile, lalu uji ulang. Petakan apakah fitur seperti ImageResponse, image optimization, cache functions, atau RSC decoding benar-benar terjangkau. Label `devDependency` tidak otomatis menghilangkan risiko karena Vinext dan plugin RSC ikut membangun runtime aplikasi. Jangan menjalankan upgrade paksa tanpa pemeriksaan kompatibilitas.

### S4 — Sedang: kebijakan permission tersebar

Ada beberapa lapisan: role akun, departemen, level organisasi, kategori pegawai, supervisor, grant scope, dan daftar Employee ID. `hr-access.ts`, `private-profile.ts`, `report-api.ts`, serta modul lain memiliki helper izin sendiri. Contohnya, normalisasi HR/HR & GA tidak seragam pada seluruh helper.

Ini bukan bukti bahwa seluruh akses saat ini salah; risiko muncul ketika pegawai pindah jabatan atau aturan satu modul diperbarui tanpa modul lain.

**Perbaikan:** satukan capability seperti `hr.people.propose`, `hr.people.approve`, `reports.read.team`, `reports.hr.approve`, dan `accounts.reset`. Evaluasi capability bersama scope objek di server dan pertahankan aturan existing saat ekstraksi pertama. Prinsipnya menolak akses secara default serta memvalidasi setiap request. [OWASP Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).

### S5 — Sedang: unlock tanggal lahir dan strategi hash perlu ditinjau

Unlock profil memakai enam digit tanggal lahir, dibatasi enam percobaan per 15 menit dan berlaku lima menit. Ini penghalang tambahan di atas sesi; tanggal lahir bukan faktor rahasia yang kuat. Untuk KTP, tanda tangan, ekspor profil, dan tindakan administratif, pertimbangkan autentikasi ulang dengan password atau faktor yang lebih kuat.

PBKDF2 saat ini memakai 100.000 iterasi SHA-256, sementara rekomendasi OWASP untuk PBKDF2-HMAC-SHA256 adalah 600.000. Perubahan harus mempertimbangkan batas dan biaya runtime Workers; **jangan sekadar menaikkan konstanta**, karena workerd memiliki batas PBKDF2 yang perlu diverifikasi pada runtime target. Gunakan format hash berversi dan strategi migrasi setelah autentikasi berhasil, atau layanan autentikasi yang sesuai bila diperlukan. [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [pembahasan batas workerd](https://github.com/cloudflare/workerd/issues/1346).

### S6 — Sedang: hardening browser dan operasi belum lengkap

Header halaman yang diperiksa belum menetapkan CSP atau kebijakan anti-framing. Frontend banyak menggunakan `innerHTML`; helper escaping tersedia, tetapi tetap perlu pemeriksaan per sink sebelum menyatakan bebas XSS. Mulai CSP dalam mode report-only, lalu sesuaikan skrip dan aset sebelum enforcement.

Catch API mengembalikan pesan generik untuk error internal, yang membantu membatasi kebocoran, tetapi belum memberi request ID atau telemetri terstruktur untuk diagnosis. Tambahkan observabilitas tanpa password, token, identitas sensitif, atau isi KTP. Retensi sesi, rate-limit rows, audit HR, dan berkas privat perlu kebijakan eksplisit; otomasi pembersihan yang dipilih harus tetap melalui Apps Script milik akun yang ditetapkan proyek.

## 7. Matriks akses yang perlu menjadi kontrak pengujian

Ini ringkasan pola yang tampak dalam kode, bukan daftar lengkap semua exception identitas.

| Pelaku | Scope yang diharapkan | Pembatas penting |
| --- | --- | --- |
| Pengunjung | Katalog, halaman publik, concierge, login/recovery request | Tidak mendapat data pegawai atau dokumen HR |
| Pegawai belum selesai onboarding | Ganti password dan konfirmasi data sendiri | Fitur staf lain diblokir sampai gate selesai |
| Pegawai aktif | Profil dan laporan sendiri, workspace sesuai penugasan | Draft orang lain dan lintas divisi tidak otomatis terbuka |
| Supervisor | Tim/lingkup yang ditugaskan, acknowledgement laporan | Tidak menyetujui laporan sendiri |
| Manager / GM | Scope tim termasuk turunan yang ditugaskan | Tidak otomatis mendapat seluruh divisi |
| HR team | Roster/metadata dan proposal perubahan sesuai izin | Bukan akses blanket ke profil privat atau approval akhir |
| HR supervisor | Approval perubahan HR dan laporan sesuai kebijakan | Unlock/re-auth dan audit tetap berlaku |
| Chief | Ringkasan dan keputusan yang diizinkan | Tidak sama dengan role teknis super admin |
| Super admin / owner | Pengaturan akses dan alat administrasi | Tindakan sensitif perlu validasi identitas yang kuat |
| Demo / preview | Data simulasi atau pembacaan yang diizinkan | Harus dibedakan jelas dari write operasional |

Setiap kontrak perlu diuji dengan objek sendiri, anggota tim, divisi lain, objek tidak ada, akun nonaktif, dan status onboarding belum selesai. Ekspor, attachment, dan endpoint foto harus mengikuti scope yang sama dengan data induknya.

## 8. Review UI/UX

**Yang sudah baik:** navigasi utama Beranda, Tugas, Ruang Kerja, Notifikasi, dan My Profile; pengelompokan alat berdasarkan fungsi; onboarding dua tahap; label form dan autocomplete; status loading/error; pencegahan submit ganda pada sejumlah alur; CSS responsif; dukungan install PWA. Penghapusan token dari fragment setelah dibaca juga membantu privasi.

| Temuan | Implikasi | Arah perbaikan |
| --- | --- | --- |
| Subhalaman Maker disimpan sebagai state DOM, tanpa URL per view | Refresh dan Back/Forward belum merepresentasikan posisi kerja | Buat route fitur dan layout bersama; pertahankan jalur undangan/recovery lama |
| Login biasa dan verifikasi pertama terlihat sebagai dua pintu | Pegawai dapat bingung memilih alur; saat ini juga membuka S1 | Satukan alur berdasarkan status akun dan token undangan |
| `maker.html` memuat 25 script, sekitar 379.266 byte sumber JS mentah, bahkan sebelum login | Transfer, parsing, dan koordinasi global bertambah | Muat modul sesuai halaman/capability; jangan menganggap pemisahan file otomatis memberi code splitting |
| UI dibangun ulang dengan `innerHTML` dan fungsi global | Fokus, state form, error handling, dan lifecycle lebih sulit dikendalikan | Migrasikan per fitur ke komponen React dengan state dan cleanup yang jelas |
| Banyak tabel dan alat administratif | Perlu validasi kenyamanan layar kecil | Uji tabel panjang, filter, aksi utama, scrolling, dan target sentuh pada 360/390 px |
| Label akun/navigasi campuran Indonesia dan Inggris | Istilah tidak sepenuhnya konsisten | Tetapkan istilah seperti Akun/Profil Saya dan status laporan yang sama di semua layar |
| Error state tersedia tetapi belum memakai boundary/page convention | Pemulihan gagal dan halaman tidak ditemukan kurang terarah | Sediakan 401/403/404, loading, retry, dan expired-session UX yang konsisten |
| Public route memakai path canonical dan hash navigation | Ada dua representasi URL untuk pengalaman yang sama | Selaraskan URL client/server tanpa merusak path SEO existing |

Angka 379 KB adalah jumlah ukuran file sumber dari script tag Maker; bukan ukuran transfer terkompresi atau hasil pengukuran browser. Budget publik yang teruji sekitar **79 KB gzip**, juga bukan total download halaman termasuk gambar dan bukan skor Core Web Vitals.

Pengujian UI berikutnya harus mencakup keyboard, urutan fokus setelah navigasi, pembaca layar, zoom 200%, kontras, sesi kedaluwarsa, koneksi putus, unggahan gagal, dan draft yang belum disimpan. Keberadaan atribut ARIA dalam kode belum membuktikan aksesibilitas selesai.

## 9. Struktur file: sebelum, sekarang, dan target

### Sebelum refactor sumber frontend

Riwayat commit memperlihatkan logika browser dan stylesheet berada bersama aset di `public/`:

```text
public/
  maker.js, reports.js, hr-desk.js, hiring.js, ...
  app.js, catalog.js, chat.js, ...
  maker.css, style.css, upgrade.css, ...
  maker.html, icons/, assets/, sw.js, ...
lib/
  ubu-api.ts, report-api.ts, modul domain, JSON data
app/
  [[...path]]/route.ts
  api/[...path]/route.ts
```

Masalah utamanya adalah campuran tanggung jawab, file besar, salinan data, dan dependensi antar-global yang tidak eksplisit. JavaScript di `public/` sendiri bukan pelanggaran Next.js: aset JavaScript statis boleh berada di sana. Tujuan perapian adalah batas tanggung jawab dan keterawatan.

### Yang benar-benar sudah berubah

- Commit `08bbd00`: formatting dengan Prettier.
- Commit `308d851`: pemisahan sumber frontend ke `components/public`, `components/maker`, dan `components/styles`; plugin aset mempertahankan URL lama.
- Commit `22d3968`: formatting sumber first-party yang tersisa.
- Pengujian build mengonfirmasi aset utama tetap tersedia dan identik dengan sumber setelah pemindahan.
- Working tree sudah memiliki panduan dan alat database lokal sebelum review ini. Keberadaan alat tersebut membantu eksplorasi, tetapi tidak membuktikan skema lokal sama persis dengan produksi.

```text
app/                  # dua catch-all handler dan layout dasar
components/
  maker/              # sumber JS portal, masih vanilla
  public/             # sumber JS situs publik, masih vanilla
  styles/             # CSS portal dan publik
  ui/                 # 61 TSX UI primitives, belum dipakai halaman utama
lib/                  # dispatcher, domain, SQL, aturan akses, data JSON
db/                   # skema Drizzle dan pembungkus DB
drizzle/              # migrasi, belum mencakup 25 tabel runtime
public/               # aset, HTML, service worker, vendor, Apps Script
build/                # sumber plugin dan Worker, bukan sekadar output
scripts/              # persiapan publik, runtime, tooling database
tests/                # skrip integrasi manual
docs/                 # panduan dan rencana
```

Nama folder `components/maker` belum berarti isinya komponen React. Ada 61 file TSX di `components/ui`, tetapi tidak ditemukan pemakaiannya dari halaman utama/JS frontend yang diperiksa. Jika tujuan berikutnya React, inventaris dan gunakan komponen yang dibutuhkan; jangan langsung menghapus React/Next hanya karena UI saat ini masih vanilla.

### Target yang sesuai pola Next.js App Router

Ini rancangan, **belum diterapkan**:

```text
app/
  layout.tsx
  globals.css
  (public)/
    page.tsx
    villas/page.tsx
    ubuvilla/[id]/page.tsx
    burujvilla/[id]/page.tsx
    about/page.tsx
    blog/page.tsx
    blog/[slug]/page.tsx
  ubu-maker/
    (auth)/login/page.tsx
    (protected)/
      layout.tsx
      page.tsx
      reports/page.tsx
      workspace/page.tsx
      notifications/page.tsx
      profile/page.tsx
      hr/page.tsx
  api/
    auth/login/route.ts
    auth/recovery/route.ts
    reports/route.ts
    reports/[id]/route.ts
    hr/people/route.ts
components/
  ui/
  layout/
features/
  onboarding/
  reports/
  hr/
  hiring/
  catalog/
lib/
  auth/               # session, re-auth, permission policy
  server/             # env dan adapter runtime privat
  validation/
db/
  schema.ts
  repositories/       # query dan persistensi
drizzle/
public/               # aset publik dan sw.js
automation/
  apps-script/        # sumber otomasi; file unduhan dapat dihasilkan saat build
scripts/
tests/
docs/
```

Konvensi framework yang bermakna adalah `page.tsx`, `layout.tsx`, `route.ts`, `loading.tsx`, `error.tsx`, dan `not-found.tsx`. Folder `features`, `repositories`, maupun `src` adalah pilihan organisasi proyek; **`src/` tidak wajib**. Catch-all API juga valid, tetapi semakin sulit diaudit ketika memuat terlalu banyak kebijakan dalam satu dispatcher. [Konvensi Next.js](https://nextjs.org/docs/app/getting-started/project-structure).

Layout privat membantu pengalaman dan pembatasan render, tetapi setiap Route Handler/Server Action tetap wajib memeriksa autentikasi serta scope objek. Jangan mengandalkan layout atau menu tersembunyi sebagai satu-satunya proteksi.

Jika target mencakup runtime native Next.js, buat perubahan terpisah: adapter D1/R2 dan identitas platform, pengganti impor Vite `?raw`, asset pipeline, serta skrip build/start perlu diuji. Tidak cukup mengganti `vinext build` menjadi `next build`.

## 10. Utang teknis dengan dampak terbesar

| Temuan terukur | Dampak |
| --- | --- |
| `lib/ubu-api.ts` 1.071 baris; `lib/report-api.ts` 1.076 baris | Dispatcher, validasi, izin, query, dan respons sulit direview terpisah |
| `components/styles/maker.css` 2.384 baris | Perubahan tampilan lebih berisiko menimpa aturan modul lain |
| 25 tabel runtime tidak ada di skema Drizzle/migrasi | Inisialisasi bergantung jalur request; database baru belum sepenuhnya terdefinisi migrasi |
| Sumber katalog JSON dan JavaScript terpisah | Saat ini cocok, tetapi ada potensi drift saat pembaruan |
| 61 UI primitives TSX belum dipakai pada UI utama | Tambahan permukaan pemeliharaan/dependensi; perlu inventaris sebelum menghapus atau mengadopsi |
| Tidak ada script `test`/`typecheck` di package.json dan workflow CI yang ditemukan | Pemeriksaan belum menjadi gerbang perubahan tunggal |
| Default lint ikut memproses `.sites-runtime` dan vendor | Banyak noise; temuan source penting sulit dibaca |
| `docs/REFACTOR-PLAN.md` masih menyebut belum dimulai | Dokumentasi progres tidak sesuai formatting dan pemindahan yang sudah terjadi |

Plan lama juga perlu diperbaiki: langkah yang mengusulkan menghapus Next/React tidak konsisten dengan langkah lain yang mengusulkan halaman TSX. Pilih arah React/App Router dengan jelas, lalu hapus hanya dependensi yang terbukti tidak dibutuhkan oleh aplikasi maupun runtime. `build/` berisi sumber plugin yang masih diperlukan dan tidak boleh diperlakukan sebagai folder output yang boleh dihapus.

## 11. Hasil validasi aktual

| Pemeriksaan | Hasil |
| --- | --- |
| `pnpm build` | Lulus, build Vinext |
| `node tests/build.mjs` | Lulus: halaman, redirect, villa inactive, header privat, aset frontend |
| Budget JS/CSS publik pada build test | 299.695 byte raw / 79.032 byte gzip; di bawah batas gzip 200.000 byte |
| 18 skrip `.mjs` selain build | 11 lulus, 7 gagal |
| `pnpm exec tsc --noEmit --incremental false` | Gagal, 91 diagnostic |
| Lint source `app lib components hooks scripts tests db` | Gagal, 391 error dan 38 warning; 385 error `no-explicit-any` |
| `pnpm lint` default | Gagal; turut memeriksa output lokal dan vendor sehingga jumlahnya tidak mewakili source saja |
| `pnpm audit --json` | 98 advisory, termasuk 5 critical |
| Probe akses sintetis | 8 endpoint privat menolak anonim; dua kelemahan autentikasi di S1/S2 terkonfirmasi |

Jika pengujian build digabungkan, hasil skrip adalah **12 lulus dari 19**, dengan tujuh gagal. Ini hitungan skrip, bukan hitungan assertion individual atau persentase coverage.

Skrip lulus: candidate-demo, chief, creative, elevate, employee-onboarding, hr-desk-hiring, organization, recruitment-email, reports, staff-groups, staff-transition, serta build.

| Skrip gagal | Titik kegagalan | Interpretasi awal |
| --- | --- | --- |
| `auth.mjs` | Baris 134, 401 vs 200 | Fixture login masih mengirim nickname, handler kini Employee ID |
| `bootstrap.mjs` | Baris 55, 401 vs 200 | Kontrak login fixture lama |
| `private-profile.mjs` | Baris 112, 403 vs 200 | Mengharapkan HR membaca profil orang lain tanpa unlock terlebih dahulu |
| `october-meeting.mjs` | Baris 98, 409 vs 403 | Modul kuis lama mengembalikan status penutupan/arsip berbeda dari ekspektasi test |
| `readiness-employment.mjs` | Baris 126, 404 vs 200 | Test mengakses `surveys/readiness-2027`; modul aktif memakai kontrak `surveys/state` dan endpoint terkait |
| `recruitment.mjs` | Baris 121, 409 vs 400 | Test ingestion lama bertabrakan dengan seleksi yang sudah ditutup/diarsipkan |
| `team-automation.mjs` | Baris 137, Email not confirmed | Fixture memakai format Employee ID lama; validator Apps Script kini meminta `U` + lima digit |

Diagnosis ini tidak berarti semua kegagalan boleh diabaikan. Perbarui pengujian sesuai keputusan bisnis yang disetujui dan pertahankan pemeriksaan negatif keamanan. Jangan melonggarkan unlock atau membuka seleksi arsip hanya untuk membuat test hijau. Pengujian yang berhenti di assertion awal juga belum memeriksa assertion berikutnya.

Typecheck mencakup satu deklarasi impor `maker.html?raw` yang hilang, masalah null/undefined, dan akses properti/tipe yang belum sesuai. Build yang lulus tidak menggantikan pemeriksaan tipe.

Log review tersimpan lokal di `work/review-20261213/`, yang diabaikan Git. Probe memakai data sintetis dan tidak mencetak password, token sesi, atau token reset.

## 12. Rencana perubahan yang disarankan

| Tahap | Perubahan | Syarat selesai |
| --- | --- | --- |
| 1. Tutup jalur autentikasi lemah | Wajib token pada login sementara; perbaiki trust boundary reset owner; triage dan update dependensi | Test negatif S1/S2 lulus di jalur deployment yang sebenarnya; tidak ada advisory kritis relevan yang belum ditangani |
| 2. Jadikan baseline dapat dipercaya | Perbarui fixture/kontrak test lama, rapikan ignore lint, perbaiki typecheck, tambah script dan CI | Satu perintah validasi menjalankan pemeriksaan source dan integrasi tanpa noise hasil build |
| 3. Satukan lapisan server | Ekstrak session/permission/validator, pisahkan service dari repository query | Aturan akses tetap sama kecuali perbaikan keamanan yang didokumentasikan; semua endpoint punya kebijakan eksplisit |
| 4. Satukan skema/data | Migrasikan 25 tabel runtime; buat satu sumber katalog dan pemeriksaan drift | Database kosong dapat dibangun lengkap dengan migrasi; perubahan tidak menghapus data historis |
| 5. Migrasi UI per fitur | Shell Maker, navigasi URL, login/onboarding, reports, lalu HR/hiring | Refresh/Back/Forward, status error, keyboard, mobile, dan akses objek teruji |
| 6. Finalisasi pola Next.js | Page/layout/loading/error/not-found, pemuatan modul per fitur, cleanup kode lama | URL publik dan undangan kompatibel; tidak ada dua implementasi aktif yang saling berbeda |
| 7. Evaluasi runtime bila diperlukan | Bandingkan Vinext dengan target native Next.js dan adapter storage/auth | Build, API, aset, identitas tepercaya, serta D1/R2 lulus di staging terpisah |

Jaga patch keamanan terpisah dari commit pemindahan file. Pertahankan baseline akses pada ekstraksi mekanis, tetapi perbaikan bypass autentikasi memang harus mengubah perilaku dan diberi test khusus.

Semua tahap tetap menggunakan binding lokal checkout ini. Tidak perlu menghubungkan ke proyek Sites produksi untuk review atau refactor awal. Semua otomasi berikutnya harus menggunakan Google Apps Script yang dimiliki dan dideploy oleh `ubu.maker@gmail.com`; jangan membuat ChatGPT scheduled task atau Cloudflare cron. Apps Script baru boleh dinyatakan aktif setelah deployment dan delivery nyata terverifikasi.

## 13. Rangkuman untuk pemangku kepentingan

Ubu Maker telah berkembang menjadi sistem kerja internal dengan fitur HR, pelaporan, organisasi, rekrutmen, dan operasional. Perapian awal berhasil memisahkan kode frontend dari aset publik dan meningkatkan keterbacaan sumber. Tahap berikutnya adalah memperbaiki dua jalur autentikasi, menangani dependensi rentan, menyatukan aturan akses dan skema database, serta memigrasikan UI secara bertahap ke halaman dan komponen App Router. Status yang tepat saat ini adalah **restrukturisasi tahap awal selesai; modernisasi aplikasi masih berjalan**.
