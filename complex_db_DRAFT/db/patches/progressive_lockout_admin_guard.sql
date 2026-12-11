BEGIN;

CREATE OR REPLACE FUNCTION public.fn_admin_reset_password(
    p_user uuid,
    p_temp_hash text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_suspended timestamptz;
BEGIN
    IF public.app_is_admin() IS NOT TRUE
       OR public.app_uid() IS NULL
       OR NOT EXISTS (
           SELECT 1 FROM public.users
           WHERE id = public.app_uid()
             AND role = 'admin'
             AND status = 'aktif'
             AND activated_at IS NOT NULL
       ) THEN
        RAISE EXCEPTION 'Hanya admin yang berwenang'
            USING ERRCODE = '42501';
    END IF;

    SELECT security_suspended_at
      INTO v_suspended
      FROM public.users
     WHERE id = p_user
       AND role IN ('warga', 'security')
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Akun tidak ditemukan.';
    END IF;

    IF v_suspended IS NOT NULL THEN
        RAISE EXCEPTION 'Gunakan prosedur pemulihan keamanan.'
            USING ERRCODE = 'P4090';
    END IF;

    UPDATE public.users
    SET password_hash = p_temp_hash,
        activated_at = NULL,
        activation_expires_at = now() + interval '7 days',
        failed_login_count = 0,
        locked_until = NULL
    WHERE id = p_user;

    UPDATE public.sessions
    SET revoked_at = now(),
        revoked_reason = 'admin_reset'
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
        (actor_id, action, entity, entity_id, details)
    VALUES (
        public.app_uid(),
        'PASSWORD_RESET_BY_ADMIN',
        'users',
        p_user::text,
        '{}'::jsonb
    );
END
$function$;

REVOKE ALL ON FUNCTION
public.fn_admin_reset_password(uuid, text)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION
public.fn_admin_reset_password(uuid, text)
TO complex_app;


CREATE OR REPLACE FUNCTION public.fn_admin_security_recover(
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
       OR v_admin IS NULL
       OR NOT EXISTS (
           SELECT 1 FROM public.users
           WHERE id = v_admin
             AND role = 'admin'
             AND status = 'aktif'
             AND activated_at IS NOT NULL
       ) THEN
        RAISE EXCEPTION 'Hanya admin yang berwenang'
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

    UPDATE public.users
    SET status = 'aktif',
        password_hash = p_temp_hash,
        activated_at = NULL,
        activation_expires_at = now() + interval '7 days',
        failed_login_count = 0,
        locked_until = NULL,
        lockout_level = 0,
        lockout_window_started_at = NULL,
        security_review_required_at = NULL,
        security_suspended_at = NULL
    WHERE id = p_user;

    UPDATE public.sessions
    SET revoked_at = now(),
        revoked_reason = 'admin_reset'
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
        (actor_id, action, entity, entity_id, details)
    VALUES (
        v_admin, 'PASSWORD_RESET_BY_ADMIN',
        'users', p_user::text, '{}'::jsonb
    );

    INSERT INTO public.audit_logs
        (actor_id, actor_role, action, entity, entity_id, details)
    VALUES (
        v_admin, 'admin', 'ACCOUNT_SECURITY_RECOVERED',
        'users', p_user::text,
        jsonb_build_object('reason', btrim(p_reason))
    );
END
$function$;

CREATE FUNCTION public.fn_admin_set_user_status(
    p_user uuid,
    p_status public.user_status
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_suspended timestamptz;
BEGIN
    IF public.app_is_admin() IS NOT TRUE
       OR public.app_uid() IS NULL
       OR NOT EXISTS (
           SELECT 1 FROM public.users
           WHERE id = public.app_uid()
             AND role = 'admin'
             AND status = 'aktif'
             AND activated_at IS NOT NULL
       ) THEN
        RAISE EXCEPTION 'Hanya admin yang berwenang'
            USING ERRCODE = '42501';
    END IF;

    IF p_status IS NULL
       OR p_status NOT IN ('aktif', 'nonaktif', 'ditangguhkan') THEN
        RAISE EXCEPTION 'Status tidak valid';
    END IF;

    SELECT security_suspended_at
    INTO v_suspended
    FROM public.users
    WHERE id = p_user
      AND role IN ('warga', 'security')
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN false;
    END IF;

    IF v_suspended IS NOT NULL THEN
        RAISE EXCEPTION 'Gunakan prosedur pemulihan keamanan.'
            USING ERRCODE = 'P4090';
    END IF;

    UPDATE public.users
    SET status = p_status
    WHERE id = p_user;

    IF p_status <> 'aktif' THEN
        UPDATE public.sessions
        SET revoked_at = now(),
            revoked_reason = 'status_changed'
        WHERE user_id = p_user
          AND revoked_at IS NULL;
    END IF;

    RETURN true;
END
$function$;

REVOKE ALL ON FUNCTION
public.fn_admin_security_recover(uuid, text, text)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION
public.fn_admin_security_recover(uuid, text, text)
TO complex_app;

REVOKE ALL ON FUNCTION
public.fn_admin_set_user_status(uuid, public.user_status)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION
public.fn_admin_set_user_status(uuid, public.user_status)
TO complex_app;

COMMIT;
