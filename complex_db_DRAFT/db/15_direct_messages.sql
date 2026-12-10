-- Pesan teks satu lawan satu untuk akun COMPLEX.
BEGIN;

CREATE TABLE IF NOT EXISTS direct_messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sender_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  recipient_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  CHECK (sender_id <> recipient_id),
  CHECK (read_at IS NULL OR read_at >= created_at)
);
CREATE INDEX IF NOT EXISTS direct_messages_sender_idx ON direct_messages (sender_id, recipient_id, id DESC);
CREATE INDEX IF NOT EXISTS direct_messages_recipient_idx ON direct_messages (recipient_id, sender_id, id DESC);
CREATE INDEX IF NOT EXISTS direct_messages_unread_idx ON direct_messages (recipient_id, sender_id) WHERE read_at IS NULL;

CREATE OR REPLACE VIEW v_message_contacts WITH (security_barrier = true) AS
  SELECT u.id, u.full_name AS name, u.role, b.name AS block
  FROM users u LEFT JOIN units un ON un.id = u.unit_id LEFT JOIN blocks b ON b.id = un.block_id
  WHERE app_uid() IS NOT NULL AND u.status = 'aktif' AND u.activated_at IS NOT NULL;

ALTER TABLE direct_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS dm_select ON direct_messages;
CREATE POLICY dm_select ON direct_messages FOR SELECT TO complex_app
  USING (sender_id = app_uid() OR recipient_id = app_uid());
DROP POLICY IF EXISTS dm_insert ON direct_messages;
CREATE POLICY dm_insert ON direct_messages FOR INSERT TO complex_app
  WITH CHECK (sender_id = app_uid() AND EXISTS (SELECT 1 FROM v_message_contacts WHERE id = recipient_id));
DROP POLICY IF EXISTS dm_read ON direct_messages;
CREATE POLICY dm_read ON direct_messages FOR UPDATE TO complex_app
  USING (recipient_id = app_uid() AND read_at IS NULL)
  WITH CHECK (recipient_id = app_uid() AND read_at IS NOT NULL);

GRANT SELECT ON v_message_contacts, direct_messages TO complex_app;
GRANT INSERT (sender_id, recipient_id, body), UPDATE (read_at) ON direct_messages TO complex_app;
GRANT USAGE ON SEQUENCE direct_messages_id_seq TO complex_app;

CREATE OR REPLACE FUNCTION trg_direct_message_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM fn_notify_user(NEW.recipient_id, 'sistem', 'Pesan baru',
    'Anda menerima pesan pribadi di COMPLEX.', 'pesan.html?dengan=' || NEW.sender_id,
    'direct-message:' || NEW.id);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION trg_direct_message_notify() FROM PUBLIC;
DROP TRIGGER IF EXISTS direct_message_notify ON direct_messages;
CREATE TRIGGER direct_message_notify AFTER INSERT ON direct_messages
  FOR EACH ROW EXECUTE FUNCTION trg_direct_message_notify();

COMMIT;
