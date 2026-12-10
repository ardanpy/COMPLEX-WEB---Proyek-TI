BEGIN;

REVOKE UPDATE (
    failed_login_count,
    locked_until,
    status
)
ON public.users
FROM complex_app;

COMMIT;
