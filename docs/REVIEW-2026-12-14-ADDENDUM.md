# Addendum Tinjauan — 14 Desember 2026

**Pelengkap:** [REVIEW-UBU-MAKER-2026-12-13.md](REVIEW-UBU-MAKER-2026-12-13.md) · checkout `ubu-team`, branch `main`, HEAD `22d3968`
**Status:** dokumen ini **tidak menggantikan** review 13 Desember. Isinya hanya temuan yang belum tercakup di sana, atau yang di sana baru berupa satu baris tabel dan di sini sudah diukur serta diberi langkah perbaikan.

Tujuh area di bawah sudah tercakup di review 13 Desember dan **tidak diulang**: S1 login tanpa token undangan (termasuk 54 kombinasi password), S2 trust boundary `owner/reset`, S3 advisory dependensi (98 advisory, 5 critical termasuk RCE pada RSC), S4 permission tersebar, S5 unlock tanggal lahir dan iterasi PBKDF2, S6 hardening browser, matriks akses, dan struktur target App Router.

---

## Ringkasan

| # | Temuan tambahan | Status di review 13 Des | Ukuran |
|---|---|---|---|
| A | Dua skema URL: 27 halaman menunjuk canonical ke beranda | satu baris tabel UI/UX | 1 hari |
| B | Password dan token bocor lewat query string dan response API | belum ada | 1 hari |
| C | Lima area keamanan terbukti bersih (bukti negatif) | S6 menyatakan XSS belum diverifikasi | audit selesai |
| D | Reset token tidak dicabut pada dua jalur | hanya saran di S2 | 2 jam |
| E | Tidak ada sistem token warna, breakpoint, atau mode gelap | belum ada | 1–2 hari |
| F | Penamaan area tidak konsisten | belum ada | 3 jam |
| G | Model biaya migrasi Next.js terukur | dibahas kualitatif saja | — |
| H | Nondeterminisme output prerender | belum ada | 2 jam |

---

## A. Dua skema URL: 27 halaman menunjuk canonical ke beranda

Review 13 Desember mencatat satu baris: *"Public route memakai path canonical dan hash navigation — ada dua representasi URL untuk pengalaman yang sama."* Berikut pengukurannya dan langkah perbaikannya.

### A.1 Yang terukur

| Pengukuran | Nilai |
|---|---|
| Tautan di `<nav id="nav">` | 19 total — **18 bentuk `/#/…`**, hanya `/ubu-maker` yang path-form |
| Tautan internal di seluruh corpus | 1.932 total — 1.120 hash (58%), 812 path |
| Rute hash berbeda | 29 — hanya **2 dari 27** punya padanan di corpus prerender |
| Rute hash tanpa entri di `sitemap.xml` | 27 |
| `canonical` ditulis ulang di `render()` | **0 kemunculan** (`components/public/app.js`) |
| `og:url` ditulis ulang di `render()` | **0 kemunculan** |
| `document.title` ditulis ulang | 1 (`components/public/app.js:871`) → `"Jelajahi · Ubu Hospitality"` |
| Halaman prerender dengan `canonical` path-form yang benar | 38 dari 38 |

Halaman yang benar-benar terpengaruh dan **tidak punya padanan path sama sekali**:

```
/about/story        /about/brands       /about/standards
/help/contact       /help               /search/ubu       /search/buruj
/experience         /experience/extras  /experience/events /experience/local
/offers             /offers/new
/partnership        /partnership/models /partnership/portfolio
/partnership/faq    /partnership/apply
/blog/family        /blog/slow          /blog/pool
/legal/privacy      /legal/terms        /legal/cookies
/sitemap            /brand/ubu-villa    /brand/buruj-villa
```

Enam di antaranya bernilai komersial: `/partnership/apply`, `/offers/new`, `/partnership` (6 sub-halaman total), `/experience/events`, `/help/contact`.

