# Ubu Team — Refactoring Plan

Status: **dikerjakan sebagian; verifikasi lokal hijau**

Catatan pelaksanaan terbaru: [REFACTOR-PROGRESS-2026-12-16.md](REFACTOR-PROGRESS-2026-12-16.md). Checklist yang belum dicentang tetap pekerjaan terbuka; tidak ada deploy produksi.
Target branch: `refactor/structure` (dari `main`)
Prinsip: **pindahkan dulu, ubah perilaku belakangan.** Setiap langkah harus bisa direview dan di-rollback.

---

## Legenda

- `[ ]` belum
- `[~]` sedang dikerjakan
- `[x]` selesai (verifikasi lulus)
- `[!]` terblokir — butuh keputusan owner

---

# Plan 1 — Restrukturisasi File & Folder

> Tujuan: membuat struktur file mengikuti standar Next.js (folder `app/`, `components/`, `lib/`) **tanpa mengubah perilaku aplikasi**.
> Setiap sub-plan adalah satu commit atau satu PR kecil.

## 1.0 Persiapan (WAJIB — blocker untuk semua langkah lain)

Kode saat ini tidak bisa direview: baris sepanjang 2.439 karakter di `lib/ubu-api.ts`, 3.343 di `lib/report-api.ts`, 4.882 di `public/maker.js`. Refactor tanpa formatting menghasilkan diff yang mustahil diverifikasi.

- [x] Tambahkan Prettier sebagai devDependency + file `.prettierrc`
- [x] Format `lib/`, `app/`, `public/*.js`, `scripts/`, `tests/`
- [x] **Commit terpisah** (`:art: chore: format with prettier`) —_diff besar tapi mekanis
- [x] Pastikan `node tests/build.mjs` tetap lulus setelah format
- [x] Catat baseline: jumlah baris, ukuran `public/`, hasil semua test

> ⚠️ Jangan
 gabungkan commit format dengan refactor fungsional. Selalu pisahkan.

## 1.1 Pisahkan `public/` — aset statis vs logika frontend

**Target:**
```
public/           # HANYA aset: favicon, icons/, assets/, manifest, robots, sitemap, sw.js, *.html
components/
  public/         # app.js, catalog.js, portal.js, upgrade.js, compact.js, chat.js, pwa.js
  maker/          # maker.js, reports.js, hr-desk.js, hiring.js, ... (20 file)
  styles/         # style.css, v2.css, portal.css, upgrade.css, compact.css, maker.css
```

- [x] `git mv public/{app,catalog,portal,upgrade,compact,chat,pwa}.js components/public/`
- [x] `git mv public/{maker,reports,hr-desk,hiring,...}.js components/maker/`
- [x] `git mv public/*.css components/styles/`
- [x] Perbarui semua `<script src>` / `<link href>` di `public/maker.html`, `public/owner-maintenance.html`, `public/offline.html`
- [x] Perbarui `scripts/prepare-public.cjs` (baca dari `components/public/`)
- [x] Perbarui `tests/build.mjs` (daftar file anggaran JS+CSS)
- [x] Verifikasi: `node tests/build.mjs` lulus (anggaran < 200 KB)

> ⚠️ `public/*.js` dimuat via `<script>` non-module. Memindah file **tidak** mengubah urutan muat — jaga urutan tag persis.

## 1.2 Pecah `lib/ubu-api.ts` → route table

**Target:**
```
lib/api/
  _router.ts       # route table + dispatcher
  _context.ts      # json/fail/auth/limited/log/password/hash (helper bersama)
  auth.ts          # login, logout, me, password/*, reset, register, profile
  people.ts        # employees, team, team/update, team/reset
  catalog.ts       # catalog, chat
  hr.ts            # hr-desk/*, hr-work/*, hiring/*, staff-transition/*
  reports.ts       # reports/*, activity-log
  people-ops.ts    # onboarding/*, employee-card/*, surveys/*, elevate/*
  org.ts           # organization/state, chief/*, quiz/*
  misc.ts          # maintenance/*, creative/*, owner-review/*, automation/*
```

