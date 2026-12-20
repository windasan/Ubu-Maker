# Deployment Worker Ubu Maker

Checkout ini memakai **Vinext/Vite**, bukan Next.js + OpenNext. Target deployment terpisah bernama `ubu-maker`; binding tetap `DB` dan `BUCKET`. Tidak ada koneksi ke Sites produksi dan tidak ada migrasi atau seed remote otomatis.

## Pengaturan Cloudflare Workers Builds

Pastikan repository, branch, commit, dan root directory menunjuk ke sumber checkout ini yang sudah di-push. `package.json` harus berisi `build:cloudflare` dan dependensi `vinext`.

| Pengaturan | Nilai |
|---|---|
| Install command, bila tersedia | `pnpm install --frozen-lockfile` |
| Build command | `pnpm build:cloudflare` |
| Deploy command | `pnpm deploy:cloudflare` |
| Node | 22.22.1 atau lebih baru |
| Package manager | pnpm 11.25.0 |

Jangan jalankan `opennextjs-cloudflare build/deploy` atau memakai `.open-next/worker.js` untuk sumber ini. Output yang dipakai adalah `dist/server/index.js` dan `dist/client`, dari konfigurasi Vinext hasil build.

Tambahkan variabel **build** berikut untuk resource Worker terpisah:

| Variabel | Nilai |
|---|---|
| `UBU_CF_D1_DATABASE_ID` | UUID database D1 tujuan yang sebenarnya |
| `UBU_CF_D1_DATABASE_NAME` | Nama database tersebut |
| `UBU_CF_R2_BUCKET` | Nama bucket R2 tujuan yang sebenarnya |
| `CLOUDFLARE_ACCOUNT_ID` | Opsional jika akun sudah disediakan Workers Builds |

Nama database/bucket dapat dilihat di dashboard D1/R2. Skrip menolak binding development `site-creator-d1`, `site-creator-r2`, dan UUID placeholder. File `vite.config.ts` serta binding development tidak diubah. Konfigurasi deploy dihasilkan di `.sites-runtime/cloudflare-deploy/wrangler.json` setiap build; jangan commit folder tersebut.

Atur secret **runtime** pada Worker tujuan, terpisah dari variabel build. Untuk presensi: `UBU_ATTENDANCE_APPS_SCRIPT_URL` dan `UBU_ATTENDANCE_SECRET`, memakai deployment `cyborged30s@gmail.com`. Secret lokal tidak otomatis disalin. Secret otomasi email tetap terpisah. `--keep-vars` mempertahankan variabel runtime yang telah dikonfigurasi melalui dashboard.

Database tujuan harus memiliki schema/migrasi aplikasi yang sesuai. Penyiapan database remote dan migrasi data dilakukan terpisah setelah target ditinjau; jangan menjalankan seed akun contoh ke data staf produksi.

## Error startup 10021

Pesan `Script startup exceeded CPU time limit` berarti Cloudflare menolak inisialisasi Worker sebelum menerima request. Peringatan `x === -0` tidak membuktikan penyebab penolakan ini. Batas startup berbeda dari CPU per request; menambah `limits.cpu_ms` bukan perbaikan untuk startup.

Log yang menunjuk `.open-next/server-functions/default/handler.mjs` memakai pipeline berbeda dari checkout ini. Selaraskan build/deploy command dan commit terlebih dahulu, lalu lakukan retry dengan build cache yang dibersihkan. Jangan menambal file handler hasil minifikasi.

Untuk memeriksa paket native tanpa membuat deployment:

```sh
pnpm build:cloudflare
pnpm check:cloudflare
```

Dry run memeriksa packaging, bukan validasi CPU startup di server Cloudflare. Jika error 10021 tetap muncul pada output Vinext, ambil `worker.cpuprofile` dari build yang gagal untuk mengidentifikasi inisialisasi modul yang berat. Deployment remote dan validasi startup belum diuji dari checkout ini.