Yang **aman** adalah halaman villa dan blog, karena tautan ke sana memang path-form (`/ubuvilla/*`, `/blog/*`) — itu sebabnya 37 dari 38 halaman punya tautan masuk. Satu-satunya halaman tanpa tautan path masuk adalah `/about`.

### A.2 Mekanismenya

Navigasi `/#/about` memuat ulang dokumen. Server tidak pernah melihat hash, jadi ia melayani shell beranda. SPA lalu merender konten About ke dalam `<head>` yang tetap milik beranda:

| Halaman | Konten | `canonical` | `title` |
|---|---|---|---|
| `/about` (path) | About ✓ | `/about` ✓ | "About Ubu \| Ubu Hospitality" ✓ |
| `/#/about` (yang diklik) | About ✓ | `/` ✗ | "Jelajahi · Ubu Hospitality" ✗ |

Ada satu gejala tambahan: skrip inline yang dihasilkan `scripts/prepare-public.cjs:77` adalah

```js
if (!location.hash && "about") history.replaceState(null, '', location.pathname + '#/' + "about");
```

Artinya memuat `/about` pun mengubah address bar menjadi `/about#/about`.

### A.3 Perbaikan

Ter lokalisasi di tiga tempat, tidak butuh framework apa pun:

1. `scripts/prepare-public.cjs:56-63` — tambahkan 27 rute hash ke array `routes`. Corpus naik dari 38 ke ± 65 halaman.
2. `components/public/app.js` — ubah tautan nav `/#/x` menjadi `/x`.
3. `scripts/prepare-public.cjs:77` — hapus `replaceState` yang menambahkan hash ke address bar.

**Penting:** `app/[[...path]]/route.ts:30` membalas `404` untuk path di luar corpus, jadi langkah 1 dan 2 harus jalan bersamaan. Mengubah nav dulu akan membuat menu 404.

Alternatif yang lebih murah kalau tidak menambah corpus: perbarui `canonical` dan `og:url` di dalam `render()` agar mengikuti rute aktif. Itu menutup canonical salah, tetapi 27 halaman tetap hanya client-rendered dan tidak masuk sitemap.

**Estimasi: 1 hari.** Dampak organik tertinggi di daftar ini.

---

## B. Password dan token bocor lewat query string dan response API

Belum tercakup di review 13 Desember. Langsung melanggar aturan AGENTS.md: *"Keep reset tokens and passwords out of logs, API responses and query strings."*

### B-1 — Draft WhatsApp memuat password di query string pihak ketiga

`lib/hr-work.ts:180-193`:

```ts
return wa
  ? {
      draft:
        'https://wa.me/' + r.phone + '?text=' + encodeURIComponent(
          'Halo ' + r.name + ', silakan verifikasi akun pribadi Ubu Maker dalam 24 jam. ID ' +
          r.employee + ', password sementara ' + password +
          '. https://ubu.team/ubu-maker#verify=' + token,
        ),
    }
  : {sent: true};
```

Password dan token berada di dalam `?text=` — query string — dan response body-nya adalah URL `wa.me` milik pihak ketiga. Saat anggota membuka tautan itu, password dan token berpindah ke server WhatsApp.

**Perbaikan:** kirim draft sebagai teks biasa tanpa URL `wa.me`, atau biarkan server yang mengirim ke WhatsApp. Jangan pernah menggabungkan password ke body response.

### B-2 — Token aktivasi dikembalikan dalam response API

`lib/staff-transition.ts:346-358`:

```ts
const message = 'Halo ' + r.name + ', … https://ubu.team/ubu-maker#activate=' + token + ' …';
return json({message, phone: r.phone, version});
```

Token berada di fragmen URL (`#activate=`), jadi tidak pernah dikirim ke server dalam request — risiko lebih rendah daripada B-1. Tetap melanggar aturan AGENTS.md karena token ada di body response API, yang bisa tercatat oleh proxy atau APM.

**Perbaikan:** simpan token di sisi server; kembalikan pesan dengan placeholder dan kirim tautannya lewat kanal yang tidak perlu disimpan di response.