- [x] Ekstrak helper ke `lib/api/_context.ts` (tidak mengubah logika)
- [x] Ubah if-chain menjadi tabel `{ prefix, methods, handler, auth }`
- [x] **Perhatikan urutan**: `preview/` dievaluasi sebelum blok lain; `makerDemo()` mengintervensi sebelum autentikasi. Pertahankan urutan persis.
- [x] Uji: `node tests/auth.mjs`, `node tests/reports.mjs`, `node tests/hr-desk-hiring.mjs`

**Selesai 16 Desember 2026.** `lib/ubu-api.ts` (1.079 baris) dihapus dan diganti
`lib/api/`. `lib/api/_router.ts` memegang tabel rute dalam urutan dispatch asli,
dibagi dua: `EARLY_ROUTES` (9 rute yang menjawab sebelum gate onboarding) dan
`ROUTES` (37 rute sisanya). `_context.ts` memegang helper bersama; `auth`,
`people`, `catalog`, `hr`, `reports`, `people-ops`, `org`, dan `misc` memegang
handler. Tiap rute mendeklarasikan `path`/`prefix`, `method`, `auth` (`member`
atau daftar peran), dan `gate` bila handler butuh onboarding gate eksplisit.

Tiga detail yang tidak terlihat dari daftar di atas dan harus dijaga:

1. **Daftar `NO_GATE`** berisi 12 path yang melewati onboarding gate. Path lain
   tetap digate untuk anggota yang login dan onboardingsnya belum selesai.
2. **`elevate/push` dan `notifications/subscribe`** harus dievaluasi sebelum
   prefix `elevate/`, kalau tidak keduanya tertangkap prefix tersebut.
3. **`preview/` hanya menjawab GET**; method lain jatuh ke 404.

`tests/api-routes.mjs` mengunci urutan tabel, daftar `NO_GATE`, dan 46
resolusi path. Verifikasi: 20 suite, 13 lulus dan 7 gagal — ketujuhnya gagal
identik pada baseline yang tidak dimodifikasi (terbukti lewat `git stash`).
`tsc` tetap 91 diagnostic.

## 1.3 Pisahkan query D1 dari handler

**Target:**
```
lib/data/
  members.ts  sessions.ts  reports.ts  hr.ts  recruitment.ts  hiring.ts  elevate.ts  ...
```

- [x] Setiap file data exporting fungsi query, tanpa `Response` / HTTP concerns
- [x] Handler di `lib/api/` memanggil `lib/data/`, tidak pernah `db.prepare()` langsung
- [x] Constraint: **tidak mengubah SQL**

## 1.4 Samakan skema: 25 tabel runtime → drizzle

**Fakta:** 25 tabel ada hanya lewat `CREATE TABLE IF NOT EXISTS` runtime dan **absen** dari `db/schema.ts`. `db/schema.ts` dekoratif — tidak ada file yang mengimpor `db/index.ts`.

- [x] Daftarkan 25 tabel runtime: `hr_changes`, `hiring_positions`, `hiring_candidates`, `hiring_events`, `hiring_web_ai_submissions`, `maker_notifications`, `recruitment_submissions`, `recruitment_reviews`, `maintenance_policy`, `maintenance_owner`, `chief_decisions`, `creative_cards`, `studio_details`, `studio_entries`, `bite_push`, `bite_push_key`, `maker_card_tokens`, `maker_demo_accounts`, `maker_demo_sessions`, `maker_survey_answers`, `maker_survey_config`, `quiz_oct26`, `quiz_oct26_shared`, `hr_person_details`, `hr_revisions`
- [x] Tambahkan ke `db/schema.ts`
- [x] Buat migrasi drizzle baru
- [~] Hapus `CREATE TABLE IF NOT EXISTS` dari hot path — **mulai dari yang paling jarang berubah**
- [x] Backward-compatible: migrasi tidak boleh menghapus kolom/tabel lama
- [x] Uji: seluruh test

## 1.5 Buang dependensi mati

