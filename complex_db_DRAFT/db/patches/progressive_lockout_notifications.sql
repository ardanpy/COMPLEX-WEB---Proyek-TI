BEGIN;

CREATE FUNCTION public.trg_lockout_notify_admins()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_title text;
    v_body text;
    v_key text;
BEGIN
    IF NEW.lockout_level = 3 THEN
        v_title := 'Peringatan keamanan akun';
        v_body := 'Akun membutuhkan perhatian karena penguncian berulang.';
    ELSIF NEW.lockout_level = 4 THEN
        v_title := 'Pemeriksaan keamanan diperlukan';
        v_body := 'Tinjau aktivitas akun sebelum menentukan tindakan penangguhan.';
    ELSE
        RETURN NEW;
    END IF;

    v_key := format(
        'security-lockout:%s:%s:%s',
        NEW.id,
        NEW.lockout_level,
        extract(epoch FROM NEW.locked_until)
    );

    PERFORM public.fn_notify_admins(
        v_title,
        v_body,
        NULL::text,
        v_key
    );

    RETURN NEW;
END
$function$;

REVOKE EXECUTE ON FUNCTION
public.trg_lockout_notify_admins() FROM PUBLIC;

CREATE TRIGGER users_lockout_notify_admins
AFTER UPDATE OF lockout_level ON public.users
FOR EACH ROW
WHEN (
    NEW.lockout_level > OLD.lockout_level
    AND NEW.lockout_level >= 3
)
EXECUTE FUNCTION public.trg_lockout_notify_admins();

COMMIT;
