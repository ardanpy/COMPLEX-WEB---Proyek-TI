-- Perubahan tambahan untuk SIGAP petugas dan notifikasi aktivitas Komunitas.
-- Aman dijalankan kembali pada database yang sudah memakai migrasi 13.
BEGIN;

DROP POLICY IF EXISTS sg_sel ON sigap_alerts;
CREATE POLICY sg_sel ON sigap_alerts FOR SELECT TO complex_app
  USING (user_id = app_uid() OR app_is_staff());

DROP POLICY IF EXISTS sg_upd_security ON sigap_alerts;
CREATE POLICY sg_upd_security ON sigap_alerts FOR UPDATE TO complex_app
  USING (app_is_security() AND status IN ('terkirim', 'diterima', 'menuju_lokasi'))
  WITH CHECK (app_is_security() AND status IN ('diterima', 'menuju_lokasi', 'selesai'));

-- Skema opsional lama mempunyai trigger notifikasi petugas terpisah.
DROP TRIGGER IF EXISTS sigap_after_ins_security ON sigap_alerts;

CREATE OR REPLACE FUNCTION trg_sigap_after() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM fn_notify_user(u.id, 'sistem', 'SIGAP: peringatan darurat',
      coalesce(NEW.contact_name, 'Warga') || ' menekan tombol SIGAP.', 'sigap.html',
      'sigap-staff:' || NEW.id || ':' || u.id)
      FROM users u WHERE u.role IN ('admin', 'security') AND u.status = 'aktif';
  ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.user_id IS NOT NULL THEN
    PERFORM fn_notify_user(NEW.user_id, 'sistem', 'Status SIGAP diperbarui',
      'Peringatan Anda: ' || replace(NEW.status::text, '_', ' ') || '.',
      'sigap.html', 'sigap-status:' || NEW.id || ':' || NEW.status);
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION trg_community_notify() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
  owner_id uuid;
BEGIN
  IF TG_TABLE_NAME = 'posts' THEN
    PERFORM fn_notify_user(NEW.author_id, 'komunitas', 'Postingan diterbitkan',
      left(NEW.body, 150), 'komunitas.html', 'post-created:' || NEW.id);
  ELSE
    SELECT author_id INTO owner_id FROM posts WHERE id = NEW.post_id AND deleted_at IS NULL;
    IF owner_id IS NOT NULL AND owner_id <> NEW.author_id THEN
      PERFORM fn_notify_user(owner_id, 'komunitas', 'Komentar baru pada postingan Anda',
        left(NEW.body, 150), 'komunitas.html', 'post-comment:' || NEW.id);
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS community_notify_post ON posts;
CREATE TRIGGER community_notify_post AFTER INSERT ON posts FOR EACH ROW EXECUTE FUNCTION trg_community_notify();
DROP TRIGGER IF EXISTS community_notify_comment ON post_comments;
CREATE TRIGGER community_notify_comment AFTER INSERT ON post_comments FOR EACH ROW EXECUTE FUNCTION trg_community_notify();
REVOKE ALL ON FUNCTION trg_community_notify() FROM PUBLIC;

-- Penghapusan lunak tetap tersembunyi oleh kebijakan SELECT, termasuk bagi penulis.
CREATE OR REPLACE FUNCTION fn_community_remove_post(p_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $remove$
BEGIN
  UPDATE posts SET deleted_at = now(), deleted_by = app_uid()
  WHERE id = p_id AND deleted_at IS NULL AND app_is_member()
    AND (author_id = app_uid() OR app_is_admin());
  RETURN FOUND;
END $remove$;

CREATE OR REPLACE FUNCTION fn_community_remove_comment(p_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $remove$
BEGIN
  UPDATE post_comments SET deleted_at = now(), deleted_by = app_uid()
  WHERE id = p_id AND deleted_at IS NULL AND app_is_member()
    AND (author_id = app_uid() OR app_is_admin());
  RETURN FOUND;
END $remove$;

REVOKE ALL ON FUNCTION fn_community_remove_post(uuid), fn_community_remove_comment(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_community_remove_post(uuid), fn_community_remove_comment(uuid) TO complex_app;

COMMIT;
