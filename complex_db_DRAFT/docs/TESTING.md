# Pengujian COMPLEX-WEB

## Serah terima QA Laravel

Ikuti [panduan menjalankan Laravel dari hasil clone](../../README.md). Untuk skema yang baru, jalankan migrasi standar dengan `DEV=accounts` pada database QA kosong. Untuk database yang sudah berjalan, terapkan [migrasi 14](../db/14_dashboard_integration.sql) jika belum terpasang, lalu [migrasi 15](../db/15_direct_messages.sql) sebagai pemilik database. Gunakan `psql -v ON_ERROR_STOP=1 -f` dengan path masing-masing berkas.

Buka [halaman login lokal](http://127.0.0.1:8000/index.html) dengan [akun uji](SETUP_LOCAL.md#3-akun-uji-hanya-lokal). Akun Satpam `satpam@complex.test` memakai password demo yang sama.

| Modul | Uji yang dapat diulang |
|---|---|
| Login dan Beranda | Login sebagai dua warga, admin, dan Satpam. Buka jadwal acara, lalu pastikan halaman terlindungi meminta login setelah sesi diakhiri. |
| Lapor | Kirim laporan dan muat ulang. Ubah status dari Keamanan sebagai Satpam. Buka progres dari akun pelapor dan cek isolasi antarwarga. |
| Kebersihan | Kirim laporan sampah. Ubah jam jadwal sebagai admin dan pastikan warga menerima perubahan setelah muat ulang. |
| Fasilitas | Coba formulir ambulans dan mushola. Buat pengajuan lapangan yang bertabrakan, tolak persetujuan kedua, dan batalkan pengajuan sebagai pemilik. |
| Komunitas | Terbitkan posting dengan foto. Dari akun kedua, baca, sukai, dan tulis komentar. Uji akses penghapusan, lalu cek foto posting yang dihapus. |
| Notifikasi | Lihat notifikasi dari transaksi nyata, ganti kategori, tandai dibaca, lalu cek perubahan pada badge. |
| Profil dan iuran | Ubah nama, unggah foto, periksa riwayat, dan ubah password. Unggah bukti iuran sebagai warga dan verifikasi sebagai admin. |
| SIGAP | Tutup dialog untuk membatalkan sebelum pengiriman. Kirim satu peringatan demo, cek pencegahan duplikasi, dan selesaikan dari akun Satpam. |
| Keamanan | Absen masuk dan pulang dengan foto sebagai Satpam, lalu cek jadwal petugas. |
| Lapor Tamu | Mulai dari halaman login. Isi laporan, muat ulang, lalu akhiri atau batalkan dari browser. Periksa riwayat, pengumuman publik, privasi sesi, dan daftar tamu aktif di halaman Keamanan. |
| Pesan | Cari penerima dari dua akun warga, kirim dan balas pesan, buka dari notifikasi, lalu periksa tanda baca. Periksa bahwa admin di luar percakapan tidak memperoleh isi pesan dan Satpam bisa membuka halaman Pesan. |
| Panel pengurus | Dari Beranda admin, buat rumah dan akun warga, ubah status, serta reset password sementara. Terbitkan pengumuman, jadwalkan acara, buat tagihan, dan atur shift. Cek hasil dari akun warga dan pastikan akses panel terbatas pada admin. |
| Pengumuman, acara, dan tagihan massal | Edit pengumuman, lalu tarik dan cek Beranda, Notifikasi, serta halaman tamu. Jadwalkan ulang acara dalam WIB, lalu batalkan dan cek Beranda warga. Buat tagihan per blok dan seluruh kompleks, lalu ulangi untuk memeriksa bahwa nominal tagihan lama tetap sama dan tidak ada duplikat. |

### Hasil praserah terima

- Chromium lulus 18 skenario pada Laravel dan PostgreSQL demo yang disiapkan dari awal. Tes memakai akun warga, admin, Satpam, dan sesi tamu terpisah.
- Regresi PostgreSQL lulus 214 pemeriksaan skema dan 73 pemeriksaan Satpam. PHPUnit lulus 4 tes dengan 10 asersi pada runtime Laravel baru.

### Menjalankan browser end-to-end

Buat database demo terpisah dengan `DEV=accounts` dan jalankan [fixture browser](../tests/dashboard_fixture.sql) sebagai pemilik database. Fixture mengaktifkan Sari dan menyediakan dua tagihan, empat acara, serta pengumuman publik dan internal. Arahkan `DB_URL` Laravel ke database itu, gunakan penyimpanan berkas terpisah, dan set `ALLOWED_ORIGIN` sama dengan alamat server QA.

Tes memerlukan Node.js dan Playwright dengan Chromium. Jika Playwright dipasang di lokasi terpisah, isi `COMPLEX_PLAYWRIGHT_MODULE` dengan path paket. `COMPLEX_CHROME_BIN` dapat menunjuk ke Chrome lokal. Dari root worktree, jalankan perintah berikut dengan port server QA.

```bash
COMPLEX_QA_URL=http://127.0.0.1:8013 COMPLEX_QA_DEMO=1 node complex_db_DRAFT/tests/dashboard_e2e.cjs
```

Pakai database demo baru untuk setiap eksekusi karena tes mengubah status tagihan, laporan, dan password. Tes memberi jeda agar akun yang berbagi satu IP tidak melampaui batas permintaan dalam satu menit.

Gunakan formulir login untuk uji OTP. Pada runtime lokal `MAIL_MAILER=log`, OTP masuk ke log Laravel.

## Menjalankan tes database di lokal

Rangkaian tes database **membangun database sementara sendiri** dari nol, jadi database kerja Anda (`complex`) tidak tersentuh.

| Tes | Perintah | Isi | Hasil yang diharapkan |
|---|---|---|---|
| Skema & keamanan (SQL) | `bash tests/run.sh` | 214 asersi langsung di PostgreSQL | `LULUS: 214   GAGAL: 0   ERROR-TAK-TERDUGA: 0` |
| Alur login backend (Python) | `bash tests/run_sim.sh` | 55 asersi: login, OTP, lupa password, tamu anonim, beranda per peran, injeksi, hak akses | `LULUS 55 / 55` |
| Role Satpam (SQL) | `bash tests/run_security.sh` | 73 asersi absensi, laporan, dan batas akses | `SECURITY  LULUS: 73   GAGAL: 0   ERROR-TAK-TERDUGA: 0` |

## 1. Prasyarat
1. PostgreSQL 16 berjalan (lihat `docs/SETUP_LOCAL.md` bagian 1).
2. Akses **superuser** (tes membuat/menghapus DB dan role). Untuk Docker: `export PGHOST=localhost PGPORT=5432 PGUSER=postgres PGPASSWORD=postgres`.
3. Hanya untuk simulasi login, pustaka Python:
```bash
pip install -r requirements-dev.txt      # psycopg[binary], argon2-cffi
```
Jika memakai `sudo -u postgres` (instalasi langsung di Linux), pustaka harus terpasang untuk Python yang dipakai user itu (`sudo pip install -r requirements-dev.txt`, tambahkan `--break-system-packages` jika diminta).

## 2. Tes skema & keamanan (SQL)
```bash
# Docker / user Anda sudah superuser:
bash tests/run.sh
# Ubuntu, PostgreSQL terpasang langsung:
sudo -u postgres bash tests/run.sh
```
Yang terjadi: `dropdb/createdb complex_test` → migrasi 01–07 + data demo (`DEV=1`) → `tests/test_schema.sql` → ringkasan. Setiap baris `PASS`/`FAIL` dicetak, bagian dipisah `=== X. ... ===`.

| Bagian | Yang diuji |
|---|---|
| A | constraint & trigger guard (role, admin terakhir, format email/hash, dll.) |
| B | validasi fasilitas & anti-bentrok jadwal |
| C | laporan, notifikasi otomatis, SIGAP, lockout login |
| D | audit append-only, tidak membocorkan hash password |
| E | payload SQL injection diperlakukan sebagai data (query terparameter) |
| F | hak akses minimal role `complex_app` |
| G | RLS: isolasi data antar warga |
| H | login pra-autentikasi sebagai aplikasi |
| J | OTP: kedaluwarsa, 5 salah → terkunci, replay tiket, batas per jam, reset oleh admin |
| K | tamu tanpa akun: sesi anonim, hanya lewat fungsi, berita komplek saja, Lapor Tamu 24 jam, anti-spam, isolasi, notifikasi, kedaluwarsa & purge, beranda per peran |
| I | anonimisasi data pribadi |

Opsi: `DB=nama_lain bash tests/run.sh` untuk nama DB sementara berbeda. Kode keluar `0` bila semua lulus (cocok untuk CI).

## 3. Simulasi alur login backend (Python)
```bash
bash tests/run_sim.sh                       # atau: sudo -u postgres bash tests/run_sim.sh
```
Yang terjadi: DB baru `complex_login` + akun uji (`DEV=accounts`) → `tests/login_sim.py` menjalankan alur seperti backend sungguhan (Argon2id, sesi, OTP dengan "outbox" email palsu, HMAC pepper acak per jalan) dengan role `complex_app`.

Catatan penting:
- Simulasi **mengubah data** (mis. budi ganti password). Karena itu `run_sim.sh` selalu membuat DB baru. Jangan jalankan `login_sim.py` langsung dua kali pada DB yang sama.
- DSN dapat diganti: `COMPLEX_TEST_DSN="dbname=... host=..." python3 -I tests/login_sim.py` (DB harus hasil `DEV=accounts`).

## 4. Membaca hasil
- `PASS` / `FAIL` per asersi; ringkasan di baris terakhir.
- `!!` di depan baris (run.sh) = error SQL tak terduga, biasanya akibat migrasi atau tes diubah. Periksa pesan di bawahnya.
- Jika `GAGAL > 0`, jalankan ulang dan simpan keluaran: `bash tests/run.sh > hasil.txt 2>&1`, lalu cari `FAIL`.

## 5. Menambah tes
- SQL: tambahkan di `tests/test_schema.sql` memakai helper `t.assert(kondisi, 'deskripsi')`, `t.fails('deskripsi', $q$SQL$q$, 'potongan pesan error')`, dan `t.works('deskripsi', $q$SQL$q$)`. Untuk menguji sebagai aplikasi: `SET ROLE complex_app;` lalu `SELECT set_config('app.user_id','<uuid>',false);`, dan `RESET ROLE;` setelahnya.
- Python: tambahkan `check("deskripsi", kondisi)` di `tests/login_sim.py`. Untuk "memajukan waktu" ubah `created_at` **dan** `expires_at` bersama-sama lewat koneksi `owner` (CHECK DB menolak jika hanya salah satu).
- Wajib dijalankan ulang kedua rangkaian setiap kali mengubah file di `db/`.

## 6. Masalah umum
| Gejala | Solusi |
|---|---|
| `MIGRASI GAGAL` | server mati / bukan superuser / versi PostgreSQL < 15; cek `psql -d postgres -c "select version()"` |
| `permission denied to create database` | gunakan superuser (`PGUSER=postgres`) |
| `ModuleNotFoundError: psycopg` atau `argon2` | `pip install -r requirements-dev.txt` (untuk Python milik user yang menjalankan) |
| `connection refused` | server belum hidup: `docker compose up -d` / `brew services start postgresql@16` / `sudo pg_ctlcluster 16 main start` |
| `database "complex_test" is being accessed by other users` | tutup sesi psql/GUI yang membuka DB itu |
| Simulasi gagal di "warga aktif login" | DB tidak segar (sudah pernah dijalankan); gunakan `run_sim.sh`, bukan `login_sim.py` langsung |

## 6. Cara klik-saja (Linux desktop)
`./scripts/uji_semua.sh` atau klik dua kali `Jalankan-Tes-COMPLEX.desktop` (pertama kali: klik kanan -> *Allow Launching* / *Izinkan dijalankan*).
Menyalakan PostgreSQL via Docker, menyiapkan venv Python, menjalankan tes skema, login, dan security, lalu menyimpan hasil di `hasil-tes/`
(`...-BARIS-GAGAL.txt` berisi hanya baris yang gagal). Prasyarat satu kali: `sudo pacman -S docker docker-compose postgresql python`,
`sudo systemctl enable --now docker`, `sudo usermod -aG docker $USER` lalu logout/login.