- [x] Hapus `components/ui/` (61 file shadcn — tidak ada React yang dirender)
- [x] Hapus `hooks/use-mobile.ts` (hanya dipakai `sidebar.tsx` yang mati)
- [x] Hapus `app/chatgpt-auth.ts` (tidak pernah dipakai)
- [x] Hapus `app/globals.css` **atau** aktifkan dengan benar — jangan biarkan file hantu
- [x] Hapus `lib/utils.ts` (`cn`) kalau tak terpakai
- [x] Hapus `lib/connectors.ts` + `connector-contract.mts` + `connector-errors.mts` + `connector-preview.d.ts` kalau fitur connector belum dipakai ? dipertahankan: digunakan worker dan preview
- [~] Dari `package.json`: `next`, `react`, `react-dom`, `react-server-dom-webpack`, `@vitejs/plugin-react`, `@vitejs/plugin-rsc`, `recharts`, `radix-ui`, `vaul`, `cmdk`, `react-day-picker`, `date-fns`, `next-themes`, `class-variance-authority`, `tailwind-merge`, `@radix-ui/*`, `@shadcn/react`, `@base-ui/react`
- [ ] Hapus `next.config.ts` (runtime bukan Next.js) — atau pertahankan hanya bila `vinext` membutuhkannya
- [x] Verifikasi `pnpm install` bersih + `node tests/build.mjs` lulus
- [x] Dokumentasikan di README bahwa stack = vanilla + vinext, bukan Next.js

## 1.6 Rapikan route Next.js

- [ ] `app/(public)/page.tsx` → `/`
- [ ] `app/(public)/villas/page.tsx` → `/villas`
- [ ] `app/(public)/ubuvilla/[id]/page.tsx` → `/ubuvilla/:id`
- [ ] `app/(public)/burujvilla/[id]/page.tsx` → `/burujvilla/:id`
- [ ] `app/(public)/about/page.tsx` → `/about`
- [ ] `app/(public)/blog/page.tsx` + `blog/[slug]/page.tsx`
- [ ] `app/ubu-maker/layout.tsx` + `page.tsx` → `/ubu-maker` (route privat)
- [ ] `app/api/[...path]/route.ts` — satu-satunya handler API, tetap
- [ ] Verifikasi: `tests/build.mjs` memeriksa 8 path utama — jalankan setelah tiap perpindahan

> ⚠️ `lib/public-pages.json` (376 KB) masih dipakai `app/[[...path]]/route.ts`. Setelah restrukturisasi, harus ada **build step** yang menghasilkannya, atau halaman publik pindah ke JSX.

## 1.7 Hilangkan duplikasi sumber katalog

**Fakta:** 3 sumber kebenaran — `lib/catalog.json` (30 entri), `public/catalog.js` (79 KB, global `properties`), dan hasil prerender di `public-pages.json`. `prepare-public.cjs` menulis `public-pages.json`/`sitemap.xml`/`robots.txt` tapi **tidak** menulis `catalog.js`.

- [x] `prepare-public.cjs` menulis `components/public/catalog.js` dari `lib/catalog.json`
- [x] Tambahkan verifikasi drift (lihat Plan 3) — CI gagal bila keduanya berbeda
- [x] Pastikan urutan muat: `catalog.js` **sebelum** `app.js` (app.js memakai global `properties`)

## 1.8 Aturan `public/` untuk aset

- [x] Hanya aset non-JS: `favicon.*`, `icons/`, `assets/`, `manifest.webmanifest`, `robots.txt`, `sitemap.xml`, `sw.js`, `*.html`
- [x] `sw.js` (service worker) tetap di `public/` — path-nya relatif root dan tidak boleh berubah
- [x] Caret: `sw.js` meng-cache `/offline.html` dan icons — jangan pindahkan tanpa ubah `SAFE`

**Checkpoint Plan 1:** `node tests/build.mjs` lulus, semua 21 test lulus, `pnpm install` bersih, tidak ada perubahan perilaku yang terlihat pengguna.

---

# Plan 2 — Pecah `lib/ubu-api.ts` jadi Route Table

> Tujuan: ganti if-chain 40-prefix dengan tabel rute yang deklaratif dan bisa diuji.

## 2.1 Bentuk route table

```ts
type Route = {
  prefix: string;
  methods: ('GET' | 'POST')[];
  handler: (ctx: RequestContext) => Promise<Response> | Response;
  auth?: 'none' | 'member' | 'super_admin' | 'admin';
  onboardingGate?: boolean;   // blokir sampai password + konfirmasi selesai
};
```

- [x] Definisikan tipe `RequestContext` (req, path, body, files, db, user)
- [x] Susun `ROUTES: Route[]` dari seluruh prefix yang ada
- [x] Dispatcher: cocokkan `path` → route → validasi method → auth → handler

## 2.2 Ketat: auth sebagai properti route

