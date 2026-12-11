
BEGIN;

ALTER TABLE public.users
ADD COLUMN archived_at timestamptz;

ALTER TABLE public.users
ADD CONSTRAINT users_archive_status_check
CHECK (
    archived_at IS NULL
    OR status = 'nonaktif'
);

GRANT SELECT (archived_at)
ON public.users TO complex_app;

REVOKE UPDATE (archived_at)
ON public.users FROM complex_app;

DO $$
BEGIN
    IF has_column_privilege(
        'complex_app',
        'public.users',
        'archived_at',
        'UPDATE'
    ) THEN
        RAISE EXCEPTION 'Unexpected archive column privilege';
    END IF;
END $$;

-- Mencegah akun arsip diaktifkan atau diubah kembali
-- melalui fitur pengelolaan akun biasa.
CREATE FUNCTION public.trg_archived_account_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'Akun sudah diarsipkan.'
        USING ERRCODE = 'P4090';
END;
$$;

CREATE TRIGGER users_archive_guard
BEFORE UPDATE ON public.users
FOR EACH ROW
WHEN (OLD.archived_at IS NOT NULL)
EXECUTE FUNCTION public.trg_archived_account_guard();

-- Prosedur pengarsipan khusus Admin.
CREATE FUNCTION public.fn_admin_archive_user(
    p_user uuid,
    p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_actor uuid := app_uid();
    v_target public.users%ROWTYPE;
BEGIN
    IF v_actor IS NULL OR NOT EXISTS (
        SELECT 1
        FROM public.users
        WHERE id = v_actor
          AND role = 'admin'
          AND status = 'aktif'
          AND activated_at IS NOT NULL
          AND archived_at IS NULL
    ) THEN
        RAISE EXCEPTION 'Akses ditolak.'
            USING ERRCODE = '42501';
    END IF;

    IF p_reason IS NULL
       OR char_length(btrim(p_reason)) NOT BETWEEN 10 AND 500
    THEN
        RAISE EXCEPTION 'Alasan pengarsipan tidak valid.'
            USING ERRCODE = '22023';
    END IF;

    SELECT *
    INTO v_target
    FROM public.users
    WHERE id = p_user
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Akun tidak ditemukan.'
            USING ERRCODE = 'P0002';
    END IF;

    IF v_target.role NOT IN ('warga', 'security')
       OR v_target.archived_at IS NOT NULL
       OR v_target.security_review_required_at IS NOT NULL
       OR v_target.security_suspended_at IS NOT NULL
    THEN
        RAISE EXCEPTION 'Akun tidak memenuhi syarat pengarsipan.'
            USING ERRCODE = 'P4090';
    END IF;

    IF v_target.role = 'security' AND EXISTS (
        SELECT 1
        FROM public.security_guards
        WHERE user_id = p_user
    ) THEN
        RAISE EXCEPTION 'Petugas masih terdaftar pada jadwal.'
            USING ERRCODE = 'P4090';
    END IF;

    UPDATE public.users
    SET status = 'nonaktif',
        archived_at = now()
    WHERE id = p_user;

    UPDATE public.sessions
    SET revoked_at = now(),
        revoked_reason = 'status_changed'
    WHERE user_id = p_user
      AND revoked_at IS NULL;

    UPDATE public.auth_tokens
    SET used_at = now()
    WHERE user_id = p_user
      AND used_at IS NULL;

    UPDATE public.otp_challenges
    SET invalidated_at = now()
    WHERE user_id = p_user
      AND consumed_at IS NULL
      AND invalidated_at IS NULL;

    INSERT INTO public.audit_logs (
        actor_id,
        actor_role,
        action,
        entity,
        entity_id,
        details
    )
    VALUES (
        v_actor,
        'admin',
        'ACCOUNT_ARCHIVED',
        'users',
        p_user::text,
        jsonb_build_object(
            'reason', btrim(p_reason),
            'previous_status', v_target.status
        )
    );
END;
$$;

REVOKE ALL ON FUNCTION
public.fn_admin_archive_user(uuid, text)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION
public.fn_admin_archive_user(uuid, text)
TO complex_app;

COMMIT;