### B-3 — Kesimpulan kepatuhan

| Aturan AGENTS.md | Status |
|---|---|
| "Keep reset tokens and passwords out of logs, API responses and query strings" | **Gagal** — B-1 dan B-2 |

**Estimasi: 1 hari** untuk B-1 dan B-2 beserta pengujian negatifnya.

---

## C. Lima area keamanan terbukti bersih

Review 13 Desember pada S6 menyatakan: *"Frontend banyak menggunakan `innerHTML`; helper escaping tersedia, tetapi tetap perlu pemeriksaan per sink sebelum menyatakan bebas XSS."* Pemeriksaan per sink itu sudah dilakukan sekarang. Hasilnya mengubah profil risiko refactor secara material.

| Area | Status | Bukti |
|---|---|---|
| **SQL injection** | **BERSIH** | Setiap konkatenasi SQL mentah di `lib/*.ts` memakai konstanta waktu-kompilasi: literal `guard`/`table` (`employment.ts:84,120`, `hr-desk.ts:298,444`, `staff-transition.ts:159,183,231`, `employee-onboarding.ts:211`, `hiring.ts:64`, `private-profile.ts:71`), helper `staffCategorySql`/`staffNameSql`/`participantSource`, dan `hr-access.ts:51` membangun IN-list dengan placeholder `?`. `report-api.ts:329,753` hanya menginterpolasi daftar kolom hard-coded. Tidak ada nilai request yang masuk ke teks SQL. |
| **XSS** | **BERSIH** | Tidak ada nilai API atau URL yang masuk ke `innerHTML` tanpa escaping di 33 file frontend. Semua interpolasi data server lewat helper `esc()`; `staffNameLabel` meng-escape teks dan atribut; `taskRow`/`contentView` meng-escape seluruh field tugas; `chat.js` memakai `textContent`. |
| **Upload file** | **BERSIH** | Validasi magic-byte untuk foto, suara, KTP, tanda tangan, CV, dan foto laporan; batas ukuran dengan cap streaming di `readBody` (`hr-media.ts:16-42`); kunci R2 memuat `crypto.randomUUID()`. Setiap jalur baca mengotorisasi peminta: `employee-card/photo` hanya profil sendiri, `media/:id/:kind` via `readAllowed`, `hiring/cv|disc` khusus HR, `reports/photo/:id` untuk owner atau `canSee`. `nosniff` di mana-mana; CV dilayani sebagai `application/pdf` dengan `Content-Security-Policy: sandbox`. |
| **Pengiriman email** | **BERSIH** | Penerima selalu alamat terdaftar di DB (`ubu-api.ts:449-466`, `:936-943`). Pengirim `ubu.maker@gmail.com` dan CC `ubuvilla.hrd@gmail.com,ubu.maker@gmail.com` sesuai AGENTS.md. Apps Script memverifikasi HMAC-SHA256 dalam waktu konstan, jendela waktu 5 menit, cache anti-replay, `LockService`, dan regex memvalidasi password serta URL reset. |
| **Penanganan rahasia** | **BERSIH** | Tidak ada kunci atau token hardcoded. `UBU_AUTOMATION_SECRET`, `OPENAI_API_KEY`, `SESSION_SECRET`, `RECRUITMENT_BRIDGE_SECRET` hanya dibaca dari environment. `automationStatus` hanya mengembalikan boolean dan konstanta publik. Tidak ada `console.log` rahasia. |
| **Alur reset** | **Sebagian besar BERSIH** | Token 32 byte acak, disimpan sebagai digest SHA-256, kedaluwarsa 30 menit, dikonsumsi atomik lewat `DELETE … RETURNING` (`ubu-api.ts:825-827`), tidak pernah di-log atau dikirim dalam query string — perjalanannya lewat fragmen URL yang langsung dibuang `components/maker/maker.js:1032`. Semua jalur ganti password menuntut bukti sebelumnya, kecuali S1/S2 pada review 13 Desember. |

