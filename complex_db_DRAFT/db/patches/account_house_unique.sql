
BEGIN;

CREATE UNIQUE INDEX users_one_current_resident_per_unit
ON public.users (unit_id)
WHERE role = 'warga'
  AND archived_at IS NULL
  AND unit_id IS NOT NULL;

COMMIT;
