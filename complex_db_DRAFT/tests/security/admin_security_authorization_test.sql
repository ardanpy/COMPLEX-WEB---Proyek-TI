BEGIN;

SET LOCAL ROLE complex_app;

DO $$
BEGIN
    IF current_database() <> 'complex_qa_csrf' THEN
        RAISE EXCEPTION 'Database pengujian tidak sesuai';
    END IF;

    IF public.app_uid() IS NOT NULL THEN
        RAISE EXCEPTION 'Konteks pengujian tidak sesuai';
    END IF;

    BEGIN
        PERFORM public.fn_admin_security_suspend(
            NULL::uuid,
            'QA authorization test'
        );

        RAISE EXCEPTION 'FAIL: Suspend tanpa otorisasi';
    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'PASS: Suspend tanpa otorisasi ditolak';
    END;

    BEGIN
        PERFORM public.fn_admin_security_recover(
            NULL::uuid,
            NULL::text,
            'QA authorization test'
        );

        RAISE EXCEPTION 'FAIL: Recovery tanpa otorisasi';
    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'PASS: Recovery tanpa otorisasi ditolak';
    END;
END;
$$;

ROLLBACK;
