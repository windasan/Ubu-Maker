# Addendum Tinjauan — 15 Desember 2026

**Pelengkap:** [REVIEW-2026-12-14-ADDENDUM.md](REVIEW-2026-12-14-ADDENDUM.md) · [REVIEW-UBU-MAKER-2026-12-13.md](REVIEW-UBU-MAKER-2026-12-13.md) · checkout `ubu-team`, branch `main`
**Status:** dokumen ini mencatat **hasil pelaksanaan** butir A, B, D dan H dari addendum 14 Desember, bukan temuan baru. Addendum 14 Desember tidak dihapus dan tidak diubah; dokumen ini tidak menggantikannya.

---

## Ringkasan

| # | Temuan 14 Des | Status 15 Des | Bukti |
|---|---|---|---|
| A | Dua skema URL: 27 halaman menunjuk canonical ke beranda | **Selesai** | 66 halaman path-form, 0 tautan `href="#/"`, 0 duplikatif |
| B-1 | Password bocor lewat query string draft WhatsApp | **Selesai** | Draft tidak lagi memuat password; response API bersih |
| B-2 | Token aktivasi di response API dan query string `wa.me` | **Terbuka** | Lihat "Residual" di bawah |
| D | Reset token tidak dicabut pada dua jalur | **Selesai** | Tiga jalur kini mencabut token lama |
| H | Nondeterminisme output prerender | **Selesai** | Dua build berurutan byte-identik |

---

## A. Skema URL berbasis path — selesai

Corpus prerender naik dari **38 ke 66 halaman**. Setiap halaman kini punya path, `canonical`, `og:url`, `title`, dan satu entri `sitemap.xml`.

Mekanismenya:

1. `components/public/app.js` — tabel `PAGE_PATHS` memetakan nama rute ke path (`about` → `/about`, `offers/new` → `/offers/new`, …). `route()` membaca `location.pathname` lebih dulu, `location.hash` hanya sebagai fallback untuk tautan lama. `render()` menulis `canonical`, `og:url`, dan `document.title` sesuai rute aktif.
2. Navigasi sisi klien memakai `pushState` + satu klik ter-delegasi, jadi perpindahan halaman tidak memuat ulang dokumen.
3. `scripts/prepare-public.cjs` merender corpus per path dan tidak lagi menyuntikkan `replaceState` yang pernah mengubah address bar jadi `/about#/about`.
4. Tautan `#/` yang tersisa di corpus: **0**. Hash kini khusus untuk alur transaksional yang harus bertahan setelah reload (`#/booking/…`).

Tautan lama `#/about/story` tetap resolve, lalu dikanonicalkan ke `/about/story` dengan `history.replaceState` — jadi alamat lama yang sudah dibagikan atau terindeks tidak rusak.

### Temuan turunan: 4 kelompok halaman kembar

Pengujian dedup menemukan bahwa override di `compact.js` (`about`), `portal.js` (`experience`), dan `upgrade.js` (`help`, `offers`) **membuang parameter `sub`**, sehingga sub-halaman berkolaps ke induknya:

| Sebelum | Sesudah |
|---|---|
| `/help` = `/help/contact` | `/help` dan `/help/contact` berbeda |
| `/experience` = `/experience/local` | `/experience`, `/experience/local`, `/experience/extras`, `/experience/events` berbeda |
| `/offers` = `/offers/new` = `/offers/stay` | `/offers`, `/offers/new`, `/offers/stay` berbeda |
| `/about` = `/about/story` | `/about` dan `/about/story` berbeda |

Perbaikannya: setiap override meneruskan sub-halaman ke implementasi sebelumnya (`if (sub) return previousX(sub);`) alih-alih menggantinya.

Catatan: `/legal/privacy`, `/legal/terms`, `/legal/cookies` **tidak** kembar — detektor awal salah menormalkan teks panjang, keketigaannya memang berbeda.

**Catatan arsitektur untuk langkah berikutnya:** rantai override (`catalog.js` → `app.js` → `portal.js` → `upgrade.js` → `compact.js`) bekerja dengan menimpa binding global, dan **paling belakang menang**. Setiap file yang menimpa harus meneruskan sub-rutenya sendiri; ini sumber kelas bug "halaman kembar" dan akan muncul lagi setiap kali halaman baru ditambahkan.

---

## B-1. Password tidak lagi ada di draft WhatsApp — selesai

