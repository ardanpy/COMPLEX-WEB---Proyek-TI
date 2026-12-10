# COMPLEX — Laravel

Folder ini berisi kode Laravel COMPLEX. Skrip [prepare_laravel.sh](../scripts/prepare_laravel.sh) menyiapkan runtime Laravel 12 dan menyalin kode serta frontend. Untuk instalasi QA dari hasil clone, ikuti [panduan repo](../../README.md).

## Konfigurasi hosting

- Siapkan PostgreSQL 15+ dengan ekstensi sesuai skema di [db](../db). Untuk database kosong, jalankan `DB=complex bash complex_db_DRAFT/scripts/migrate.sh` sebagai pemilik database, tanpa nilai `DEV`. Atur password role `complex_app`, gunakan role tersebut pada `DB_URL`, dan buat akun admin pertama dengan [skrip bootstrap](../scripts/create_admin.sh). Untuk database yang sudah berjalan, terapkan [migrasi 14](../db/14_dashboard_integration.sql) jika belum terpasang, lalu [migrasi 15](../db/15_direct_messages.sql).
- Jalankan skrip persiapan terhadap direktori Laravel di luar checkout. Atur `APP_ENV=production`, `APP_DEBUG=false`, `COOKIE_SECURE=true`, serta `APP_URL` dan `ALLOWED_ORIGIN` ke origin HTTPS yang sama. Buat `OTP_PEPPER` dengan `openssl rand -hex 32`. Untuk pengiriman OTP, isi `MAIL_MAILER=smtp`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, dan alamat `MAIL_FROM_ADDRESS` yang diizinkan penyedia email. Jalankan kembali skrip setelah mengisi konfigurasi.
- Arahkan document root ke `public/` di runtime Laravel. Sajikan file frontend dan arahkan URL lainnya ke `public/index.php` melalui web server dengan PHP-FPM. Jalankan skrip persiapan sebagai akun layanan aplikasi dan beri web server akses baca ke `public/`. Set `TRUSTED_PROXIES` ke alamat reverse proxy jika dipakai. Gunakan penyimpanan persisten untuk data PostgreSQL dan `storage/app/private` Laravel. Atur PHP `upload_max_filesize=6M` dan `post_max_size=24M`.
- Dari alamat HTTPS, uji login, penerimaan email aktivasi dan reset password, serta penyimpanan unggahan setelah aplikasi dimulai ulang. Gunakan [skenario QA](../docs/TESTING.md) untuk memeriksa alur utama.

## Autentikasi dan data

Autentikasi menggunakan cookie sesi `sid` dan header `X-CSRF-Token`. Transaksi untuk data pengguna memasang `app.user_id` melalui `App\Support\Db::as` sebelum mengakses tabel yang dilindungi RLS. Skema dipasang menggunakan skrip SQL repo.
