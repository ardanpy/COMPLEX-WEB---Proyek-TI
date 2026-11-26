# Pengujian COMPLEX-WEB

## Serah terima QA Laravel

Gunakan branch lokal `setup/complex-laravel-lokal`. Pada Mac yang sudah disiapkan, jalankan perintah berikut dari root worktree. Skrip mulai memakai runtime di `~/.complex-lokal` dan PostgreSQL lokal di port 55432.

```bash
PATH="$HOME/.complex-lokal/bin:$PATH" bash "$HOME/Downloads/mulai-complex-lokal.sh"
```

Buka [halaman login](http://127.0.0.1:8000/index.html). Lihat [akun uji](SETUP_LOCAL.md#3-akun-uji-hanya-lokal) untuk password demo. Akun Satpam `satpam@complex.test` memakai password demo yang sama.

### Hasil prapengujian

- Skema PostgreSQL 214/214, aturan Satpam 73/73, simulasi autentikasi/OTP 55/55, dan unit Laravel 3/3.
- HTTP baca dan sesi Laravel 31/31 mencakup login dan logout tiga peran, beranda sesuai peran, akses baca admin/Satpam, sesi anonim tamu, dan penolakan akses di luar peran.
- HTTP alur tulis Laravel 37/37 di database terpisah mencakup pembuatan akun oleh admin, aktivasi serta reset OTP, penangguhan akun, kunjungan tamu, masuk/keluar absen, pengambilan foto, dan log perubahan status laporan.
- Sebelas halaman HTML dan 21 aset CSS/JavaScript lokal merespons HTTP 200. Di Brave, alur login warga → Beranda → Fasilitas → Logout → buka ulang Beranda berakhir di halaman login.
- Untuk menjalankan regresi SQL dan OTP, pakai database sementara yang terpisah, dengan `DB` unik untuk setiap skrip. Skrip membuat ulang database sesuai nama `DB`.

| Cakupan | Skenario untuk QA | Hasil yang diharapkan |
|---|---|---|
| Akun dan beranda warga | Login sebagai Budi, cek identitas, unit, kartu iuran dan acara. Buka halaman lain dan klik Logout. Buka ulang Beranda. | Data sesuai akun. Setelah logout, sesi berakhir dan Beranda mengarah ke login. |
| Informasi akun, aktivasi dan reset | Buka informasi akun. Uji login pertama dengan akun belum aktif dan lupa password dengan akun uji terpisah. | Informasi mengarahkan ke admin. Aktivasi meminta OTP sebelum password baru. Pada runtime lokal, OTP masuk log Laravel. |
| Admin dan Satpam | Uji API daftar akun, absensi, laporan dan log perubahan sesuai peran. Uji pembuatan akun, perubahan status laporan, serta masuk/keluar absen dengan data uji. | Akses sesuai peran dan perubahan tercatat di PostgreSQL. |
| Tamu | Mulai sesi anonim, buka beranda tamu, kirim laporan kunjungan dan akhiri kunjungan. Coba akses beranda warga sebagai tamu. | Tamu memakai endpoint `/guest/*`. Beranda warga memerlukan sesi berakun. |
| Lapor dan Kebersihan | Buat laporan contoh, buka detail dan filter laporan, lalu muat ulang di browser yang sama. Cek jadwal kebersihan. | Jadwal berupa data contoh. Laporan demo tampil di browser yang sama. Penyimpanan lintas perangkat menunggu integrasi Laravel. |
| Fasilitas | Pilih jenis peminjaman, cek validasi isian, ajukan peminjaman dan buka Pengajuan Saya. | Pengajuan demo tampil dengan status Menunggu konfirmasi. Pemeriksaan bentrok jadwal di UI menunggu integrasi Laravel. |
| Keamanan | Cari dan filter laporan contoh. Buka detail, dialog absen, kontak petugas dan daftar tamu aktif. | Halaman adalah prototipe. QA dapat mengecek API Satpam terpisah untuk alur database. |
| SIGAP | Buka dialog tombol SIGAP, batalkan, lalu konfirmasi dengan data demo. | Pembatalan menutup dialog. Konfirmasi menampilkan status simulasi dan pesan bahwa peringatan belum terkirim. |
| Notifikasi | Ubah kategori, tandai satu notifikasi, lalu tandai semua sudah dibaca. | Daftar dan badge berubah di browser. Sinkronisasi antar akun menunggu integrasi Laravel. |
| Komunitas dan Profil | Cek tampilan, lalu catat kontrol posting, anggota, edit profil, foto dan riwayat yang belum berfungsi. | Layout tersedia. Interaksi masih terblokir karena sumber JavaScript `community.js` dan `profile.js` tidak tersedia di branch GitHub. |
| Iuran | Cek ringkasan jumlah tagihan di Beranda. | Jumlah berasal dari Laravel. Pembayaran dan verifikasi bukti di browser menunggu integrasi, dengan perilaku database tercakup tes SQL. |

Gunakan data demo dan catat peran, halaman, langkah, hasil aktual, serta bukti untuk setiap temuan. Alur yang hanya tersedia sebagai prototipe atau API perlu ditandai sesuai kolom hasil sebelum persetujuan end-to-end.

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
