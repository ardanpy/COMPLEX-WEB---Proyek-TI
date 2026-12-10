BEGIN;

DO $$
BEGIN
    IF current_database() <> 'complex_qa_csrf' THEN
        RAISE EXCEPTION 'Database pengujian tidak sesuai';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public.users'::regclass
          AND conname = 'users_security_suspension_check'
          AND convalidated
    ) THEN
        RAISE EXCEPTION 'Constraint suspend belum tervalidasi';
    END IF;

    RAISE NOTICE 'PASS: Constraint suspend tersedia';

    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'users'
          AND column_name IN (
              'lockout_level',
              'lockout_window_started_at',
              'security_review_required_at',
              'security_suspended_at'
          )
          AND has_column_privilege(
              'complex_app',
              'public.users',
              column_name,
              'UPDATE'
          )
    ) THEN
        RAISE EXCEPTION 'Hak akses kolom keamanan tidak sesuai';
    END IF;

    RAISE NOTICE 'PASS: Kolom keamanan terlindungi';

    IF EXISTS (
        SELECT 1 FROM users
        WHERE security_suspended_at IS NOT NULL
          AND (
              status <> 'ditangguhkan'
              OR role NOT IN ('warga', 'security')
              OR security_review_required_at IS NULL
          )
    ) THEN
        RAISE EXCEPTION 'Integritas status suspend tidak sesuai';
    END IF;

    RAISE NOTICE 'PASS: Integritas status keamanan valid';
END;
$$;

ROLLBACK;
