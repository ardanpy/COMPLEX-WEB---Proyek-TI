BEGIN;

CREATE OR REPLACE FUNCTION public.fn_otp_verify(p_user uuid, p_purpose auth_token_purpose, p_code_hash bytea,
                              p_ticket_hash bytea, p_ip inet DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE c otp_challenges%ROWTYPE;
BEGIN
  -- Serialisasi operasi keamanan berdasarkan akun pengguna.
  PERFORM 1 FROM public.users
   WHERE id = p_user
     AND status = 'aktif'
     AND security_suspended_at IS NULL
   FOR UPDATE;

  IF NOT FOUND THEN RETURN 'invalid'; END IF;

  SELECT * INTO c FROM otp_challenges
   WHERE user_id = p_user AND purpose = p_purpose AND consumed_at IS NULL AND invalidated_at IS NULL
   FOR UPDATE;
  IF NOT FOUND THEN RETURN 'invalid'; END IF;
  IF c.expires_at <= now() THEN
    UPDATE otp_challenges SET invalidated_at = now() WHERE id = c.id;
    RETURN 'expired';
  END IF;
  IF c.attempts >= c.max_attempts THEN
    UPDATE otp_challenges SET invalidated_at = now() WHERE id = c.id;
    RETURN 'locked';
  END IF;

  -- HMAC dengan pepper (tidak diketahui penyerang) sehingga perbandingan ini tidak bisa dimanfaatkan sebagai oracle waktu
  IF c.code_hash <> p_code_hash THEN
    UPDATE otp_challenges SET attempts = attempts + 1,
           invalidated_at = CASE WHEN attempts + 1 >= max_attempts THEN now() END
     WHERE id = c.id;
    INSERT INTO audit_logs (actor_id, ip, action, entity, entity_id, details)
    VALUES (p_user, p_ip, CASE WHEN c.attempts + 1 >= c.max_attempts THEN 'OTP_LOCKED' ELSE 'OTP_FAILED' END,
            'users', p_user::text, jsonb_build_object('purpose', p_purpose, 'attempts', c.attempts + 1));
    RETURN CASE WHEN c.attempts + 1 >= c.max_attempts THEN 'locked' ELSE 'invalid' END;
  END IF;

  UPDATE otp_challenges SET consumed_at = now() WHERE id = c.id;
  UPDATE auth_tokens SET used_at = now() WHERE user_id = p_user AND purpose = p_purpose AND used_at IS NULL;
  INSERT INTO auth_tokens (user_id, purpose, token_hash, expires_at, requested_ip)
  VALUES (p_user, p_purpose, p_ticket_hash, now() + interval '10 minutes', p_ip);
  INSERT INTO audit_logs (actor_id, ip, action, entity, entity_id, details)
  VALUES (p_user, p_ip, 'OTP_VERIFIED', 'users', p_user::text, jsonb_build_object('purpose', p_purpose));
  RETURN 'ok';
END $$;

CREATE OR REPLACE FUNCTION public.fn_set_password(p_ticket_hash bytea, p_new_hash text, p_ip inet DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  t auth_tokens%ROWTYPE;
  v_user_id uuid;
BEGIN
  SELECT user_id INTO v_user_id
    FROM public.auth_tokens
   WHERE token_hash = p_ticket_hash
     AND used_at IS NULL
     AND expires_at > now();

  IF NOT FOUND THEN RETURN NULL; END IF;

  PERFORM 1 FROM public.users
   WHERE id = v_user_id
     AND status = 'aktif'
     AND security_suspended_at IS NULL
   FOR UPDATE;

  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT * INTO t FROM public.auth_tokens
   WHERE token_hash = p_ticket_hash
     AND user_id = v_user_id
     AND used_at IS NULL
     AND expires_at > now()
   FOR UPDATE;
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

COMMIT;