**Today:** setiap handler memanggil `auth(req)` sendiri — mudah lupa.
**Target:** auth dideklarasikan di tabel; `preview/` dan `owner/reset` jadi route dengan `auth` eksplisit (bukan pengecualian).

- [x] Audit semua route: adakah yang bisa diakses tanpa auth?
- [x] `owner-review/*` memang token-based (tanpa sesi) — dokumentasikan kenapa
- [x] `catalog` GET memang publik — konfirmasi ini disengaja
- [x] `home-visits` POST — publik, cek apakah perlu auth

## 2.3 Header `oai-authenticated-user-*` — konfirmasi produksi

**Risiko baseline, sudah ditutup:** `owner/reset` dahulu mengizinkan reset password `super_admin` dari header identitas. Endpoint kini selalu menolak dengan 403; pemilik memakai token recovery email seperti anggota lain. Stripping header di edge belum diverifikasi, tetapi tidak lagi menjadi dasar reset password.

- [!] Konfirmasi platform stripping header client di produksi (tidak lagi dipakai untuk reset; bypass ditutup)
- [x] Jika tidak dijamin: hapus bypass dan wajibkan bukti kepemilikan email melalui token sekali pakai
- [x] Uji request Miniflare dengan header palsu: **403**, hash password tidak berubah; pengujian host produksi tidak dijalankan

## 2.4 Uji route table

- [!] Test: setiap route menolak method yang tidak diizinkan (405) — ditunda; status 404 lama dipertahankan dan diuji
- [x] Test: setiap route non-publik menolak tanpa session (401)
- [x] Test: `preview/` tetap menolak non-super_admin
- [x] Test: `makerDemo()` masih intervensi sebelum auth untuk path demo

**Checkpoint Plan 2:** tidak ada perubahan status HTTP untuk path mana pun.

---

# Plan 3 — Model Permission: buang identitas hardcoded

> Tujuan: `U01002`, `U01003`, `U01009` tidak lagi tertulis di 20+ file.

## 3.1 Inventarisasi

Inventaris sebelum migrasi 0009 (lihat Plan 8 untuk implementasi terbaru):
| Capability | Sumber | File |
|---|---|---|
| Chief | `['U01001','U01002','U01003']` | lib/chief.ts |
| Owner (super_admin) | `u.employee==='U01002' && u.role==='super_admin'` | lib/hr-access.ts |
| HR supervisor | `u.employee==='U01009'` | lib/hr-access.ts |
|-employment manage | `['U01002','U01003']` | lib/employment.ts |
| Recruitment view | `['U01002','U01003','U01009','U01019']` | lib/recruitment.ts |
| Employee card | `['U01002','U01003','U01009']` | lib/employee-card.ts |
| Villa sender | `['U01002','U01003','U01009','U01032']` | lib/hr-work.ts |
| Maintenance | `['U01003','U01019']` | lib/maintenance.ts |
| Quiz | `['U01001','U01003','U01002']` | lib/october-quiz.ts |
| Pilot employees | `['U01002','U01003','U01019','U01009']` | lib/employee-onboarding.ts |

- [ ] Buat tabel kapabilitas: nama → daftar file → expressi
- [x] Tentukan mana yang **permanen** (mis. owner tunggal) vs **dinamis** ( Chief, HR supervisor)

## 3.2 Pindahkan ke data

- [x] Tambah kolom flag di `report_people` (atau tabel `capabilities` baru)
- [ ] Seed capability existing saat migrasi — **idempotent**, jangan ganggu data lain
- [ ] Ganti helper: `canChief(u)` → baca flag dari DB

## 3.3 Hapus literal

- [x] Bersihkan `lib/chief.ts`, `hr-access.ts`, `employment.ts`, `recruitment.ts`, `employee-card.ts`, `hr-work.ts`, `maintenance.ts`, `october-quiz.ts`, `creative-studio.ts`, `employee-onboarding.ts`
- [ ] Bersihkan literal di query SQL (`m.employee IN ('U01001','U01002','U01003')` → subquery ke tabel kapabilitas)
- [ ] `lib/october-followups.ts` & `october-quiz.json` — ini **data kuis**, bukan permission; biarkan, tapi pisahkan ke `lib/data/`

## 3.4 Verifikasi

