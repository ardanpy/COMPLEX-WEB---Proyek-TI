-- Hanya untuk database QA baru hasil DEV=accounts.
BEGIN;

UPDATE users SET activated_at = now() WHERE email = 'sari@complex.test';

INSERT INTO dues_bills (unit_id, period, amount_idr, due_date)
SELECT unit_id, date_trunc('month', now())::date,
       CASE email WHEN 'budi@complex.test' THEN 150000 ELSE 175000 END,
       current_date + 7
FROM users WHERE email IN ('budi@complex.test', 'sari@complex.test');

INSERT INTO events (title, location, starts_at, created_by)
SELECT 'Agenda QA ' || event_number, 'Balai warga', now() + event_number * interval '1 day', u.id
FROM users u CROSS JOIN generate_series(1, 4) AS event_number
WHERE u.email = 'admin@complex.test';

INSERT INTO announcements (title, body, category, created_by)
SELECT 'Pengumuman publik QA', 'Informasi untuk pengunjung.', 'komplek', id FROM users WHERE email = 'admin@complex.test';
INSERT INTO announcements (title, body, category, created_by)
SELECT 'Pengumuman internal QA', 'Informasi untuk akun berizin.', 'pengurus', id FROM users WHERE email = 'admin@complex.test';

COMMIT;
