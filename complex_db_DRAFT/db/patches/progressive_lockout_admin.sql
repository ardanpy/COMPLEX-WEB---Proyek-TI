BEGIN;

CREATE FUNCTION public.fn_admin_security_suspend(
    p_user uuid,
    p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_admin uuid := public.app_uid();
BEGIN
    IF public.app_is_admin() IS NOT TRUE
       OR v_admin IS NULL THEN
        RAISE EXCEPTION 'Hanya admin yang berwenang'
            USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.users
        WHERE id = v_admin
          AND role = 'admin'
          AND status = 'aktif'
          AND activated_at IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'Admin tidak berwenang'
            USING ERRCODE = '42501';
    END IF;

    IF p_reason IS NULL
       OR char_length(btrim(p_reason)) NOT BETWEEN 10 AND 500 THEN
        RAISE EXCEPTION 'Alasan penangguhan tidak valid';
    END IF;

    UPDATE public.users
    SET status = 'ditangguhkan',
        security_suspended_at = now()
    WHERE id = p_user
      AND role IN ('warga', 'security')
      AND status = 'aktif'
      AND security_review_required_at IS NOT NULL
      AND security_suspended_at IS NULL;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Akun tidak memenuhi syarat suspend';
    END IF;

    UPDATE public.sessions
    SET revoked_at = now(),
        revoked_reason = 'status_changed'
    WHERE user_id = p_user
      AND revoked_at IS NULL;

    UPDATE public.otp_challenges
    SET invalidated_at = now()
    WHERE user_id = p_user
      AND consumed_at IS NULL
      AND invalidated_at IS NULL;

    UPDATE public.auth_tokens
    SET used_at = now()
    WHERE user_id = p_user
      AND used_at IS NULL;

    INSERT INTO public.audit_logs
        (actor_id, actor_role, action, entity, entity_id, details)
    VALUES
        (v_admin, 'admin', 'ACCOUNT_SECURITY_SUSPENDED',
         'users', p_user::text,
         jsonb_build_object('reason', btrim(p_reason)));
END
$function$;


CREATE FUNCTION public.fn_admin_security_recover(
    p_user uuid,
    p_temp_hash text,
    p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_admin uuid := public.app_uid();
BEGIN
    IF public.app_is_admin() IS NOT TRUE
       OR v_admin IS NULL THEN
        RAISE EXCEPTION 'Hanya admin yang berwenang'
            USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.users
        WHERE id = v_admin
          AND role = 'admin'
          AND status = 'aktif'
          AND activated_at IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'Admin tidak berwenang'
            USING ERRCODE = '42501';
    END IF;

    IF p_reason IS NULL
       OR char_length(btrim(p_reason)) NOT BETWEEN 10 AND 500 THEN
        RAISE EXCEPTION 'Alasan pemulihan tidak valid';
    END IF;

    PERFORM 1
    FROM public.users
    WHERE id = p_user
      AND role IN ('warga', 'security')
      AND status = 'ditangguhkan'
      AND security_suspended_at IS NOT NULL
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Akun tidak memenuhi syarat pemulihan';
    END IF;

    PERFORM public.fn_admin_reset_password(
        p_user,
        p_temp_hash
    );

    UPDATE public.users
    SET status = 'aktif',
        failed_login_count = 0,
        locked_until = NULL,
        lockout_level = 0,
        lockout_window_started_at = NULL,
        security_review_required_at = NULL,
        security_suspended_at = NULL
    WHERE id = p_user;

    INSERT INTO public.audit_logs
        (actor_id, actor_role, action, entity, entity_id, details)
    VALUES
        (v_admin, 'admin', 'ACCOUNT_SECURITY_RECOVERED',
         'users', p_user::text,
         jsonb_build_object('reason', btrim(p_reason)));
END
$function$;


REVOKE ALL ON FUNCTION
public.fn_admin_security_suspend(uuid, text)
FROM PUBLIC;

REVOKE ALL ON FUNCTION
public.fn_admin_security_recover(uuid, text, text)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION
public.fn_admin_security_suspend(uuid, text)
TO complex_app;

GRANT EXECUTE ON FUNCTION
public.fn_admin_security_recover(uuid, text, text)
TO complex_app;

COMMIT;
