BEGIN;

CREATE FUNCTION public.fn_admin_account_security(p_user uuid)
RETURNS TABLE (
    failed_login_count integer,
    locked_until timestamptz,
    lockout_level smallint,
    security_review_required_at timestamptz,
    security_suspended_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF public.app_is_admin() IS NOT TRUE
       OR public.app_uid() IS NULL THEN
        RAISE EXCEPTION 'Hanya admin yang berwenang'
            USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.id = public.app_uid()
          AND u.role = 'admin'
          AND u.status = 'aktif'
          AND u.activated_at IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'Admin tidak berwenang'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        u.failed_login_count::integer,
        u.locked_until,
        u.lockout_level,
        u.security_review_required_at,
        u.security_suspended_at
    FROM public.users u
    WHERE u.id = p_user;
END
$function$;

REVOKE ALL ON FUNCTION
public.fn_admin_account_security(uuid)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION
public.fn_admin_account_security(uuid)
TO complex_app;

COMMIT;
