# Deployment Worker Ubu Maker

Checkout ini memakai **Vinext/Vite**, bukan Next.js + OpenNext. Target deployment terpisah bernama `ubu-maker`; binding tetap `DB` dan `BUCKET`. Tidak ada koneksi ke Sites produksi dan tidak ada migrasi atau seed remote otomatis.

Deployment pada 20 Desember 2026 berhasil sebagai **cyborged30s@gmail.com**: Worker `ubu-maker`, D1 `ubu-maker-db` (49 tabel), R2 `ubu-maker-files`, dan domain **ubu.team.cryed.cloud**. Validasi upload melaporkan startup **7 ms**. Identitas resource publik disimpan di `cloudflare.ubu-maker.json`; tidak ada secret dalam file tersebut. Akun/data development tidak disalin ke database baru.

## Pengaturan Cloudflare Workers Builds

Pastikan repository **windasan/Ubu-Maker**, branch **refactor/structure**, commit terbaru, dan root directory menunjuk ke sumber checkout ini yang sudah di-push. `package.json` harus berisi `build:cloudflare` dan dependensi `vinext`. Branch `main` lama tidak otomatis berisi refactor ini.

| Pengaturan | Nilai |
|---|---|
| Install command, bila tersedia | `pnpm install --frozen-lockfile` |
| Build command | `pnpm build:cloudflare` |
| Deploy command | `pnpm deploy:cloudflare` |
| Node | 22.22.1 atau lebih baru |
| Package manager | pnpm 11.25.0 |

Jangan jalankan `opennextjs-cloudflare build/deploy` atau memakai `.open-next/worker.js` untuk sumber ini. Output yang dipakai adalah `dist/server/index.js` dan `dist/client`, dari konfigurasi Vinext hasil build.

Resource akun ini sudah dipilih di `cloudflare.ubu-maker.json`. Variabel **build** berikut bersifat override; tidak perlu diisi ulang untuk target yang sama:

| Variabel | Nilai |
|---|---|
| `UBU_CF_D1_DATABASE_ID` | UUID database D1 tujuan yang sebenarnya |
| `UBU_CF_D1_DATABASE_NAME` | Nama database tersebut |
| `UBU_CF_R2_BUCKET` | Nama bucket R2 tujuan yang sebenarnya |
| `CLOUDFLARE_ACCOUNT_ID` | Akun tujuan, default dari file target |

Nama database/bucket dapat dilihat di dashboard D1/R2. Skrip menolak binding development `site-creator-d1`, `site-creator-r2`, dan UUID placeholder. File `vite.config.ts` serta binding development tidak diubah. Konfigurasi deploy dihasilkan di `.sites-runtime/cloudflare-deploy/wrangler.json` setiap build; jangan commit folder tersebut.

Atur secret **runtime** pada Worker tujuan, terpisah dari variabel build. Untuk presensi: `UBU_ATTENDANCE_APPS_SCRIPT_URL` dan `UBU_ATTENDANCE_SECRET`, memakai deployment `cyborged30s@gmail.com`. Secret lokal tidak otomatis disalin. Secret otomasi email tetap terpisah. `--keep-vars` mempertahankan variabel runtime yang telah dikonfigurasi melalui dashboard.

Email verifikasi HR kini memakai `UBU_HR_EMAIL_APPS_SCRIPT_URL` dan `UBU_HR_EMAIL_SECRET`, juga milik `cyborged30s@gmail.com` sesuai permintaan pengguna; lihat [HR-EMAIL](HR-EMAIL.md). `UBU_MAKER_ORIGIN` disetel ke domain custom oleh skrip deployment. Konfigurasi recovery `UBU_APPS_SCRIPT_URL` / `UBU_AUTOMATION_SECRET` tidak diubah.

Database tujuan harus memiliki schema/migrasi aplikasi yang sesuai. Penyiapan database remote dan migrasi data dilakukan terpisah setelah target ditinjau; jangan menjalankan seed akun contoh ke data staf produksi.

## Membuat super admin pertama

Jalankan dari terminal di folder checkout ini:

```sh
pnpm admin:bootstrap
```

Wrangler harus login sebagai `cyborged30s@gmail.com` (`pnpm exec wrangler login` bila diperlukan). Skrip menampilkan database/domain tujuan, meminta nama, Employee ID, email terdaftar, konfirmasi `BUAT`, lalu password baru dua kali. Password diketik tersembunyi, minimal 12 karakter dengan huruf besar, kecil, dan angka. Jangan berikan password lewat argumen perintah, SQL, file, atau chat.

Skrip membuat satu akun `super_admin` aktif, grant administrasi eksplisit, dan audit dalam satu batch D1. Password disimpan dalam format PBKDF2 aplikasi. Proses berhenti jika sudah ada super admin, termasuk yang nonaktif, atau jika identitas sudah dipakai; tidak menaikkan akun staf yang sudah ada. Tidak ada endpoint bootstrap publik, default password admin, atau pengiriman email baru. Login memakai Employee ID dan password yang baru diketik; tidak perlu deploy ulang setelah akun dibuat.

## Error startup 10021

Pesan `Script startup exceeded CPU time limit` berarti Cloudflare menolak inisialisasi Worker sebelum menerima request. Peringatan `x === -0` tidak membuktikan penyebab penolakan ini. Batas startup berbeda dari CPU per request; menambah `limits.cpu_ms` bukan perbaikan untuk startup.

Log yang menunjuk `.open-next/server-functions/default/handler.mjs` memakai pipeline berbeda dari checkout ini. Selaraskan build/deploy command dan commit terlebih dahulu, lalu lakukan retry dengan build cache yang dibersihkan. Jangan menambal file handler hasil minifikasi.

Untuk memeriksa paket native tanpa membuat deployment:

```sh
pnpm build:cloudflare
pnpm check:cloudflare
```

Dry run memeriksa packaging, bukan validasi CPU startup di server Cloudflare. Validasi remote pertama dengan pipeline native sudah lulus (startup 7 ms). Jika error 10021 muncul lagi, ambil `worker.cpuprofile` dari build yang gagal untuk mengidentifikasi inisialisasi modul yang berat.

Login Wrangler ini tidak memiliki izin Workers CI untuk mengubah pengaturan Builds melalui API. Deployment manual tidak mengubah branch/build command yang tersimpan di dashboard. Pastikan Settings > Builds memakai branch dan kedua perintah di atas agar push berikutnya tidak kembali menjalankan OpenNext.

Pada jaringan XL Axiata yang dipakai saat verifikasi, DNS `*.workers.dev` diarahkan ke halaman blokir operator. Worker sendiri merespons HTTP 200 ketika diuji dengan DNS publik. Gunakan domain custom untuk akses biasa; timeout halaman sambutan Wrangler bukan kegagalan login atau upload Worker.
