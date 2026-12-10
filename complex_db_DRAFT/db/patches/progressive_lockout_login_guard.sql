BEGIN;

CREATE OR REPLACE FUNCTION public.fn_login_succeeded(
    p_user uuid,
    p_email text,
    p_ip inet DEFAULT NULL,
    p_ua text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    UPDATE public.users
    SET failed_login_count = 0,
        locked_until = NULL,
        lockout_level = 0,
        lockout_window_started_at = NULL,
        last_login_at = now()
    WHERE id = p_user
      AND email = p_email
      AND status = 'aktif'
      AND activated_at IS NOT NULL
      AND security_suspended_at IS NULL
      AND (locked_until IS NULL OR locked_until <= now());

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Kondisi autentikasi tidak valid'
            USING ERRCODE = 'P4091';
    END IF;

    INSERT INTO public.login_attempts
        (email, user_id, ip, success, user_agent)
    VALUES
        (left(coalesce(p_email, ''), 254),
         p_user, p_ip, true, left(p_ua, 255));
END
$function$;

COMMIT;
