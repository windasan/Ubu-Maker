# Menjalankan Ubu Team secara lokal

Panduan ini untuk menjalankan kode **tanpa akses ke database produksi, OpenAI, atau Google Apps Script**. Semua data yang dibuat bersifat lokal dan dapat dihapus kapan saja.

## 1. Persiapan

```bash
pnpm install
```

Node.js minimal versi 22.22.1 (termasuk tooling lint-staged). `pnpm` versi 11.25.0.

## 2. Siapkan database lokal

```bash
pnpm db:reset      # hapus data lokal lama, jalankan migrasi, isi data contoh
```

Perintah ini:

1. Menjalankan seluruh migrasi di `drizzle/*.sql` ke database D1 lokal
   (disimpan di `.wrangler/state/`, tidak pernah menyentuh database produksi).
2. Migrasi `0008_runtime_schema.sql` menyediakan 25 tabel yang sebelumnya
   dibuat saat request. Skema diuji dengan fixture lokal, bukan dibandingkan
   langsung dengan database produksi.
3. Migrasi `0009_capabilities.sql` menyiapkan izin; seed dijalankan lagi setelah akun contoh dibuat dan tidak menimpa grant/pencabutan yang ada.
4. Membuat akun contoh, penugasan staff, status katalog, dan kebijakan organisasi.

Untuk mengisi ulang tanpa menghapus: `pnpm db:seed`.

Hasil akhir: **49 tabel**, semua siap dilihat.

## 2b. Melihat isi database

Database lokal adalah file SQLite biasa, jadi bisa dibuka dengan tool apa pun
(DB Browser for SQLite, DBeaver, VS Code extension "SQLite Viewer").

```bash
pnpm db:inspect                    # daftar semua tabel + jumlah baris
pnpm db:inspect members            # isi tabel members
pnpm db:inspect members --limit 5  # batasi baris
pnpm db:inspect --schema report_people   # struktur kolom
pnpm db:inspect --sql "SELECT * FROM members WHERE role='super_admin'"
```

Lokasi file mentahnya:

```
.wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite
```

Untuk menerapkan migrasi dan capability defaults tanpa reset: `pnpm db:seed`.
`pnpm db:schema` hanya memprovisikan tabel kompatibilitas dari migrasi 0008.
Untuk membuat ulang dari nol: `pnpm db:schema --drop`.

## 3. Jalankan server

```bash
pnpm dev
```

Buka:

| Halaman | URL |
|---|---|
| Situs publik | http://127.0.0.1:5173/ |
| Portal internal | http://127.0.0.1:5173/ubu-maker |
| Katalog villa | http://127.0.0.1:5173/villas |

Untuk menjalankan build produksi lokal: `pnpm build` lalu `pnpm start` (server di http://127.0.0.1:8787).

## 4. Akun lokal

Seluruh akun contoh memakai password yang sama:

```
UbuDemo2026
```

| Employee ID | Nama | Peran | Hak akses |
|---|---|---|---|
| `U01002` | Kunto | super_admin | Semua: Structure & Access, Team, Otomasi, Catalog |
| `U01003` | Nandar | admin | Chief of Operational, recruitment & maintenance |
| `U01009` | Vestika | supervisor | HR Supervisor: approval laporan, HR Desk, hiring |
| `U01034` | Rahmah | user | Tim: daily report, My Bite, tugas |
| `U01039` | Indra | user | Intern: akses terbatas |
| `U02001` | Tuan Rumah Contoh | user | Tuan Rumah: tombol Presensi, daily report |

Masuk di `/ubu-maker` memakai kolom **Employee ID** (bukan email). Untuk berpindah peran, logout lalu login dengan ID lain.

Akun Tuan Rumah adalah akun contoh development dengan kategori HR `Tuan Rumah`. Pencatatan presensi ke Google Sheets tetap memerlukan konfigurasi dan pemetaan akun sesuai [panduan Presensi](PRESENSI.md).

## 5. Yang tidak tersedia secara lokal

Fitur berikut butuh layanan eksternal dan **tidak** aktif tanpa kredensial. Semuanya gagal dengan pesan yang jelas, bukan error diam-diam:

| Fitur | Yang dibutuhkan | Perilaku lokal |
|---|---|---|
| Chat AI (Ask Ubu) | Secret `OPENAI_API_KEY` | `"AI belum tersedia. Silakan hubungi WhatsApp Ubu."` (HTTP 503) |
| Pemulihan password | Apps Script ter-deploy + `UBU_APPS_SCRIPT_URL` + `UBU_AUTOMATION_SECRET` | `"Pemulihan email belum aktif..."` (HTTP 503) |
| Undangan / notifikasi HR | Apps Script yang sama | Notifikasi tetap tersimpan di `maker_notifications` (in-app) |
| Penandaan AI | `OPENAI_API_KEY` | Tombol AI disembunyikan |

Untuk mengaktifkan chat AI, buat file `.env.local` (sudah masuk `.gitignore`):

```
OPENAI_API_KEY=sk-...
```

Sumber Apps Script tersedia di `public/automation/ubu-team.gs`. Email memerlukan deployment milik `ubu.maker@gmail.com` dan uji pengiriman nyata; konfigurasi environment saja belum membuktikan email aktif.

## 6. Apa yang boleh dan tidak boleh diubah

- **`.wrangler/state/`** — database lokal. Aman dihapus; `pnpm db:reset` akan membangun ulang.
- **`.sites-runtime/wrangler-local.jsonc`** — konfigurasi D1 lokal, dibuat otomatis oleh `scripts/seed-local.mjs`. Berisi `database_id` placeholder, bukan kredensial produksi.
- **Jangan pernah** menaruh kredensial produksi di repo. `OPENAI_API_KEY`, `UBU_APPS_SCRIPT_URL`, `UBU_AUTOMATION_SECRET`, dan `UVI_IMPORT_KEY` hanya dibaca dari environment.

## 7. Memecahkan masalah

**Halaman publik balas 500 dengan "no such table: reviews"**
Database lokal belum disiapkan. Jalankan `pnpm db:reset`.

**Login selalu gagal**
Akun belum ada. Jalankan `pnpm db:reset`, lalu login dengan Employee ID (bukan email) dan password `UbuDemo2026`.

**Port 5173 sudah dipakai**
`pnpm dev` sudah berjalan di terminal lain, atau ada proses Node yang tertinggal:

```bash
taskkill //F //IM node.exe
```

**Ingin mengulang dari nol**

```bash
pnpm db:reset
```

## 8. Verifikasi

Build produksi dan anggaran aset:

```bash
pnpm build
node tests/build.mjs
```

Pemeriksaan lengkap untuk kode sekarang:

```bash
pnpm typecheck
pnpm typecheck:frontend
pnpm lint
pnpm test
pnpm check:catalog
pnpm check:generated
```

Tes memakai D1 terisolasi dan fixture sintetis; tidak memerlukan email atau layanan produksi. Catatan kegagalan baseline lama ada dalam dokumen refactor sebagai riwayat, bukan ekspektasi hasil saat ini.

Maker mendukung bookmark `/ubu-maker#/daily/mine` dan `/ubu-maker#/hr-desk/pending`. Recovery memakai fragment terpisah dan didahulukan sebelum router. Pemeriksaan JavaScript masih bertahap: `core.js` dan `password-toggle.js` memakai `// @ts-check`, view lain memiliki JSDoc `Member` dan aturan ESLint untuk import/global/escaping.

Untuk melihat izin lokal: `pnpm db:inspect capabilities`. Setelah reset, `pnpm db:seed` mengisi akun dan default capability. Jangan memakai akun contoh atau password development di lingkungan lain.
