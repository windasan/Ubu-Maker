# Menjalankan Ubu Team secara lokal

Panduan ini untuk menjalankan kode **tanpa akses ke database produksi, OpenAI, atau Google Apps Script**. Semua data yang dibuat bersifat lokal dan dapat dihapus kapan saja.

## 1. Persiapan

```bash
pnpm install
```

Node.js minimal versi 22.13.0. `pnpm` versi 11.25.0.

## 2. Siapkan database lokal

```bash
pnpm db:reset      # hapus data lokal lama, jalankan migrasi, isi data contoh
```

Perintah ini:

1. Menjalankan seluruh migrasi di `drizzle/*.sql` ke database D1 lokal
   (disimpan di `.wrangler/state/`, tidak pernah menyentuh database produksi).
2. Membuat 25 tabel tambahan yang biasanya dibuat otomatis saat halaman
   tertentu dibuka — sehingga skema lokal sama persis dengan produksi.
3. Membuat akun contoh, penugasan staff, status katalog, dan kebijakan organisasi.

Untuk mengisi ulang tanpa menghapus: `pnpm db:seed`.

Hasil akhir: **48 tabel**, semua siap dilihat.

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

Untuk membuat ulang tabel yang hilang saja: `pnpm db:schema`.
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

Masuk di `/ubu-maker` memakai kolom **Employee ID** (bukan email). Untuk berpindah peran, logout lalu login dengan ID lain.

## 5. Yang tidak tersedia secara lokal

Fitur berikut butuh layanan eksternal dan **tidak** aktif tanpa kredensial. Semuanya gagal dengan pesan yang jelas, bukan error diam-diam:

| Fitur | Yang dibutuhkan | Perilaku lokal |
|---|---|---|
| Chat AI (Ask Ubu) | Secret `OPENAI_API_KEY` | `"AI belum tersedia. Silakan hubungi WhatsApp Ubu."` (HTTP 503) |
| Pemulihan password | Apps Script ter-deploy + `UBU_APPS_SCRIPT_URL` + `UBU_AUTOMATION_SECRET` | `"Pemulihan email belum aktif..."` (HTTP 503) |
| Undangan / notifikasi HR |/apps Script yang sama | Notifikasi tetap tersimpan di `maker_notifications` (in-app) |
| Penandaan AI | `OPENAI_API_KEY` | Tombol AI disembunyikan |

Untuk mengaktifkan chat AI, buat file `.env.local` (sudah masuk `.gitignore`):

```
OPENAI_API_KEY=sk-...
```

Untuk mengaktifkan email, lihat bagian "Ubu Team automation" di [README.md](../README.md). Butuh proyek Apps Script milik `ubu.maker@gmail.com` yang sudah di-deploy.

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

Beberapa suite test sudah gagal pada kode baseline (sebelum ada perubahan) dan bukan tanggung jawab setup lokal:

- `tests/auth.mjs` — gagal pada assertion login (401 !== 200)
- `tests/team-automation.mjs` — gagal karena konfirmasi email Apps Script tidak tersedia
- `tests/build.mjs` — assertion anggaran JS+CSS publik gagal (255.595 byte vs anggaran 200.000 byte)

Suite yang lulus tanpa layanan eksternal: `tests/organization.mjs`, `tests/staff-groups.mjs`.
