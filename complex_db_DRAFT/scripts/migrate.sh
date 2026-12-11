#!/usr/bin/env bash
# Memasang skema ke database kosong. Jalankan sebagai pemilik/superuser database.
#   DB=complex ./scripts/migrate.sh              # skema final 01-16 (termasuk role security) + data awal wajib
#   DB=complex DEV=1 ./scripts/migrate.sh        # + data demo lengkap (JANGAN di produksi)
#   DB=complex DEV=accounts ./scripts/migrate.sh # + hanya 1 admin & 2 warga untuk uji login
#   DB=complex CASES=1 ./scripts/migrate.sh      # + kasus keamanan/SIGAP untuk security (OPSIONAL, di luar cakupan final)
set -euo pipefail
DB="${DB:-complex}"; DIR="$(cd "$(dirname "$0")/../db" && pwd)"
for f in 01_extensions_roles 02_schema 03_security 04_rls 05_seed 06_user_photo 07_auth_otp 08_guest_session 09_gap_fixes 10_security_role 11_login_definer_fix 12_security_report_status 13_report_visibility; do
  echo ">> $f"; psql -d "$DB" -q -v ON_ERROR_STOP=1 -f "$DIR/$f.sql"
done
if [ "${CASES:-0}" = "1" ]; then echo ">> optional/10b_security_cases"; psql -d "$DB" -q -v ON_ERROR_STOP=1 -f "$DIR/optional/10b_security_cases.sql"; fi
for f in 14_dashboard_integration 15_direct_messages 16_guard_contacts; do
  echo ">> $f"; psql -d "$DB" -q -v ON_ERROR_STOP=1 -f "$DIR/$f.sql"
done
# Progressive Account Lockout
for f in progressive_account_lockout \
progressive_lockout_policy \
progressive_lockout_notifications \
progressive_lockout_suspension_guard \
progressive_lockout_admin \
progressive_lockout_admin_read \
progressive_lockout_admin_guard \
progressive_lockout_login_guard \
progressive_lockout_privileges \
progressive_lockout_password_reset \
progressive_lockout_otp_transaction \
account_archive \
account_house_unique; do
  echo ">> patches/$f"
  psql -d "$DB" -q -v ON_ERROR_STOP=1 -f "$DIR/patches/$f.sql"
done
if [ "${DEV:-0}" = "1" ]; then echo ">> dev/06_demo_seed"; psql -d "$DB" -q -v ON_ERROR_STOP=1 -f "$DIR/dev/06_demo_seed.sql"; fi
if [ "${DEV:-0}" = "accounts" ]; then echo ">> dev/accounts_min (1 admin + 2 warga)"; psql -d "$DB" -q -v ON_ERROR_STOP=1 -f "$DIR/dev/accounts_min.sql"; fi
echo "Selesai. Atur password role aplikasi:  ALTER ROLE complex_app WITH LOGIN PASSWORD '...';"
