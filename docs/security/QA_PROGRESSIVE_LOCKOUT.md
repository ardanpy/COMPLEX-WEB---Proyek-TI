# Progressive Account Lockout - QA Report

## Informasi Pengujian

- Tanggal: 10 Desember 2026
- Branch: fitur/progressive-account-lockout
- Backend utama: Laravel 12
- PHP: 8.3.6
- PostgreSQL: 16
- PHPUnit: 11.5.58
- Environment: GitHub Codespaces
- Database QA: complex_qa_csrf

## Kebijakan Keamanan

- Lima kegagalan login per siklus penguncian.
- Level 1: penguncian 10 menit.
- Level 2: penguncian 15 menit.
- Level 3: penguncian 30 menit dan notifikasi Admin.
- Level 4: penguncian 30 menit dan security review.
- Observation window: 24 jam.
- Percobaan selama lockout tidak memperpanjang durasi.
- Security suspension memerlukan keputusan Admin.
- Suspension mencabut seluruh sesi aktif.
- Pemulihan membutuhkan verifikasi identitas,
  password sementara, dan aktivasi ulang OTP.

## Hasil Pengujian

| Pengujian | Hasil |
|---|---|
| Schema Regression | 215/215 PASS |
| Security Role Regression | 74/74 PASS |
| Progressive Account Lockout | 14/14 PASS |
| Security Notification | 6/6 PASS |
| Suspension Guard | 3/3 PASS |
| Admin Authorization Regression | 2/2 PASS |
| PostgreSQL Least Privilege | 7/7 PASS |
| OriginCheck | 11/11 PASS |
| Session CSRF | 3/3 PASS |
| Account Protection | 3/3 PASS |
| Resident Authorization | 1/1 PASS |
| CSRF Integration | 2/2 PASS |
| Session Revocation | PASS |
| Administrative Recovery | PASS |
| Fresh Migration - 9 patches | PASS |
| Audit Logging | PASS |

Database regression: 289/289 PASS.
Laravel: 20 tests dan 103 assertions lulus
dalam beberapa eksekusi terpisah.

## Bukti Pengujian

Log tersimpan pada lingkungan Codespaces:

/workspaces/complex-qa-logs/

Log mencatat hasil pengujian, waktu eksekusi,
serta exit code masing-masing pengujian.

## Keterbatasan dan Tindak Lanjut

- Pengujian konkurensi autentikasi belum dilakukan.
- Konsistensi level lockout pada seluruh jalur
  reset password perlu diperiksa lebih lanjut.
- Fastify belum diuji secara end-to-end.
- OriginCheck melalui proxy HTTPS Codespaces
  masih memiliki keterbatasan kompatibilitas.
- Pengujian browser berhasil melalui localhost.
- Pengujian akun aktif dan suspended membutuhkan
  kondisi fixture yang berbeda.
- Otorisasi lintas role diuji pada endpoint
  daftar akun Admin, bukan seluruh endpoint.

## Kesimpulan

Implementasi telah memenuhi skenario pengujian
fungsional dan keamanan yang telah dijalankan.
Seluruh database regression dan Laravel test
yang dijalankan berhasil lulus.

Branch dapat disimpan sebagai checkpoint QA.
Persetujuan production release dan merge ke main
memerlukan penyelesaian temuan yang masih terbuka.
