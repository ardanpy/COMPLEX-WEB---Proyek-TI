BEGIN;

ALTER TABLE public.users
ADD CONSTRAINT users_security_suspension_check
CHECK (
    security_suspended_at IS NULL
    OR (
        status = 'ditangguhkan'
        AND role IN ('warga', 'security')
        AND security_review_required_at IS NOT NULL
    )
);

COMMIT;
