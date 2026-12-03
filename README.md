# COMPLEX-WEB

Portal warga dan pengurus kompleks. Browser dan API Laravel disajikan dari origin yang sama dengan PostgreSQL sebagai penyimpanan data.

## Menjalankan dari hasil clone

Siapkan Bash, PHP 8.2+ dengan `pdo_pgsql`, `mbstring`, GD dan Argon2id, Composer, dan PostgreSQL 15+ yang sudah berjalan (16 disarankan). Jalankan perintah berikut dari root repo pada instance PostgreSQL lokal khusus QA. Isi `PGHOST`, `PGPORT`, dan `PGUSER` sesuai instalasi. User setup perlu izin superuser untuk membuat skema, ekstensi, dan role.

```bash
DB=complex_qa MODE=accounts bash complex_db_DRAFT/scripts/setup_local.sh
bash complex_db_DRAFT/scripts/prepare_laravel.sh ../complex-api
```

Buka `../complex-api/.env`. Isi `DB_URL` dengan nilai `DATABASE_URL` dari `complex_db_DRAFT/.env.local`, lalu salin nilai `OTP_PEPPER`. Siapkan runtime dengan menjalankan ulang skrip dan nyalakan server.

```bash
bash complex_db_DRAFT/scripts/prepare_laravel.sh ../complex-api
cd ../complex-api
php artisan serve --host=127.0.0.1 --port=8000
```

Buka [COMPLEX lokal](http://127.0.0.1:8000/index.html). Akun admin demo adalah `admin@complex.test` dan kata sandinya `Complex#Test2026`. Pilih **Kelola akun** di Beranda untuk membuka panel pengurus. Panel ini juga bisa menerbitkan pengumuman, menambahkan acara, membuat tagihan, serta mengatur petugas dan shift. OTP demo ada di `storage/logs/laravel.log`.

Di panel pengurus, buka bagian pengumuman atau acara untuk mengedit, menarik pengumuman, atau membatalkan acara. Untuk iuran, pilih satu rumah, semua rumah terdaftar dalam satu blok, atau seluruh kompleks. Penerbitan massal melewati rumah yang sudah memiliki tagihan pada periode yang sama.

Lihat [akun uji lainnya](complex_db_DRAFT/docs/SETUP_LOCAL.md#3-akun-uji-hanya-lokal), [rangkaian tes QA](complex_db_DRAFT/docs/TESTING.md), dan [konfigurasi Laravel untuk hosting](complex_db_DRAFT/laravel/README.md).
