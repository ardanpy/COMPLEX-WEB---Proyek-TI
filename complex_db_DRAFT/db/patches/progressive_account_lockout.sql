BEGIN;

ALTER TABLE public.users
    ADD COLUMN lockout_level SMALLINT NOT NULL DEFAULT 0,
    ADD COLUMN lockout_window_started_at TIMESTAMPTZ,
    ADD COLUMN security_review_required_at TIMESTAMPTZ,
    ADD COLUMN security_suspended_at TIMESTAMPTZ,
    ADD CONSTRAINT users_lockout_level_check
        CHECK (lockout_level BETWEEN 0 AND 4);

COMMENT ON COLUMN public.users.lockout_level
IS 'Tingkat penguncian keamanan akun dari 0 sampai 4';

COMMENT ON COLUMN public.users.lockout_window_started_at
IS 'Awal periode evaluasi penguncian berulang';

COMMENT ON COLUMN public.users.security_review_required_at
IS 'Waktu akun membutuhkan pemeriksaan keamanan oleh admin';

COMMENT ON COLUMN public.users.security_suspended_at
IS 'Waktu akun ditangguhkan karena alasan keamanan';

COMMIT;