`lib/hr-work.ts` tidak lagi membuat password sementara untuk anggota tanpa email. Badge SQLite `invite_hash` diisi `whatsapp-activation`, sama seperti alur `staff-transition` yang sudah patuh: anggota membuka tautan aktivasi dan **membuat password sendiri**.

Akibatnya password sementara:

- tidak ada di query string `wa.me`,
- tidak ada di body response API,
- tidak pernah dibuat sama sekali untuk kanal WhatsApp.

Yang tersisa di response adalah tautan aktivasi 24 jam — lihat Residual.

---

## D. Pencabutan reset token — selesai

| Jalur | Perubahan |
|---|---|
| `password/forgot` | Token lama dihapus sebelum token baru diterbitkan (`DELETE FROM resets WHERE member=?` + insert dalam satu batch) |
| `team/reset` | Sama |
| `owner/reset` | Batch itu kini memuat `DELETE FROM resets WHERE member=?` — tautan pemulihan yang masih hidup tidak boleh bertahan setelah password berubah |

---

## H. Nondeterminisme prerender — selesai

`scripts/prepare-public.cjs` kini memakai jam tetap (`FIXED_MS`), `TZ=Asia/Jakarta`, dan `Math.random` ber-seed yang disuntikkan ke dalam `vm`. Dua build berurutan menghasilkan `lib/public-pages.json` dan `public/sitemap.xml` yang **byte-identik**, sehingga gate CI `git diff --exit-code` tidak lagi flaky.

---

## Residual: token undangan 24 jam masih ada di body response dan query string

Aturan AGENTS.md berbunyi: *"Keep reset tokens and passwords out of logs, API responses and query strings."* secara harfiah mencakup **reset token** dan **password** — keduanya sudah bersih. Token undangan 24 jam (single-use) adalah kredensial lain, dan masih muncul di dua tempat:

1. query string `wa.me` (`?text=…#activate=token`), dan
2. body response API undangan.

Batasannya struktural: Apps Script hanya bisa mengirim email, dan proyek ini tidak punya pengirim WhatsApp sisi server, jadi tanpa integrasi baru, kanal WhatsApp apa pun harus menyertakan tautan dalam body pesan.

Pilihan yang tersedia (keputusan pemilik):

| Opsi | Dampak |
|---|---|
| Undangan hanya lewat email | Token hilang dari respons API sepenuhnya; anggota tanpa email butuh proses manual |
| Integrasi WhatsApp Business API | Pesan dikirim dari server, token tidak pernah masuk response |
| Exception tertulis dan terbatas | Didokumentasikan, berlaku hanya untuk token undangan 24 jam |

Rekomendasi: **opsi 1** — undangan hanya lewat email. Semua recovery email pada proyek ini sudah berjalan lewat Apps Script, jadi aturan "email hanya ke alamat terdaftar, CC tetap, dari ubu.maker@gmail.com" sudah terbukti, dan onboarding WhatsApp bisa tetap memakai `staff-transition` yang token aktivasinya sudah dipatuhi.

---

## Verifikasi

| Pemeriksaan | Hasil |
|---|---|
| `node scripts/run-framework.mjs build` | OK |
| `node tests/build.mjs` | PASS (66 halaman, tanpa tautan `href="#/"`, tanpa duplikat, determinisme byte-identik) |
| `node tests/public-routing.mjs` | PASS (24 path, tautan legacy, `#main` bukan rute, `clientRoute()`) |
| `node tests/employee-onboarding.mjs` | PASS |
| `node tests/hr-desk-hiring.mjs` | PASS |
| `node tests/staff-transition.mjs` | PASS |
| `node tests/reports.mjs` | PASS |
| `tests/auth.mjs`, `tests/readiness-employment.mjs`, `tests/team-automation.mjs`, `tests/private-profile.mjs` | FAIL — **sama dengan baseline** yang tidak dimodifikasi (dibuktikan dengan `git stash`) |
| `tsc --noEmit` | 91 diagnostic, identik dengan baseline |
| `prettier --check` | bersih pada 9 file yang disentuh |
| `eslint` | 48 error / 9 warning, **identik dengan baseline** pada file yang disentuh |

Empat suite yang gagal sudah diuji ulang pada working tree tanpa perubahan apa pun: `readiness-employment` dan `team-automation` **tetap gagal** di sana, begitu pula `auth` dan `private-profile` yang README catat sudah gagal pada baseline. Jadi tidak ada regresi dari pekerjaan ini.

---

*Semua angka berasal dari pengukuran langsung terhadap checkout `ubu-team` branch `main` pada 15 Desember 2026. Perubahan belum di-commit.*
