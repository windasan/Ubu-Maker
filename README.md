# Ubu Team

Katalog Ubu Hospitality dan portal staf Ubu Maker. Checkout ini khusus development; binding lokal `DB`/`BUCKET` tetap dipertahankan dan tidak dihubungkan ke Sites produksi.

Frontend memakai vanilla JavaScript/CSS di `components/public`, `components/maker`, dan `components/styles`. Runtime memakai Vinext/Vite pada Cloudflare Workers dengan D1/R2, bukan `next build`. React/RSC dan konfigurasi Next tetap diperlukan shell/toolchain Vinext; komponen shadcn dan dependensi UI yang tidak terpakai sudah dihapus.

Gunakan Node **22.22.1+** dan pnpm **11.25.0**:

```sh
pnpm install --frozen-lockfile
pnpm db:seed
pnpm dev
```

Panduan akun contoh dan database ada di [LOCAL-SETUP](docs/LOCAL-SETUP.md). `db:reset` menghapus data lokal; gunakan `db:seed` untuk menerapkan migrasi tanpa reset.

Untuk Worker terpisah di akun Cloudflare sendiri, gunakan [panduan deployment native](docs/CLOUDFLARE-DEPLOY.md): `pnpm build:cloudflare` dan `pnpm deploy:cloudflare`, dengan resource D1/R2 tujuan yang eksplisit. Jalur ini memakai output Vinext dan tidak memakai OpenNext.

```sh
pnpm typecheck
pnpm typecheck:frontend
pnpm lint
pnpm test
pnpm check:catalog
pnpm check:generated
pnpm build
pnpm test:e2e
pnpm hooks:install
```

`test:unit` dan `test:integration` menjalankan kelompok tes terpisah. Tes database memakai Miniflare dan fixture sintetis. CI menjalankan pemeriksaan pada push/PR tanpa deploy. Hook commit memakai lint-staged dan memeriksa output generator terhadap sumber yang benar-benar di-stage.

Edit katalog di `lib/catalog.json`, lalu jalankan `pnpm prepare:public`. Generator menghasilkan `components/public/catalog.js`, 66 halaman di `lib/public-pages.json`, sitemap, dan robots. Jangan edit hasil generator langsung. URL publik berbasis path; hash dipertahankan untuk transaksi dan tautan lama. Service worker hanya menyimpan halaman offline dan ikon.

Seluruh 49 tabel didefinisikan di `db/schema.ts`/`db/runtime-schema.ts`. Migrasi aditif `0008_runtime_schema.sql` dan `0009_capabilities.sql` harus diterapkan sebelum menjalankan kode baru pada database lama. Migrasi diuji pada database tes kosong dan yang sudah memiliki tabel runtime; belum diterapkan ke produksi dalam pekerjaan ini.

Recovery selalu memakai email terdaftar dan token sekali pakai. Jalur reset pemilik berbasis header telah ditutup. Seluruh otomasi bisnis tetap melalui Google Apps Script milik **ubu.maker@gmail.com**, dengan CC recovery **ubuvilla.hrd@gmail.com** dan **ubu.maker@gmail.com**. Deployment/pengiriman email nyata belum diverifikasi pada pekerjaan ini.

[Refactor PLAN](docs/REFACTOR-PLAN.md) · [Hasil dan pekerjaan tersisa](docs/REFACTOR-PROGRESS-2026-12-16.md) · [Arsip operasional](docs/OPERATIONS-HISTORY.md)

Presensi Tuan Rumah tersedia di `#/attendance` melalui tombol **Presensi** pada Beranda dan Ruang Kerja, khusus roster Tuan Rumah aktif. Pencatatan berjalan melalui Apps Script; [panduan presensi](docs/PRESENSI.md) menjelaskan pemetaan akun, spreadsheet, dan uji aktivasi. Deployment presensi milik `cyborged30s@gmail.com` dan pembacaan status/riwayat dari Google sudah diverifikasi. Akun lokal `U02001` dipetakan ke staf uji terpisah; absen masuk/pulang masih memerlukan area GPS villa uji.


Maker memakai ES modules dengan satu entry `maker.js`, shared `core.js`, dan import map berversi di `public/maker.html`. Tambahkan view lewat `registerView()` di shell; gunakan `navigate()` untuk perpindahan. URL seperti `/ubu-maker#/daily/mine` dan `/ubu-maker#/hr-desk/pending` bisa di-bookmark dan mendukung Back/Forward. Fragment recovery tetap didahulukan dan dihapus sebelum request.

`typecheck:frontend` memakai strict TypeScript dengan opt-in `// @ts-check`: core/router dan password toggle sudah diperiksa; view lama dimigrasikan bertahap (baseline pemeriksaan seluruh view: 730 diagnostic, lihat addendum pelaksanaan). Kontrak `MemberSafe` dipakai serializer server dan JSDoc frontend, tanpa password/email tersimpan.

Izin berbasis identitas memakai tabel `capabilities`, dengan 20 compatibility defaults di `lib/capability-definitions.ts`. Baris `granted=0` mencabut default; baris `granted=1` memberikan izin. Izin yang tidak memiliki override memakai default per capability. Perubahan dibaca pada request berikutnya; syarat role, assignment HR, onboarding, dan unlock privat tetap berlaku. Seed memakai `INSERT OR IGNORE` dan tidak membatalkan pencabutan. Pengelolaan tabel dilakukan melalui prosedur administrasi database lingkungan tujuan; belum ada UI pengelolaan grant.
