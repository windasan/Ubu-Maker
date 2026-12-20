# Pelaksanaan Refactor — 16 Desember 2026

Branch lokal: `refactor/structure`, dari `4dc3052`. Tidak ada deploy, koneksi ke Sites produksi, perubahan binding lokal, atau pengiriman email nyata. Perubahan disiapkan di working tree untuk review, belum di-commit/push.

## Hasil

| Bagian | Hasil dan bukti |
|---|---|
| 1.3 Data layer | Seluruh query langsung dalam `lib/api/` dipindahkan ke `lib/data/{members,sessions,people,catalog,automation,visits}.ts`. 47 pernyataan SQL identik dengan baseline, diverifikasi lewat AST; empat query bypass reset pemilik dihapus sebagai perubahan keamanan. Batch tetap atomik. Parameter query bertipe, hasil member memakai tipe Drizzle, binding API memakai `D1Database`/`R2Bucket`. ESLint menolak query baru di API dan HTTP concerns di data layer. Query modul domain lama seperti `report-api.ts`/`hr-desk.ts` belum seluruhnya diekstrak. |
| 1.4 Skema | 25 tabel runtime didefinisikan di `db/runtime-schema.ts`, diekspor oleh `db/schema.ts`. Migrasi `0008_runtime_schema.sql` mempertahankan DDL SQLite lama dengan `IF NOT EXISTS`; tanpa DROP/ALTER/perubahan data. Lima indeks bernama, termasuk dua indeks unik ekuivalen dengan constraint lama, dicatat untuk Drizzle. `drizzle-kit generate` sesudahnya tidak menemukan drift. |
| 1.4 Hot path | Lima CREATE TABLE di employee card, kuis, dan survei dihapus. Dua puluh tabel lain masih memiliki initializer kompatibilitas. `db:schema` kini membaca migrasi, bukan menyimpan salinan SQL sendiri. |
| 1.5 Cleanup | 61 komponen UI, hook mobile, helper cn, connector-error yang tidak diimpor, ChatGPT auth helper, globals CSS, konfigurasi PostCSS/shadcn, dan 22 dependensi langsung tidak terpakai dihapus. React/RSC, next, serta konfigurasi Next dipertahankan untuk shell, tipe, lint, dan toolchain Vinext. Infrastruktur connector digunakan oleh worker/preview dan tetap dipertahankan. |
| 1.7 Katalog | Generator menghasilkan global browser properties dari `lib/catalog.json`; urutan catalog sebelum app tetap. Drift byte-level dan pemeriksaan seluruh output generator tersedia. |
| 1.8 Aset | Tidak ada sumber frontend aplikasi di root public, selain service worker. Script vendor/PDF/export tetap menjadi aset pihak ketiga di subfolder. URL aset frontend tetap melalui plugin build. |
| 2 Route table | Setiap rute wajib mendeklarasikan auth: public/member/role/token/delegated/disabled. Urutan demo, early routes, gate onboarding, dan metode lama dipertahankan. Tes mencakup 46 resolusi dan penolakan tanpa sesi pada 32 rute member/role. Onboarding dan HR work tetap memeriksa akses per sub-endpoint. |
| 2.3 Reset pemilik | Bypass berbasis header ditutup, termasuk bila header identitas dipalsukan. UI memakai reset bertoken email. Tidak bergantung pada asumsi stripping header di edge. |
| 4 Tooling | TypeScript 91 diagnostic menjadi 0. Tersedia typecheck, runner node:test, unit/integration/e2e, CI push/PR, lint-staged, dan hook commit. Hook diuji dengan index Git sementara dan menolak katalog yang hanya sebagian di-stage; index asli tidak disentuh. |
| 4 Observability | Response API mendapat request ID. Error internal mencatat ID, nama rute statis, dan lokasi source; pesan error, URL, body, header, password, token, serta KTP tidak dicatat. |
| 5 Publik | History API dari baseline dipertahankan. Villa inactive dihapus dengan HTMLRewriter dan data-villa-id, tanpa bergantung susunan tag/class. Halaman 404/500 branded, noindex, dan tidak menampilkan SQL/stack. |
| 6 Privasi/docs | Tes service worker membuktikan cache hanya untuk offline shell/ikon dan traffic akun/API dilewati. README diringkas; catatan lama diarsipkan sebagai historis. |

## Perubahan perilaku yang disengaja

- **[!]** `owner/reset` selalu 403. Pemilik memakai `password/forgot` → email terdaftar → `reset`. `me.ownerVerified` selalu false untuk kompatibilitas klien lama. Refactor tidak mengaktifkan Apps Script.
- **[!]** Root body JSON non-object ditolak dengan 400 melalui Zod, sebelumnya bisa menjadi error internal.
- **[!]** Body halaman 404/500 menjadi HTML branded; status HTTP tetap. Kartu villa mendapat penanda untuk filtering.
- Kode ingest/score recruitment yang tak mungkin dijalankan setelah penolakan arsip dihapus; seleksi tidak dibuka kembali.
- Batas versi Node development menjadi 22.22.1+ untuk lint-staged.

