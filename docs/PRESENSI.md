# Presensi Tuan Rumah di Ubu Maker

Implementasi ini membawa alur staf dari [Crystedd/Presensi-Ubu-Villa](https://github.com/Crystedd/Presensi-Ubu-Villa/tree/658315acda110543a28f1c869f996dee8d0f3c67) ke `/ubu-maker#/attendance`: masuk, pulang, foto kamera, lokasi, jadwal mingguan/Time Off, riwayat sendiri, dan pengajuan izin. Tidak ada login/PIN presensi kedua. Dashboard admin aplikasi asal tidak dipindahkan ke menu Maker.

**Status:** deployment khusus presensi dibuat sebagai `cyborged30s@gmail.com`, permintaan HMAC ke deployment Google berhasil diverifikasi, dan konfigurasi lokal tersimpan. Staf uji terpisah beserta pemetaan `seed-host` / `U02001` berhasil ditulis melalui Apps Script dan statusnya dibaca dari Maker. Absen masuk/pulang dengan kamera dan GPS nyata belum diuji; area villa uji masih memerlukan koordinat dari pengelola. Tombol tampil untuk Tuan Rumah meskipun layanan belum diaktifkan; halaman menjelaskan bahwa pengelola perlu menghubungkannya. Tidak ada catatan kehadiran palsu atau fallback yang mengaku berhasil.

## Akses

Maker membaca `hr_roster` untuk akun yang sedang login. Hanya roster aktif berkategori `Tuan rumah`, `Tuan Rumah`, atau `Villa …` yang memperoleh akses. Kategori Office/Internship, roster nonaktif, akun tanpa roster, demo, dan preview ditolak. Jabatan admin/super admin atau divisi bernama Tuan Rumah tidak memberi pengecualian. Gate onboarding tetap berlaku.

Setiap endpoint `attendance/*` memeriksa ulang hak akses tersebut. Member ID, nama, staf, villa, dan waktu tidak diambil dari isian browser. Foto dan riwayat hanya milik akun sendiri, dengan `no-store`; foto tidak ditaruh di cache service worker, public/R2, atau URL Drive publik.

## Menyiapkan Apps Script (pemilik: cyborged30s@gmail.com)

Pemeriksaan read-only pada 18 Desember 2026 terhadap konfigurasi aplikasi asal berhasil mengakses spreadsheet **Presensi Villa**. Header `staff`, `log_presensi`, `settings`, `foto`, dan `izin` cocok dengan bridge ini; gunakan `UBU_PRESENSI_LOG_SHEET=log_presensi`. Kredensial asal adalah OAuth Google Drive, belum menyediakan deployment Apps Script atau secret HMAC. Akun OAuth dan pemilik spreadsheet adalah `cyborged30s@gmail.com`; pengguna telah memilih akun tersebut sebagai pemilik khusus presensi. Token OAuth aplikasi asal tidak disalin ke runtime Maker.

Paket penyiapan lokal tersedia di `.sites-runtime/presensi-apps-script/`: `ubu-attendance-webapp.gs` dan `ubu-attendance.gs`, manifest dengan layanan Sheets v4, dan `script-properties.json` berisi pilihan spreadsheet asli. Folder ini diabaikan Git dan tidak dipublikasikan. Secret HMAC khusus presensi sudah disiapkan dalam file lokal yang diabaikan Git; otorisasi pengelolaan Apps Script juga sudah diberikan oleh akun pemilik. Proyek **Ubu Maker Presensi - Development** telah dibuat dan sumber diunggah sebagai `cyborged30s@gmail.com`. Script Properties dan struktur tambahan spreadsheet sudah diinisialisasi melalui Apps Script pemilik. Deployment final dan pemetaan staf uji `Tuan Rumah Contoh (UJI)` ke akun lokal `U02001` sudah terverifikasi. Villa uji bernama `Villa Uji Ubu Maker`; koordinat geofence masih diperlukan sebelum absen masuk/pulang dapat digunakan.

1. Masuk ke Google Apps Script sebagai **cyborged30s@gmail.com**. Buat proyek khusus presensi, lalu tambahkan kode terbaru dari `public/automation/ubu-attendance-webapp.gs` dan `public/automation/ubu-attendance.gs` sebagai dua file pada proyek yang sama. Jangan sertakan `ubu-team.gs`, yang memiliki endpoint otomasi email tersendiri. Pemeriksaan akun pemilik menolak akun lain.
2. Aktifkan **Services → Google Sheets API v4** pada proyek tersebut. Akses spreadsheet harus tersedia untuk akun pemilik. Gunakan OAuth pemilik hanya untuk menyiapkan proyek Apps Script. Runtime Maker cukup memakai URL deployment dan secret HMAC presensi, tanpa service-account key, PIN, OAuth client secret, atau refresh token aplikasi lama.
3. Set Script Properties:

   | Property | Isi |
   |---|---|
   | `UBU_ATTENDANCE_SECRET` | Secret minimal 32 karakter, sama dengan environment server Maker |
   | `UBU_PRESENSI_SPREADSHEET_ID` | ID spreadsheet presensi yang telah dipilih pengelola |
   | `UBU_PRESENSI_LOG_SHEET` | Opsional, default `presensi`; nama **satu tab** untuk baca dan tulis |

4. Jalankan `setupUbuPresensi`. Fungsi membuat tab yang belum ada dan memeriksa header tab lama; tidak menimpa header/data yang tidak cocok. Jika ada perbedaan, tinjau dan cadangkan spreadsheet sebelum menyesuaikan strukturnya.
5. Isi pemetaan akun pada tab `maker_members`:

   | member | employee | staff_id | active |
   |---|---|---|---|
   | ID member Maker | Employee ID Maker | Kolom `id` pada tab `staff` | `TRUE` |

   Kedua identitas Maker wajib cocok dan satu staf hanya boleh punya satu pemetaan aktif. Tidak ada pencocokan otomatis lewat nama atau nomor telepon. Untuk database development, identitas publik akun dapat dilihat dengan `pnpm db:inspect --sql "SELECT id,employee,nickname FROM members"`. Akun contoh hanya boleh dipetakan ke staf uji terpisah, bukan staf asli; pemetaan development saat ini memakai `Tuan Rumah Contoh (UJI)` dan `Villa Uji Ubu Maker`.
6. Pada tab `staff`, akun tujuan harus `role=staff`, `aktif=TRUE`, dan memiliki `villa`. Jam kerja dan JSON `jadwal_mingguan` tetap mengikuti format aplikasi asal. Jika kosong, jam masuk/pulang memakai setting global, kemudian default 08:00/17:00. Hari `time_off: true` tidak menerima presensi dan tidak menghasilkan alpha otomatis.
7. Pada `settings`, isi `geofence:<nama villa>` dengan JSON `{"lat":-7.8,"lng":110.3,"radius":100}` menggunakan **koordinat villa sebenarnya**. Contoh ini hanya bentuk data. Radius yang diterima 10–1000 meter. Presensi ditolak bila area belum dikonfigurasi.
8. Deploy ulang Web app: **Execute as Me**, akun pemilik di atas, akses **Anyone**. Semua permintaan tetap wajib bertanda tangan HMAC, timestamp, dan nonce. Server Maker menggunakan `UBU_ATTENDANCE_APPS_SCRIPT_URL` berupa URL `/exec` dan `UBU_ATTENDANCE_SECRET`. Jangan menaruh secret dalam file publik atau query string.
9. Uji dengan akun Tuan Rumah yang sudah dipetakan: status/jadwal/villa, kamera dan lokasi, masuk, reload, riwayat/foto, serta pulang. Verifikasi baris `presensi`, `foto`, dan `maker_presensi_audit` di spreadsheet. Periksa bahwa akun Office/Internship tidak mendapat tombol dan ditolak jika membuka URL langsung. Baru setelah deployment dan uji nyata inilah layanan boleh dinyatakan aktif.

Tidak ada trigger berkala, ChatGPT scheduled task, Cloudflare cron, atau email baru yang dibuat oleh fitur ini. Seluruh pemrosesan Google Sheets berjalan melalui Apps Script milik pemilik yang ditentukan.

Konfigurasi presensi terpisah dari otomasi email: `UBU_ATTENDANCE_APPS_SCRIPT_URL` dan `UBU_ATTENDANCE_SECRET` tidak mengaktifkan atau mengubah pengiriman email pemulihan.

## Struktur dan konsistensi data

- `staff`, `settings`, `presensi`, `foto`, dan `izin` mempertahankan urutan kolom aplikasi asal. Tambahan: `maker_members` untuk pemetaan eksplisit dan `maker_presensi_audit` untuk bukti bertanda tangan.
- Source asal membaca `log_presensi` pada satu helper tetapi menulis ke `presensi`. Pilih tab kanonis melalui `UBU_PRESENSI_LOG_SHEET`; implementasi ini tidak menggabungkan kedua tab secara diam-diam. Salin/rekonsiliasi riwayat lama hanya setelah ditinjau pengelola.
- Log, foto, dan audit dikomit bersama dalam satu `Sheets.Spreadsheets.batchUpdate`. Script Lock mencegah duplikasi antarrequest Maker, dan `operationId` membuat pengiriman identik dapat diulang tanpa menambah baris. Setelah respons jaringan yang tidak pasti, UI meminta pengguna memeriksa status, bukan mengirim otomatis lagi.
- Jika aplikasi lama tetap digunakan untuk menulis langsung ke sheet yang sama, tulisannya tidak mengikuti Script Lock Maker. Saat beralih, hentikan jalur penulisan lama atau arahkan semua penulis ke bridge yang sama; jangan menganggap lock lintas aplikasi sudah tersedia.
- Foto JPEG dikompres di browser sampai maksimal 45.000 karakter data URL dan disimpan privat pada tab `foto`, sesuai jalur fallback spreadsheet aplikasi asal. Bukti diakses melalui endpoint Maker yang memeriksa pemilik. Riwayat foto Drive lama tidak dipublikasikan atau diunduh otomatis.
- Caption pada foto dibuat di browser sebagai informasi tampilan. Waktu/villa, hasil validasi lokasi, hash SHA-256 foto, dan signature audit berasal dari server. Watermark piksel di server, deteksi emulator/IP, dan rekognisi wajah dari sistem lain tidak diklaim tersedia. GPS browser tetap merupakan bukti yang dapat dimanipulasi oleh perangkat, bukan attestation fisik.
- Challenge GPS terikat pada akun, sesi, villa, dan jenis masuk/pulang, berlaku 90 detik. Server memeriksa minimal tiga sampel segar dengan rentang minimal 1,5 detik, akurasi maksimal 100 meter, kecepatan yang masuk akal, dan geofence dengan toleransi akurasi maksimal 30 meter.
- Pengajuan izin berstatus `menunggu`; tidak otomatis menyetujui izin. Keputusan tetap melalui pengelola/aplikasi admin yang menggunakan spreadsheet yang sama. Fitur ini tidak menambah perhitungan payroll/alpha, perubahan jadwal otomatis, atau dukungan shift lintas tanggal.

## Verifikasi lokal

`tests/attendance-api.mjs` menjalankan Worker/D1 terisolasi dengan bridge ke Apps Script yang dimock. `tests/attendance-script.mjs` menguji kode `.gs` yang sama menggunakan spreadsheet dan Sheets batch tiruan: pemilik, pemetaan, lokasi/challenge, duplikasi, kegagalan batch, retry, foto/riwayat privat, dan izin.

Tes ini tidak melakukan deployment atau menulis ke Google Sheets nyata. Tidak diperlukan migrasi D1 baru.

Verifikasi implementasi: **29/29 suite lulus**, typecheck server dan cakupan frontend lulus, ESLint 0 error (31 warning legacy), build dan build/e2e lulus, serta generator/katalog tetap konsisten. Chrome headless dengan data uji juga memverifikasi tombol Tuan Rumah, kamera/foto/lokasi/pengiriman, pelepasan kamera, riwayat, izin, keadaan belum aktif, dan penolakan Office/Internship/demo/preview; 0 exception JavaScript dan 0 kegagalan pemuatan modul. Suite integrasi otomatis memakai fixture/mock. Pemeriksaan live tambahan berhasil membuka Maker dan login `U02001`, membaca status serta riwayat melalui deployment Google milik `cyborged30s@gmail.com`, dan memastikan challenge masuk ditolak saat area belum ditetapkan. Penulisan staf uji/pemetaan dilakukan melalui Apps Script dan terverifikasi dari Maker; foto/absen masuk-pulang nyata belum diuji.