**Implikasi:** refactor berikutnya **tidak** perlu membangun ulang apa pun di area ini, dan tidak perlu masuk daftar pekerjaan. Sebaliknya, XSS boleh turun dari daftar temuan terbuka — dengan catatan S6 tetap berlaku: CSP belum ada, dan itu keputusan tersendiri yang layak diambil setelah migrasi modul, bukan sekarang.

---

## D. Reset token tidak dicabut pada dua jalur

Review 13 Desember pada S2 hanya saran "periksa pencabutan token pemulihan lain". Dua titik spesifik sekarang:

| Temuan | Lokasi | Perbaikan |
|---|---|---|
| `owner/reset` memperbarui password dan menghapus sesi, tetapi **tidak** menghapus baris `resets` milik member tersebut | `lib/ubu-api.ts:966-970` | Tambahkan `DELETE FROM resets WHERE member=?` dalam batch yang sama. Bandingkan `:791` dan `:832` yang sudah melakukannya. |
| Reset token baru diterbitkan tanpa mencabut token lama. Ada cooldown 15 menit per member, jadi dua token berumur 30 menit bisa hidup bersamaan | `lib/ubu-api.ts:466-469`, `:939-943` | Hapus baris `resets` lama sebelum insert. |

**Estimasi: 2 jam** untuk keduanya, plus satu test negatif.

---

## E. Tidak ada sistem token warna, breakpoint, atau mode gelap

Belum tercakup di review 13 Desember (tabel UI/UX-nya menyoroti perilaku, bukan lapisan presentasi).

| Aspek | Terukur | Nilai |
|---|---|---|
| Token warna | Hanya 5 custom property di seluruh 8 file CSS (`--ink --muted --paper --gold --line`), dan hanya dipakai di `style.css` dan `v2.css`. `maker.css`: **169 warna hex hardcoded, 0 `var()`** | Perlu |
| Breakpoint | **15 nilai `@media` berbeda** antara 350px dan 1050px, tanpa sistem | Perlu |
| Mode gelap | **0 dari 8 file CSS** mendukung `prefers-color-scheme` | Perlu |
| Ukuran CSS | 101.928 byte total; `maker.css` 40,9 KB | — |

**Estimasi: 1–2 hari.** Ini pekerjaan termurah di seluruh daftar: tidak menyentuh logika, aman dikerjakan kapan saja, tidak bergantung pada keputusan framework, dan langsung mengurangi duplikasi yang sekarang tersebar di `maker.css`. `maker.css`  sudah tercatat sebagai file 2.384 baris di tabel utang teknis review 13 Desember — token akan membuat file itu lebih aman untuk diubah.

Catatan: `prefers-reduced-motion` sudah ditangani (`prefers-reduced-motion: no-preference` / `reduce` muncul di media query), jadi aman dalam arah itu.

---

## F. Penamaan area tidak konsisten

Empat area memakai awalan berbeda untuk hal yang sama:

| Suffiks/awalan | File | Masalah |
|---|---|---|
| `hr-` | `hr-desk`, `hr-work`, `hr-access`, `hr-media` | konsisten |
| — | `hiring`, `recruitment` | dua nama untuk satu domain |
| — | `employee-card`, `employee-onboarding`, `employment` | tiga nama untuk domain yang sama |
| — | `elevate`, `chief`, `october-followups`, `bite-push`, `creative-studio` | nama produk, bukan nama domain |

Akibatnya route table Plan 2 harus memetakan 19 prefix secara manual, dan tidak ada aturan yang bisa ditegakkan otomatis.

**Perbaikan:** tetapkan satu kata ganti domain per area — `team-`, `hiring-`, `hr-`, `maker-` — lalu gunakan aturan yang sama di prefix endpoint, nama file `lib/`, dan nama file `components/`.

**Estimasi: 3 jam. Menghilangkan 19 keputusan manual** dan membuat route table bisa dibangkitkan.

