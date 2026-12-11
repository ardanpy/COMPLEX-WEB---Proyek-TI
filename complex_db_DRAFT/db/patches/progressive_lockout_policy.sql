BEGIN;

CREATE OR REPLACE FUNCTION public.fn_login_failed(
    p_user uuid,
    p_email text,
    p_ip inet DEFAULT NULL,
    p_ua text DEFAULT NULL
)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_user users%ROWTYPE;
    v_level integer;
    v_count integer;
    v_window timestamptz;
    v_locked timestamptz;
    v_now timestamptz := now();
BEGIN
    INSERT INTO login_attempts
        (email, user_id, ip, success, user_agent)
    VALUES
        (left(coalesce(p_email, ''), 254),
         p_user, p_ip, false, left(p_ua, 255));

    IF p_user IS NULL THEN
        RETURN NULL;
    END IF;

    SELECT * INTO v_user
    FROM users
    WHERE id = p_user
    FOR UPDATE;

    IF NOT FOUND OR v_user.status <> 'aktif' THEN
        RETURN NULL;
    END IF;

    IF v_user.locked_until > v_now THEN
        RETURN NULL;
    END IF;

    v_level := v_user.lockout_level;
    v_count := v_user.failed_login_count;
    v_window := v_user.lockout_window_started_at;

    IF v_user.locked_until IS NOT NULL THEN
        v_count := 0;
    END IF;

    IF v_window IS NOT NULL
       AND v_window <= v_now - interval '24 hours' THEN
        v_level := 0;
        v_count := 0;
        v_window := NULL;
    END IF;

    v_count := v_count + 1;

    IF v_count >= 5 THEN
        v_level := LEAST(v_level + 1, 4);
        v_window := coalesce(v_window, v_now);

        v_locked := v_now + CASE v_level
            WHEN 1 THEN interval '10 minutes'
            WHEN 2 THEN interval '15 minutes'
            ELSE interval '30 minutes'
        END;
    END IF;

    UPDATE users
    SET failed_login_count = v_count,
        lockout_level = v_level,
        lockout_window_started_at = v_window,
        locked_until = v_locked,
        security_review_required_at =
            CASE
                WHEN v_locked IS NOT NULL AND v_level = 4
                THEN coalesce(security_review_required_at, v_now)
                ELSE security_review_required_at
            END
    WHERE id = p_user;

    IF v_locked IS NOT NULL THEN
        INSERT INTO audit_logs
            (actor_id, ip, action, entity, entity_id, details)
        VALUES
            (p_user, p_ip, 'ACCOUNT_LOCKED', 'users',
             p_user::text,
             jsonb_build_object(
                'until', v_locked,
                'level', v_level
             ));
    END IF;

    RETURN v_locked;
END
$function$;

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
    INSERT INTO login_attempts
        (email, user_id, ip, success, user_agent)
    VALUES
        (left(coalesce(p_email, ''), 254),
         p_user, p_ip, true, left(p_ua, 255));

    UPDATE users
    SET failed_login_count = 0,
        locked_until = NULL,
        lockout_level = 0,
        lockout_window_started_at = NULL,
        last_login_at = now()
    WHERE id = p_user;
END
$function$;

COMMIT;
