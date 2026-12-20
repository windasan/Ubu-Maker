# Email verifikasi pegawai

Sesuai perubahan yang diminta pengguna, email verifikasi pegawai dikirim melalui Apps Script khusus milik **cyborged30s@gmail.com**. Pemulihan password tetap memakai pengirim/CC pada aturan recovery dan konfigurasi otomasi yang terpisah.

Sumber Apps Script: `public/automation/ubu-hr-email.gs`. Deploy sebagai pemilik tersebut, Execute as Me, akses Anyone. Semua POST wajib ditandatangani HMAC, bertimestamp, dan hanya menerima tindakan verifikasi/test/status. Secret `UBU_HR_EMAIL_SECRET` harus sama antara Script Properties dan secret runtime Worker. URL Web app `/exec` disimpan sebagai `UBU_HR_EMAIL_APPS_SCRIPT_URL`. Jangan taruh nilai secret dalam kode publik, query string, log, atau chat.

Tautan verifikasi menuju `https://ubu.team.cryed.cloud/ubu-maker#verify=…`. Token berada dalam fragment dan tidak dikirim sebagai query string. Password sementara dikirim melalui email tujuan dan tidak dikembalikan ke browser. Server memeriksa konfigurasi sebelum membuat password atau mengubah status undangan. Pengiriman dengan undangan yang masih berlaku ditolak untuk mencegah kirim ganda.

Jika konfigurasi belum tersedia, HR Work menampilkan status layanan belum aktif dan menonaktifkan tombol email. Respons JSON 503 yang sudah memberikan penjelasan ditampilkan sebagai pesan layanan, bukan dianggap sebagai koneksi terputus. Gangguan jaringan atau respons yang tidak bisa dibaca tetap meminta HR memuat ulang daftar sebelum mencoba lagi.

Pada 20 Desember 2026, deployment dan status HMAC pengirim sudah diverifikasi. Satu email test dikirim ke **cyborged30s@gmail.com**, dan pengguna mengonfirmasi penerimaannya. Uji ini tidak mengirim ulang undangan pegawai dan tidak mengubah password atau akun pegawai. Pengiriman undangan pegawai berikutnya dilakukan oleh HR dari aplikasi.
