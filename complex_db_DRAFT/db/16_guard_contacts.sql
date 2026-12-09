-- Expose only assigned contacts to members. Account profiles retain their own RLS rules.
CREATE OR REPLACE VIEW public.v_guard_contacts WITH (security_barrier = true) AS
SELECT g.slot, g.user_id,
       CASE WHEN g.user_id IS NULL THEN g.name ELSE u.full_name END AS name,
       CASE WHEN g.user_id IS NULL THEN g.phone ELSE u.phone END AS phone
FROM public.security_guards g
LEFT JOIN public.users u ON u.id = g.user_id AND u.role = 'security' AND u.status = 'aktif'
WHERE public.app_is_member() OR public.app_is_security();
GRANT SELECT ON public.v_guard_contacts TO complex_app;