- [x] `node tests/staff-groups.mjs`, `tests/chief.mjs`, `tests/recruitment.mjs`, `tests/organization.mjs`
- [ ] Uji manual: setiap kapabilitas tetap bisa/tidak bisa sesuai tabel 3.1

**Checkpoint Plan 3:** tabel kapabilitas berubah → akses berubah sesuai desain (ini perilaku, dokumentasikan eksplisit).

---

# Plan 4 — CI & Tooling

> Tujuan: hentikan regresi sebelum deploy.

## 4.1 Type checking

- [x] `pnpm typecheck` = `tsc --noEmit`
- [x] Tutup error yang ada
- [~] Perbaiki tipe `any` bertahap: `db:any` → `D1Database`, `u:any` → `Member`, `b:any` → `unknown` + validator
- [x] Tambahkan validator input (zod sudah terpasang) di boundary: `lib/api/_context.ts`

## 4.2 Test runner

- [x] Ganti 21 skrip manual → satu runner (`node --test` atau vitest)
- [x] `pnpm test` menjalankan semuanya
- [x] Pisahkan: unit / integration (Miniflare) / e2e (build + dispatch)

## 4.3 Pipeline CI

Buat `.github/workflows/ci.yml`:

- [x] `pnpm install --frozen-lockfile`
- [x] `pnpm typecheck`
- [x] `pnpm lint`
- [x] `pnpm test`
- [x] `pnpm build`
- [x] `node scripts/prepare-public.cjs` → `git diff --exit-code lib/public-pages.json public/sitemap.xml public/robots.txt` → **gagal kalau stale**
- [x] `node scripts/check-catalog-drift.mjs` — bandingkan `lib/catalog.json` vs `components/public/catalog.js`

## 4.4 Pre-commit hook

- [x] `lint-staged`: format + lint file yang di-staged
- [x] Hook menolak commit bila `public-pages.json` berubah tapi `prepare-public.cjs` tidak dijalankan

## 4.5 Observability

- [x] Tambahkan request-id per request, propagasi ke log
- [x] Log error saat ini tertelan jadi pesan generik — log stack internal (tanpa data sensitif)
- [ ] Pertimbangkan Sentry / Cloudflare Tail Worker untuk error tracking
- [x] **Jangan** log: token reset, password, header auth, data KTP

**Checkpoint Plan 4:** CI hijau pada commit baseline.

---

# Plan 5 — Routing Internal & Perbaikan Routing Publik

> Tujuan: URL internal bisa di-back-button & di-bookmark; URL publik konsisten.

## 5.1 Router internal

**Baseline sebelum Plan 8:** `/ubu-maker` tidak punya router. Hanya 3 param hash: `verify`, `reset`, `activate`. Semua view = fungsi yang tulis `root.innerHTML`.

- [x] Tambahkan router hash-based minimal: `#/dashboard`, `#/daily`, `#/reports`, `#/hr-desk`, `#/profile`, `#/team`
- [x] Back/forward button bekerja
- [x] Refresh di sub-view tidak kehilangan state
- [x] Pertahankan: token di fragment (`verify`/`reset`/`activate`) **tidak boleh** masuk history atau analytics

## 5.2 Konsistensi URL publik

**Fakta:** dua lapis tak konsisten — SEO path (`/ubuvilla/nara`) vs navigasi hash (`#/stay/nara`). Hash tak pernah masuk sitemap.

- [x] Putuskan: History API (`/ubuvilla/nara`) atau hash — dan samakan SSR + client
- [x] Jika History API: server harus melayani path SPA (fallback) — sudah ada lewat `[[...path]]`
- [x] Pastikan `#/booking/...` (alur konfirmasi) tidak bocor ke halaman terindeks

## 5.3 Halaman 404 & error

- [x] Public: halaman 404 branded (sekarang teks polos `Not found`)
- [x] Public: 500 branded
- [x] Internal: 403/401 punya tampilan jelas (sekarang pesan API mentah)

## 5.4 Perbaiki penghapusan villa inactive (rapuh)

**Risiko:** status `inactive` dihapus dari HTML prerender via regex `<article class="card"><a href="...">` di `app/[[...path]]/route.ts`. Kalau markup berubah, **kartu villa non-aktif tetap tampil** ke publik.

