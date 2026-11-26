# COMPLEX — Backend Laravel (overlay)

Folder ini berisi **hanya berkas yang kita tulis**, untuk ditimpakan ke proyek Laravel baru (Laravel 11/12, PHP >= 8.2, ekstensi pgsql, gd, sodium/argon2 bawaan).
Skema database tetap milik `../db/*.sql` — Laravel TIDAK membuat tabel (tanpa migration, tanpa Eloquent untuk tabel inti).

## Pasang
```bash
composer create-project laravel/laravel complex-api && cd complex-api
composer require intervention/image
rm database/migrations/*.php                 # migrasi bawaan (users/cache/jobs) bentrok dengan skema kita
cp -r <repo>/complex_db_DRAFT/laravel/{bootstrap,config,routes,app,tests} .       # timpa
cat <repo>/complex_db_DRAFT/laravel/.env.complex.example >> .env                  # lalu rapikan/ubah duplikat
php artisan key:generate
# php.ini untuk unggahan: upload_max_filesize=6M, post_max_size=24M
php artisan serve
```
Database: `DB=complex DEV=accounts ./scripts/migrate.sh` lalu `ALTER ROLE complex_app WITH LOGIN PASSWORD '...'`.

## Yang sengaja BERBEDA dari Laravel biasa
- Tidak memakai session/Auth/CSRF bawaan Laravel: autentikasi = cookie `sid` opaque (DB hanya menyimpan SHA-256) -> `fn_session_user()`; CSRF = header `X-CSRF-Token` + cek `Origin`.
- Setiap request berakun berjalan di transaksi dengan `app.user_id` (`App\Support\Db::as`) agar RLS PostgreSQL bekerja. Jangan memakai `DB::` di luar pembungkus itu untuk data pengguna.
- Hanya query terparameter (`?`). bytea dikirim sebagai hex + `decode(?, 'hex')`.
- Satpam mengubah status laporan hanya lewat `fn_security_set_report_status`.

## Modul dashboard

Lapor, Kebersihan, Fasilitas, Keamanan, SIGAP, Notifikasi, Komunitas, Profil, iuran, Pesan, dan Lapor Tamu memakai rute Laravel di [routes/api.php](routes/api.php). Skema baru memakai migrasi 01–15. Untuk database yang sudah berjalan, terapkan [migrasi 14](../db/14_dashboard_integration.sql) jika belum terpasang, lalu jalankan [migrasi 15](../db/15_direct_messages.sql) sebagai pemilik database sebelum memperbarui aplikasi.

Lihat [skenario dan cara menjalankan pengujian QA](../docs/TESTING.md#serah-terima-qa-laravel).
