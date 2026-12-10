BEGIN;

DO $test$
DECLARE
    v_user public.users%ROWTYPE;
    v_id uuid;
    v_level integer;
    v_attempt integer;
    v_expected timestamptz;
    v_review timestamptz;
    v_before integer;
    v_after integer;
BEGIN
    IF current_database() <> 'complex_qa_csrf' THEN
        RAISE EXCEPTION 'Database bukan lingkungan QA';
    END IF;

    SELECT *
    INTO STRICT v_user
    FROM public.users
    WHERE email = 'budi@complex.test'
    FOR UPDATE;

    v_id := v_user.id;

    IF v_user.status <> 'aktif'
       OR v_user.activated_at IS NULL
       OR v_user.lockout_level <> 0
       OR v_user.failed_login_count <> 0
       OR v_user.locked_until IS NOT NULL
       OR v_user.security_review_required_at IS NOT NULL
       OR v_user.security_suspended_at IS NOT NULL THEN
        RAISE EXCEPTION 'Baseline fixture tidak sesuai';
    END IF;

    RAISE NOTICE 'PASS: Baseline akun QA';

    SELECT count(*) INTO v_before
    FROM public.audit_logs
    WHERE action = 'ACCOUNT_LOCKED'
      AND entity_id = v_id::text;

    FOR v_level IN 1..4 LOOP

        -- Simulasi waktu kedaluwarsa khusus fixture QA.
        IF v_level > 1 THEN
            UPDATE public.users
            SET locked_until = now() - interval '1 second'
            WHERE id = v_id;
        END IF;

        FOR v_attempt IN 1..5 LOOP
            PERFORM public.fn_login_failed(
                v_id, v_user.email, NULL,
                'qa-progressive-policy'
            );

            SELECT * INTO v_user
            FROM public.users
            WHERE id = v_id;

            IF v_attempt < 5
               AND v_user.locked_until IS NOT NULL THEN
                RAISE EXCEPTION
                    'Penguncian terjadi terlalu awal';
            END IF;
        END LOOP;

        v_expected := now() + CASE v_level
            WHEN 1 THEN interval '10 minutes'
            WHEN 2 THEN interval '15 minutes'
            ELSE interval '30 minutes'
        END;

        IF v_user.lockout_level <> v_level
           OR v_user.failed_login_count <> 5
           OR v_user.locked_until IS DISTINCT FROM v_expected THEN
            RAISE EXCEPTION
                'FAIL: Kebijakan level % tidak sesuai',
                v_level;
        END IF;

        RAISE NOTICE 'PASS: Lockout level %, durasi %',
            v_level, v_expected - now();

        PERFORM public.fn_login_failed(
            v_id, v_user.email, NULL,
            'qa-progressive-policy'
        );

        SELECT * INTO v_user
        FROM public.users
        WHERE id = v_id;

        IF v_user.locked_until IS DISTINCT FROM v_expected
           OR v_user.lockout_level <> v_level
           OR v_user.failed_login_count <> 5 THEN
            RAISE EXCEPTION
                'FAIL: Lockout aktif berubah';
        END IF;

        RAISE NOTICE
            'PASS: Lockout aktif level % tidak berubah',
            v_level;
    END LOOP;

    v_review := v_user.security_review_required_at;

    IF v_review IS NULL
       OR v_user.status <> 'aktif'
       OR v_user.security_suspended_at IS NOT NULL THEN
        RAISE EXCEPTION 'FAIL: Security review';
    END IF;

    RAISE NOTICE 'PASS: Level 4 memerlukan review Admin';

    SELECT count(*) INTO v_after
    FROM public.audit_logs
    WHERE action = 'ACCOUNT_LOCKED'
      AND entity_id = v_id::text;

    IF v_after - v_before <> 4 THEN
        RAISE EXCEPTION 'FAIL: Jumlah audit lockout';
    END IF;

    RAISE NOTICE 'PASS: Empat audit ACCOUNT_LOCKED';

    -- Simulasi jendela pengamatan yang kedaluwarsa.
    UPDATE public.users
    SET lockout_window_started_at = now() - interval '25 hours',
        locked_until = now() - interval '1 second'
    WHERE id = v_id;

    PERFORM public.fn_login_failed(
        v_id, v_user.email, NULL,
        'qa-progressive-policy'
    );

    SELECT * INTO v_user
    FROM public.users
    WHERE id = v_id;

    IF v_user.lockout_level <> 0
       OR v_user.failed_login_count <> 1
       OR v_user.locked_until IS NOT NULL THEN
        RAISE EXCEPTION 'FAIL: Jendela 24 jam';
    END IF;

    RAISE NOTICE 'PASS: Jendela pengamatan 24 jam';

    -- Uji efek fungsi keberhasilan pada fixture tidak terkunci.
    PERFORM public.fn_login_succeeded(
        v_id, v_user.email, NULL,
        'qa-progressive-policy'
    );

    SELECT * INTO v_user
    FROM public.users
    WHERE id = v_id;

    IF v_user.lockout_level <> 0
       OR v_user.failed_login_count <> 0
       OR v_user.locked_until IS NOT NULL
       OR v_user.lockout_window_started_at IS NOT NULL THEN
        RAISE EXCEPTION 'FAIL: Reset level';
    END IF;

    RAISE NOTICE 'PASS: Reset level setelah sukses';

    IF v_user.security_review_required_at
       IS DISTINCT FROM v_review THEN
        RAISE EXCEPTION 'FAIL: Penanda review berubah';
    END IF;

    RAISE NOTICE 'PASS: Penanda review tetap dipertahankan';

    RAISE NOTICE 'ALL PROGRESSIVE LOCKOUT TESTS PASSED';
END
$test$;

ROLLBACK;