## Kontrak akses yang dipertahankan

Catalog GET hanya menyajikan status review villa publik. Chat, login, password/forgot, logout, me, nicknames, dan home-visits tidak memerlukan sesi; batas/perilaku aslinya tetap. Owner-review memerlukan token bertenggat untuk satu permintaan maintenance. Reset mengonsumsi token recovery sekali pakai. Bridge recruitment/outbox memakai signature dan timestamp sebelum dispatcher.

Home-visits tidak memberikan akses akun/data HR. Retensi/counting endpoint ini belum diubah. Migrasi metode ke 405 belum dilakukan: GET login, PUT catalog, dan POST preview tetap 404 agar kontrak tidak berubah diam-diam.

## Verifikasi

Baseline: 20 suite, 13 lulus/7 gagal; 91 diagnostic TypeScript. Tujuh suite lama diselaraskan dengan kontrak saat ini tanpa membuka registrasi/seleksi atau melewati unlock HR:

- Auth memakai Employee ID dan memisahkan perubahan role dari aktivasi pegawai.
- Bootstrap tidak mengharapkan akun dibuat otomatis melalui login.
- Private profile menguji unlock HR, konfirmasi onboarding sebelum verifikasi, dan direktori tanpa field privat.
- Kuis historis memakai jam tes tetap sebelum deadline; entry produksi tidak memiliki override waktu.
- URL draft readiness lama diuji sebagai URL yang sudah dipensiunkan; workflow status pegawai tetap diuji.
- Recruitment menguji penolakan ingest/score dan data arsip sintetis untuk read/review/outbox.
- Apps Script mock memakai format Employee ID yang diterima validator.

Build memverifikasi 66 halaman, canonical/sitemap, root asset URLs, filtering inactive di seluruh halaman, error publik, dan output deterministik. Frontend sekitar 80,6 KB gzip dari batas 200 KB. Typecheck/lint/build dilakukan lokal; workflow GitHub belum dijalankan runner remote. Lint lulus dengan peringatan legacy yang tetap dilaporkan, tanpa menonaktifkan strict TypeScript.

Hasil akhir: **24/24 suite lulus**, ditambah suite build/e2e lulus; TypeScript **0 diagnostic**; ESLint **0 error, 37 warning**. Frozen install, drift katalog/output generator, pengujian hook dengan index sementara, dan pemeriksaan whitespace lulus. Build dijalankan dengan Node 26.4.0 pada Windows; CI disiapkan memakai Node 22, belum dijalankan di runner remote.

## Pekerjaan tersisa ? snapshot 16 Desember, sebelum kelanjutan di bawah

1. Query modul domain lama dan initializer runtime sisanya, setelah migrasi diterapkan pada database tujuan.
2. Plan 3: capability dinamis, seed akses existing, penghapusan literal identitas di SQL/UI. Tidak ada perubahan hak akses massal pada refactor ini.
3. Plan 1.6: route group/JSX adalah migrasi rendering tersendiri. Catch-all dan generated pages masih dipakai untuk menjaga corpus URL/SEO.
4. Plan 5.1: router internal Maker dengan back/forward/bookmark.
5. Audit authorization/media/preview menyeluruh, verifikasi proxy/IP pada platform tujuan, dan keputusan retensi audit HR. Tes isolasi belum merupakan klaim audit keamanan total.
6. Deployment Apps Script dan pengiriman nyata oleh owner yang ditentukan. Tidak ada scheduler ChatGPT/Cloudflare cron yang dibuat.

Migrasi 0008 hanya diuji pada D1 terisolasi. Sebelum rilis ke lingkungan lain, terapkan migrasi melalui prosedur deployment lingkungan itu dan verifikasi skemanya. Tidak ada perintah database remote dijalankan.


## Addendum ? kelanjutan sesi Claude, 18 Desember 2026

Sesi `66f5ae2b-4d71-4fe4-b009-e3c9f9e6a54a` terhenti oleh batas kuota saat konversi Maker ke ES modules. Perubahan setengah jadi dilanjutkan di branch development yang sama. Desain Maker, workspace, dan formulir laporan yang diperbarui pada 17?18 Desember dipertahankan.

### Hasil kelanjutan