---

## G. Model biaya migrasi ke Next.js

Review 13 Desember sudah menyatakan arah ("jika target mencakup runtime native Next.js, buat perubahan terpisah; tidak cukup mengganti `vinext build` menjadi `next build`") dan memberi struktur target. Yang belum ada adalah **model biaya terukur** yang membandingkan opsi.

### G.1 Unit biaya terukur

| Unit | Angka | Asal |
|---|---|---|
| Template halaman publik | 20 fungsi · 39.757 byte template literal · 352 titik interpolasi | `components/public/app.js` |
| Setara JSX | ± 1.530 baris | estimasi dari rasio 1 baris JSX : 26 byte template |
| Konsol Maker | 26 file · 157 fungsi · 8.767 baris | `components/maker/` |
| CSS | 8 file · 6.073 baris · 101.928 byte | `components/styles/` |
| Frontend total | 19.267 baris (13.194 JS + 6.073 CSS) | |
| Akses binding runtime | 11 file `import {env} from 'cloudflare:workers'` | |
| Halaman representatif | 8.513 byte HTML · 123 tag DOM · 30 kelas CSS | `/ubuvilla/nara` |
| Template `detail()` | 13 baris · 4.737 byte · 51 interpolasi | halaman villa |
| Konten halaman yang sudah berupa HTML statis | **76%** dari 272.084 byte corpus tanpa `<script>` | |

### G.2 Tiga opsi

| Butir | A · Tetap vinext + 1.6 | B · vinext + React RSC | C · Next.js asli |
|---|---|---|---|
| Template halaman ditulis ulang | 0 | ± 1.530 baris JSX | ± 1.530 baris JSX |
| Konsol Maker ditulis ulang | 0 | ± 8.767 baris | ± 8.767 baris |
| CSS | 0 | ± 6.073 baris | ± 6.073 baris |
| Runtime swap | 0 | 0 | vinext → next, + `@opennextjs/cloudflare` |
| 11 file akses binding | 0 | 0 | 11 file |
| Kontrak deploy | utuh | utuh | **bentrok**: `dist/server/wrangler.json` + `dist/client` → `.open-next/` |
| Prerender | dipertahankan | dibuang | dibuang |
| Perkiraan waktu | ± 2 hari | 4–6 minggu | 6–9 minggu |

### G.3 Yang sebenarnya didapat, dan hilangnya

Mayoritas manfaat Next.js bukan dari kompilatornya, melainkan dari **konvensinya** — dan konvensi itu sudah didukung vinext. Struktur App Router, route groups, `page.tsx`/`layout.tsx`, route handler, Server Component, streaming, `generateStaticParams`, metadata, middleware, `next/image`, `next/font`, `next/link`: semuanya tersedia hari ini tanpa rewrite frontend.

Yang hilang di opsi C hanya React ecosystem dan payload React Server Component milik Next. Sebaliknya, opsi C mengorbankan kontrak deploy yang dipakai kontrol plane Sites (`build/sites-vite-plugin.ts:177-183` menyalin `.openai/hosting.json` ke `dist/`), memaksa rewrite 19.267 baris frontend yang saat ini bekerja baik, dan membuang langkah `prepare-public.cjs` yang 76% isinya sudah berupa HTML statis.

**Opsi B adalah titik tengah yang menarik** dan tidak ada di plan maupun review 13 Desember: tetap di vinext, tapi halaman publik ditulis sebagai React Server Component. Itu memberi URL dan metadata yang benar secara native, menghapus langkah `prepare-public.cjs` beserta bug nondeterminismenya (lihat di bawah), dan tidak menyentuh konsol Maker sama sekali. Biayanya ± 1.530 baris — bukan 19.267.

### G.4 Tiga hal yang harus diputuskan sebelum plan 1.5 dieksekusi

