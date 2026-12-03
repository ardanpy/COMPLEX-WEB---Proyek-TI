#!/usr/bin/env bash
# Menyiapkan runtime Laravel di luar checkout Git.
set -euo pipefail
umask 077

repo="$(cd "$(dirname "$0")/../.." && pwd -P)"
if [ "$#" -ne 1 ]; then
  echo "Pemakaian: bash complex_db_DRAFT/scripts/prepare_laravel.sh /path/ke/runtime" >&2
  exit 1
fi
php -r '
    if (PHP_VERSION_ID < 80200 || !extension_loaded("pdo_pgsql")
        || !extension_loaded("mbstring") || !extension_loaded("gd") || !defined("PASSWORD_ARGON2ID")) {
        fwrite(STDERR, "Perlu PHP 8.2+ dengan pdo_pgsql, mbstring, GD dan Argon2id.\n");
        exit(1);
    }
'

mkdir -p "$1"
runtime="$(cd "$1" && pwd -P)"
case "$runtime/" in
  "$repo/"*) echo "Pilih folder runtime di luar checkout Git." >&2; exit 1 ;;
esac
if [ ! -f "$runtime/artisan" ]; then
  composer create-project --no-interaction --no-scripts laravel/laravel "$runtime" '^12.0'
fi
cp -R "$repo/complex_db_DRAFT/laravel/." "$runtime/"
cp -R "$repo"/assets "$repo"/css "$repo"/js "$repo"/*.html "$runtime/public/"
cd "$runtime"
if [ ! -f vendor/intervention/image/composer.json ]; then
  composer require 'intervention/image:^3.0' --no-interaction --no-scripts
fi
if [ ! -f .env ]; then
  cp .env.complex.example .env
fi
if ! grep -q '^OTP_PEPPER=.' .env; then
  echo "Berkas aplikasi sudah disiapkan. Isi DB_URL dan OTP_PEPPER di $runtime/.env, lalu jalankan ulang skrip."
  exit 0
fi
# config:clear boot Laravel. Hapus hanya cache config yang dibuat oleh Laravel
# agar perubahan .env dapat dibaca saat bootstrap berikutnya.
if [ -f bootstrap/cache/config.php ]; then
  php -r 'unlink("bootstrap/cache/config.php");'
fi
if ! php artisan key:generate --help >/dev/null; then
  echo "Periksa OTP_PEPPER dan konfigurasi lain di $runtime/.env." >&2
  exit 1
fi
if grep -qx 'APP_KEY=' .env; then
  php artisan key:generate --force
fi
php artisan route:list --path=auth
printf '\nRuntime siap di %s. Untuk QA lokal, jalankan php artisan serve dari folder tersebut.\n' "$runtime"