- **Fase 1 selesai:** import/export untuk graph Maker, `core.js` untuk session/API/DOM, satu entry `maker.js`, import map berisi versi semua dependensi, serta penghapusan helper/global lintas view. Prerender publik tetap memakai script klasik. QR/vendor dan halaman owner review tetap memiliki kontrak script terpisah.
- **Fase 2 bertahap:** `pnpm typecheck:frontend` memeriksa strict opt-in pada core/router dan password toggle. `MemberSafe` di `lib/data/types.ts` dipakai serializer API dan JSDoc frontend. Tes compiler membuktikan typo dan field password/email tersimpan ditolak. Pengukuran seluruh JS dengan `checkJs:true, strict:false` masih menghasilkan **730 diagnostic legacy** pada 22 file; ini bukan klaim seluruh frontend sudah bebas error tipe. Tidak ada suppressions massal atau `@ts-nocheck` yang ditambahkan.
- **Fase 3 selesai untuk navigasi utama:** registry, rute `#/`, Back/Forward, bookmark/refresh, tab laporan (`#/daily/mine`) dan persetujuan HR (`#/hr-desk/pending`), guard laporan belum disimpan, pesan 401/403/404, serta cleanup media. Perpindahan identitas preview kembali ke dashboard. Recovery didahulukan, termasuk tautan fragment pada halaman yang sudah terbuka; token dihapus sebelum request API dan router dihentikan.
- **Fase 4 selesai:** 20 capability defaults terpusat, tabel D1 `capabilities`, migrasi `0009_capabilities.sql`, seed idempotent, dan `me.caps`. Backend, frontend, notifikasi dan filter SQL memakai aturan override yang sama. Override berlaku per capability: `granted=0` mencabut default, `granted=1` memberikan izin; ketiadaan override memakai default kompatibilitas. Peran, penugasan HR aktif, gate onboarding, unlock profil dan penolakan `owner/reset` tetap berlaku. Grant/revoke dibaca kembali pada request berikutnya; menu frontend diperbarui setelah mengambil ulang `me`/refresh, tanpa mengganti sesi.
- Identitas pada isi kuis, target preview, dan supervisor default dipertahankan sebagai data di `lib/data/identity-content.ts` dan `components/maker/quiz-content.js`; data kuis historis tetap terpisah dari izin. ESLint mencegah literal identitas akses baru di luar sumber default/data yang ditentukan.
- Handler CV diperbaiki: fungsi ekstraksi PDF kini ditunggu dengan benar; helper review dapat dipakai kembali saat mengganti lowongan.

### Bukti verifikasi akhir

| Pemeriksaan | Hasil |
|---|---|
| `pnpm test` | **27/27 suite lulus**, termasuk suite baru `capabilities`, `maker-frontend`, dan `frontend-types` |
| `pnpm typecheck` | 0 diagnostic |
| `pnpm typecheck:frontend` | Lulus untuk cakupan opt-in yang disebutkan di atas |
| `pnpm lint` | 0 error, 31 warning legacy |
| `pnpm build` + `pnpm test:e2e` | Lulus; 66 halaman, SEO, aset akar dan MIME JavaScript termasuk seluruh modul Maker |
| `pnpm check:catalog` + `pnpm check:generated` | Lulus, 30 entri katalog; keluaran deterministik |
| `pnpm db:generate` | Tidak ada perubahan skema; 49 tabel |
| Migrasi 0009 | Diuji pada D1 terisolasi dan diterapkan **hanya ke D1 lokal development**, tanpa reset database |
| Matriks capability | 20 default setara perilaku awal; grant/revoke pada sesi yang sama, seed tidak memulihkan revoke, SQL audience setara, serta role/HR gate lulus |
| Browser Chrome headless lokal | Login akun contoh owner/staf; 10 rute termasuk pending HR; Back/Forward, refresh subhalaman, role preview, penolakan menu admin untuk staf, dan same-page recovery; 0 exception JavaScript/0 kegagalan pemuatan modul |
| Whitespace | `git diff --check` lulus |

Smoke browser memakai build lokal pada `127.0.0.1:8787` dan akun contoh; tidak men-submit perubahan data/password atau mengirim email. Server pengujian dihentikan setelah selesai. CI remote dan deployment produksi belum dijalankan. Semua perubahan masih berada di working tree, belum di-commit/push.

Pekerjaan berikutnya: memperluas pemeriksaan tipe ke view legacy (baseline di atas), layering modul domain lama, migrasi rendering JSX bila diperlukan, audit authorization/media/preview menyeluruh dan retensi HR, serta deployment/uji pengiriman Apps Script oleh pemilik yang ditentukan. UI untuk administrasi grant belum dibuat; tabel diubah melalui prosedur administrasi database lingkungan tujuan. Tidak ada scheduler ChatGPT/Cloudflare cron atau koneksi ke Sites produksi yang dibuat. Apps Script/email nyata belum diverifikasi aktif.