1. **Jangan hapus `react`, `react-dom`, `@vitejs/plugin-react`, dan `@vitejs/plugin-rsc`.** Keempatnya adalah peer dependency wajib vinext — `node_modules/vinext/dist/utils/project.js:395-405` menandai `react-server-dom-webpack` sebagai dependensi yang hilang begitu folder `app/` ada. Menghapusnya menggagalkan build. Biaya menahannya nol, dan itulah yang menjaga opsi B dan C tetap terbuka. Ini melengkapi catatan review 13 Desember pada baris 319, yang menandai ketidakkonsistenan plan tetapi belum menyebut mekanisme peer dependency ini.
2. **Hapus yang benar-benar mati:** `components/ui/` (61 file, sudah tercatat di tabel utang teknis), `hooks/use-mobile.ts`, `app/globals.css`, `app/chatgpt-auth.ts`, `next.config.ts`, dan library UI tak terpakai (`recharts`, `vaul`, `cmdk`, `react-day-picker`, `date-fns`, `next-themes`, `@base-ui/react`, `radix-ui`).
3. **Tunda plan 1.6 sampai bentuk halaman final ditetapkan** — string HTML atau `page.tsx`. Pilihan ini menentukan apakah `lib/public-pages.json` (357 KB) bertahan dan apakah langkah `prepare-public.cjs` masih ada.

---

## H. Catatan tambahan: nondeterminisme prerender

Review 13 Desember mencatat bahwa `docs/REFACTOR-PLAN.md` belum mencerminkan progres, tetapi belum menyentuh nondeterminisme output prerender secara khusus.

`scripts/prepare-public.cjs` mengurutkan kartu villa secara acak dan menggunakan sapaan yang bergantung pada jam. Dua build berurutan menghasilkan `lib/public-pages.json` yang berbeda byte. Konsekuensinya: gate CI `git diff --exit-code lib/public-pages.json` yang direncanakan di plan 4.3 akan flaky.

Dua pilihan: bekukan urutannya dengan seed tetap, atau naikkan `lib/public-pages.json` ke kategori generated yang tidak ikut byte-diff. **Estimasi: 2 jam.** Ini prasyarat untuk gate mana pun, jadi sebaiknya dikerjakan sebelum 4.3.

---

## Tambahan pada urutan kerja

Menggantikan tabel urutan yang ada di review 13 Desember hanya insofar sebagai tambahan ini. Tahap 1–7 pada review 13 Desember tetap berlaku.

| Tahap | Tambahan | Estimasi |
|---|---|---|
| 1 (Tutup jalur autentikasi) | Tambah A (bila ditunda), B-1, B-2, D | 2–3 hari |
| 2 (Baseline dipercaya) | Tambah H (nondeterminisme prerender) | 2 jam |
| 4 (Satukan skema/data) | Tambah F (penamaan area) sebelum route table dibangkitkan | 3 jam |
| 5 (Migrasi UI per fitur) | Tambah E (token warna, breakpoint) — urutan bebas, tidak terikat migrasi | 1–2 hari |
| 6 (Finalisasi pola Next.js) | Terapkan keputusan G.4 — pertahankan keempat peer dependency React | 2 jam |
| 7 (Evaluasi runtime bila perlu) | Gunakan model biaya G.2 sebagai dasar keputusan | — |

**Ringkasan.** Tambahan ini tidak mengubah arah review 13 Desember. Yang berubah adalah ukurannya: satu baris tabel UI/UX menjadi satu perbaikan satu hari yang mengembalikan 27 halaman ke indeks; satu lubang kecil di AGENTS.md menjadi dua breach yang harus ditutup; satu area yang tercatat "belum diverifikasi" menjadi lima area terbukti bersih; dan keputusan runtime yang masih kabur menjadi model biaya dengan angka.

---

*Semua angka berasal dari pengukuran langsung terhadap checkout `ubu-team` branch `main` HEAD `22d3968` pada 14 Desember 2026. Angka bertanda ± adalah estimasi dan alasannya disebut. Tidak ada file aplikasi yang dimodifikasi selama penyusunan addendum ini.*
