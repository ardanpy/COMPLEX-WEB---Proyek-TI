BEGIN;

CREATE OR REPLACE FUNCTION fn_set_password(p_ticket_hash bytea, p_new_hash text, p_ip inet DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE t auth_tokens%ROWTYPE;
BEGIN
  SELECT * INTO t FROM auth_tokens
   WHERE token_hash = p_ticket_hash AND used_at IS NULL AND expires_at > now() FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  UPDATE auth_tokens SET used_at = now() WHERE id = t.id;

  UPDATE users SET password_hash = p_new_hash, activated_at = coalesce(activated_at, now()),
                   failed_login_count = 0,
        locked_until = NULL,
        lockout_level = 0,
        lockout_window_started_at = NULL
   WHERE id = t.user_id AND status = 'aktif';
  IF NOT FOUND THEN RETURN NULL; END IF;

  UPDATE sessions SET revoked_at = now(), revoked_reason = 'password_changed'
   WHERE user_id = t.user_id AND revoked_at IS NULL;
  INSERT INTO audit_logs (actor_id, ip, action, entity, entity_id, details)
  VALUES (t.user_id, p_ip, 'PASSWORD_SET', 'users', t.user_id::text, jsonb_build_object('via', t.purpose));
  RETURN t.user_id;
END $$;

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
        locked_until = NULL,
        lockout_level = 0,
        lockout_window_started_at = NULL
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

COMMIT;