- [x] Ganti dengan penanda eksplisit di HTML (mis. `data-villa-id`) atau render dari data, bukan regex
- [x] Tambah test: villa `inactive` tidak muncul di `/villas` maupun halaman detail (test sudah ada di `tests/build.mjs` — perkuat)

**Checkpoint Plan 5:** tidak ada perubahan URL yang sudah di-index.

---

# Plan 6 — Pembersihan & Audit Keamanan

## 6.1 Audit authorization menyeluruh

- [ ] Setiap endpoint API: verifikasi butuh auth + cek role/capability
- [ ] Cek kebocoran data antar-divisi (report_people, profile, media)
- [ ] `media/:id/:kind` — sudah ada `readAllowed`; uji ulang tiap role
- [ ] `profile/unlock` — verifikasi flow unlock + versi

## 6.2 Preview mode

- [x] `preview/` mengizinkan super_admin berpindah identities (hr, hr-team, staff) — dokumentasikan sebagai fitur, bukan kebocoran
- [ ] Pastikan `preview/` **tidak** bisa menulis ke data produksi
- [ ] Audit log: preview tidak boleh jadi bypass jejak audit

## 6.3 Rate limit

- [ ] Audit endpoint tanpa limit: `me`, `catalog`, `employees`, `team`
- [ ] `employees`/`team` sudah butuh auth — cukup
- [ ] Rate limit berbasis IP (`cf-connecting-ip`) — cek behavior di balik proxy/CDN

## 6.4 Data & privasi

- [x] Pastikan data HR tidak masuk: response AI, cache service worker, sitemap, log
- [x] `sw.js` — verifikasi hanya cache `/offline.html` + icons
- [ ] Retensi: `resets`, `sessions`, `limits` — apakah ada cleanup job?
- [ ] `employment_events` / `report_events` — retensi audit HR

## 6.5 Housekeeping

- [x] Hapus `README.md` yang usang (banyak klaim kadaluarsa) — pecah: `README.md` (ringkas) + `docs/`
- [x] `docs/` ← tempatkan file checklist ini + catatan keputusan
- [x] Update README: stack sebenarnya (vanilla + vinext, bukan Next.js)
- [ ] Cek konsistensi `scripts/editorial-guidelines.md` & `scripts/editorial-sources.json` dengan realita

**Checkpoint Plan 6:** audit security selesai, tidak ada temuan terbuka.

---

# Urutan Eksekusi

```
Plan 1 (restrukturisasi)  ← wajib pertama, fondasi semua
   ├─ 1.0 Format (blocker)
   ├─ 1.1 Pisah public/
   ├─ 1.2 Pecah ubu-api.ts
   ├─ 1.3 Pisah query
   ├─ 1.4 Drizzle schema
   ├─ 1.5 Buang dependensi mati
   ├─ 1.6 Rapikan app/
   ├─ 1.7 Dedupe katalog
   └─ 1.8 Aturan public/

Plan 2 (route table)      ← butuh 1.2
Plan 4 (CI)              ← butuh 1.0 + 1.5 (tsc/lint harus jalan)
Plan 3 (permission)      ← butuh 1.4 (butuh tabel kapabilitas)
Plan 5 (routing)         ← butuh 1.6
Plan 6 (audit)           ← butuh 2 + 3 + 5
```

**Catatan:** Plan 4 (CI) idealnya menyusul 1.0 — pipeline baru bisa mengunci regresi selama 1.1–1.6. Pertimbangkan menjalankan **1.0 → 4 → 1.1 → 1.2 → …**

---

# Aturan Commit

- Satu sub-plan = satu commit (atau PR kecil kalau perlu review)
- Format commit: `refactor(scope): deskripsi singkat`
- Setiap commit harus lulus: `pnpm typecheck && pnpm test && pnpm build`
- **Jangan** campur refactor dengan perubahan perilaku — pisahkan ke commit berikutnya
- Wajib di anotasi bila mengubah perilaku: `[!]` tandai di checklist

# Risiko & Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Kehilangan asset path saat `git mv` | Public 404 | Uji `tests/build.mjs` tiap commit |
| Urutan `<script>` berubah | JS error diam-diam | Jaga urutan tag; cek `app.js` butuh `properties` dari `catalog.js` |
| Otorisasi berubah saat refactor | Kebocoran data | `tests/auth.mjs`, `tests/hr-desk-hiring.mjs`, `tests/staff-groups.mjs` wajib lulus |
| `public-pages.json` stale | SEO rusak | CI `git diff --exit-code` (Plan 4) |
| Migrasi drizzle merusak data | Data hilang | Backup D1 dulu; migrasi additive saja; uji di Miniflare |
| Format commit sangat besar | Review berat | Perlu persetujuan eksplisit owner sebelum push |

# Keputusan Owner yang Dibutuhkan

- [!] **Format 1.0 menghasilkan diff besar.** Setuju commit diformat terpisah & di-review terpisah?
- [!] **Buang dependensi mati** termasuk `next`/`react`? Apakah ada rencana migrasi ke React ke depan? Kalau ya, jangan buang — pindahkan ke branch terpisah.
- [!] **Pindah ke History API vs hash** untuk URL publik? Affects SEO & URL yang sudah di-index.
- [!] **Apakah `connector-contract` akan dipakai?** Kalau ya, jangan hapus di 1.5.
- [!] **Retensi data HR** — berapa lama `report_events` / `employment_events` disimpan?


## Verifikasi pelaksanaan 16 Desember 2026

Query langsung di lib/api sudah diekstrak; query dalam modul domain lama masih terbuka. Migrasi 0008 diuji di D1 terisolasi, belum diterapkan ke produksi. Lima initializer tabel sudah dihapus; dua puluh masih dipertahankan untuk kompatibilitas.

Route group/JSX (1.6), capability dinamis (Plan 3), router internal Maker (5.1), retensi audit HR, dan audit keamanan total belum selesai. React/RSC tetap diperlukan Vinext; menghapus seluruh daftar dependensi awal akan merusak build. Status metode lama dipertahankan; tidak ada migrasi massal ke 405.

Perubahan perilaku eksplisit: owner/reset berbasis header ditutup; recovery pemilik memakai token email. Body JSON non-object menjadi 400. Halaman error publik menjadi HTML branded. Detail dan hasil pengujian ada pada dokumen pelaksanaan.


# Plan 8 ? Kelanjutan sesi Claude, 18 Desember 2026

- [x] Selesaikan ES modules Maker, shared API/session/DOM helper, import map berversi, dan ESLint pencegah global/escape/identitas akses baru. Halaman owner review dan QR/vendor tetap mempertahankan kontrak script sendiri. Script publik tetap klasik untuk prerender VM.
- [x] Fondasi JSDoc + pemeriksaan strict opt-in melalui `pnpm typecheck:frontend`, kontrak `MemberSafe` bersama server, CI, serta tes bahwa typo dan field kredensial ditolak.
- [~] Perluasan `// @ts-check` ke semua view lama: core/router dan password toggle selesai; tidak memakai `@ts-nocheck` atau mematikan strict pada server.
- [x] Registry/router `#/`, Back/Forward, restore sub-tab laporan dan pending HR, guard formulir laporan, tampilan akses terbatas/tidak ditemukan, serta prioritas recovery sebelum request dan saat hashchange.
- [x] Dua puluh capability defaults, tabel D1/migrasi 0009, seed idempotent, `me.caps`, pemeriksaan izin backend/frontend dan kondisi SQL yang setara. Default per capability hanya dipakai jika belum ada override; `granted=0` tidak dipulihkan oleh seed.
- [x] Identitas untuk isi kuis/roster/preview target dipisahkan dari izin. Peran, assignment HR, onboarding, unlock profil dan rute owner/reset yang dinonaktifkan tetap dipertahankan.
- [ ] Layering 24 modul domain lama tetap pekerjaan opsional berikutnya; belum diubah menjadi `lib/domain/`.

Perubahan perilaku yang disengaja: [!] grant/revoke D1 berlaku pada request berikutnya tanpa mengganti sesi; [!] URL internal kini mencatat navigasi; [!] ekstraksi CV memperbaiki handler yang sebelumnya menunggu fungsi helper alih-alih hasil PDF. Tidak ada perubahan hak akses massal pada seed awal. Migrasi 0009 harus diterapkan sebelum menjalankan kode pada database lama.

Ruang lingkup verifikasi dan bukti akhir dicatat pada addendum 18 Desember di [dokumen pelaksanaan](REFACTOR-PROGRESS-2026-12-16.md). Tidak ada deploy/push/commit atau koneksi Sites produksi dalam kelanjutan ini.
