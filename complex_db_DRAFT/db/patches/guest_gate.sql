-- Run using psql as the schema owner, without -1. New enum values require a commit.
\set ON_ERROR_STOP on
ALTER TYPE public.visit_status ADD VALUE IF NOT EXISTS 'menunggu_verifikasi';
ALTER TYPE public.visit_status ADD VALUE IF NOT EXISTS 'ditolak';
BEGIN;
SET LOCAL search_path=public,pg_temp;
LOCK TABLE guest_visits IN ACCESS EXCLUSIVE MODE;
ALTER TABLE guest_visits
 ADD host_user_id uuid REFERENCES users(id),
 ADD reviewed_by uuid REFERENCES users(id),
 ADD reviewed_at timestamptz,
 ADD closed_by uuid REFERENCES users(id),
 ADD rejection_reason text,
 DROP CONSTRAINT guest_visits_check2,
 ADD CONSTRAINT guest_gate_end CHECK ((status IN ('aktif','menunggu_verifikasi'))=(ended_at IS NULL)),
 ADD CONSTRAINT guest_gate_reason CHECK ((status='ditolak')=(rejection_reason IS NOT NULL));
REVOKE INSERT, UPDATE ON guest_visits FROM complex_app;
ALTER POLICY gv_sel ON guest_visits USING (app_is_security() OR app_is_admin() OR
  (host_user_id=app_uid() AND app_is_member() AND status IN ('aktif','selesai')
   AND host_unit_id=(SELECT unit_id FROM users WHERE id=app_uid())));
DROP TRIGGER guest_visits_notify ON guest_visits;
CREATE OR REPLACE FUNCTION public.trg_guest_visit_before()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE r record; n integer;
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'menunggu_verifikasi';
    NEW.visit_start := now();
    NEW.created_at := now();
    NEW.host_user_id := NULL;
    NEW.reviewed_by := NULL; NEW.reviewed_at := NULL; NEW.rejection_reason := NULL; NEW.closed_by := NULL;
    IF nullif(trim(NEW.host_name),'') IS NULL THEN RAISE EXCEPTION 'Nama tujuan wajib.'; END IF; NEW.ended_at := NULL;
    NEW.valid_until := NEW.visit_start + interval '24 hours';
    IF NEW.visit_start < now() - interval '1 hour' OR NEW.visit_start > now() + interval '24 hours' THEN
      RAISE EXCEPTION 'Waktu kunjungan hanya boleh dari 1 jam lalu sampai 24 jam ke depan.';
    END IF;
    IF NEW.reporter_id IS NOT NULL THEN                      -- jalur warga/admin
      SELECT id, role, unit_id INTO r FROM users WHERE id = NEW.reporter_id;
      IF r.role <> 'security' AND NEW.host_unit_id IS NULL THEN RAISE EXCEPTION 'host_unit_id wajib untuk laporan oleh warga/admin.'; END IF;
      IF r.role = 'warga' AND NEW.host_unit_id IS DISTINCT FROM r.unit_id THEN
        RAISE EXCEPTION 'Warga hanya dapat melaporkan tamu untuk rumahnya sendiri.' USING ERRCODE = '42501';
      END IF;
      SELECT count(*) INTO n FROM guest_visits WHERE reporter_id = r.id AND status = 'aktif' AND valid_until > now();
      IF r.role <> 'security' AND n >= 10 THEN RAISE EXCEPTION 'Terlalu banyak laporan tamu aktif (maks 10).'; END IF;
    END IF;
    IF NEW.host_unit_id IS NOT NULL THEN
      SELECT block_id, house_number INTO NEW.host_block_id, NEW.host_house FROM units WHERE id = NEW.host_unit_id;
    END IF;
    RETURN NEW;
  END IF;
  IF (to_jsonb(NEW) - ARRAY['status','rejection_reason']) IS DISTINCT FROM
     (to_jsonb(OLD) - ARRAY['status','rejection_reason']) THEN
    RAISE EXCEPTION 'Data kunjungan tidak dapat diubah.';
  END IF;
  IF OLD.status='menunggu_verifikasi' AND NEW.status='dibatalkan' AND OLD.guest_session_id IS NOT NULL THEN
    NEW.ended_at := now();
    RETURN NEW;
  END IF;
  IF NOT app_is_security() THEN RAISE insufficient_privilege; END IF;
  IF OLD.status='menunggu_verifikasi' AND OLD.valid_until>now() AND NEW.status IN ('aktif','ditolak') THEN
    NEW.reviewed_by := app_uid(); NEW.reviewed_at := now();
    IF NEW.status='aktif' THEN
      SELECT count(*) INTO n FROM users u
        WHERE u.unit_id=OLD.host_unit_id AND u.role='warga' AND u.status='aktif'
        AND u.activated_at IS NOT NULL AND u.archived_at IS NULL
        AND lower(trim(u.full_name))=lower(trim(OLD.host_name));
      IF n<>1 THEN RAISE EXCEPTION 'Tujuan tidak cocok.' USING ERRCODE='P4701'; END IF;
      SELECT u.id INTO STRICT NEW.host_user_id FROM users u JOIN units un ON u.unit_id=un.id
        WHERE u.unit_id=OLD.host_unit_id AND un.block_id=OLD.host_block_id AND un.house_number=OLD.host_house
        AND u.role='warga' AND u.status='aktif' AND u.activated_at IS NOT NULL AND u.archived_at IS NULL
        AND lower(trim(u.full_name))=lower(trim(OLD.host_name)) FOR SHARE OF u,un;
      NEW.visit_start := now(); NEW.valid_until := now()+interval '24 hours';
    ELSE
      NEW.ended_at := now();
    END IF;
  ELSIF OLD.status='aktif' AND NEW.status='selesai' THEN
    NEW.closed_by := app_uid(); NEW.ended_at := now();
  ELSE RAISE EXCEPTION 'Transisi tidak valid.';
  END IF;
  RETURN NEW;
END $function$;
CREATE OR REPLACE FUNCTION public.fn_guest_report_create(p_token_hash bytea, p_name text, p_address text, p_block_id smallint, p_house text, p_host_name text, p_purpose text, p_phone text, p_plate text, p_visit_start timestamp with time zone, p_ip inet)
 RETURNS TABLE(result text, visit_id uuid)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s guest_sessions%ROWTYPE; v_unit integer; v_house text := upper(btrim(coalesce(p_house, ''))); v_id uuid;
BEGIN
  SELECT * INTO s FROM guest_sessions WHERE token_hash = p_token_hash AND revoked_at IS NULL AND expires_at > now() FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'no_session', NULL::uuid; RETURN; END IF;
  IF EXISTS (SELECT 1 FROM guest_visits WHERE guest_session_id = s.id AND status IN ('aktif','menunggu_verifikasi') AND valid_until > now()) THEN
    RETURN QUERY SELECT 'active_exists', NULL::uuid; RETURN;
  END IF;
  IF p_ip IS NOT NULL AND ((SELECT count(*) FROM guest_visits WHERE ip = p_ip AND created_at > now() - interval '1 hour') >= 3
     OR (SELECT count(*) FROM guest_visits WHERE ip = p_ip AND created_at > now() - interval '24 hours') >= 5) THEN
    RETURN QUERY SELECT 'limit', NULL::uuid; RETURN;
  END IF;
  SELECT id INTO v_unit FROM units WHERE block_id = p_block_id AND house_number = v_house;
  INSERT INTO guest_visits (guest_session_id, visitor_name, visitor_address, visitor_phone, vehicle_plate,
                            host_block_id, host_house, host_unit_id, host_name, purpose, visit_start, ip)
  VALUES (s.id, btrim(p_name), btrim(p_address), nullif(p_phone, ''), nullif(upper(btrim(coalesce(p_plate, ''))), ''),
          p_block_id, v_house, v_unit, nullif(btrim(coalesce(p_host_name, '')), ''), btrim(p_purpose),
          coalesce(p_visit_start, now()), p_ip)
  RETURNING id INTO v_id;
  RETURN QUERY SELECT 'ok', v_id;
EXCEPTION WHEN check_violation OR foreign_key_violation OR not_null_violation OR raise_exception THEN
  RETURN QUERY SELECT 'invalid', NULL::uuid;
END $function$;
CREATE OR REPLACE FUNCTION public.fn_guest_report_end(p_token_hash bytea, p_visit_id uuid, p_status visit_status)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s_id uuid;
BEGIN
  IF p_status IS DISTINCT FROM 'dibatalkan'::visit_status THEN RETURN 'invalid'; END IF;
  SELECT id INTO s_id FROM guest_sessions WHERE token_hash = p_token_hash AND revoked_at IS NULL AND expires_at > now();
  IF s_id IS NULL THEN RETURN 'no_session'; END IF;
  UPDATE guest_visits SET status = p_status WHERE id = p_visit_id AND guest_session_id = s_id AND status = 'menunggu_verifikasi' AND valid_until>now();
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  RETURN 'ok';
END $function$;
CREATE OR REPLACE FUNCTION public.trg_guest_visit_notify()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE r record;
BEGIN
  IF TG_OP='INSERT' THEN
    FOR r IN SELECT id FROM users WHERE role='security' AND status='aktif' AND activated_at IS NOT NULL AND archived_at IS NULL LOOP
      PERFORM fn_notify_user(r.id,'sistem','Pengajuan tamu baru','Periksa identitas tamu di Buku Tamu.',
        'keamanan.html','gate:'||NEW.id||':'||r.id);
    END LOOP;
  ELSIF OLD.status='menunggu_verifikasi' AND NEW.status='aktif' THEN
    PERFORM fn_notify_user(NEW.host_user_id,'sistem','Tamu untuk Anda',
      left(NEW.visitor_name||' telah diverifikasi oleh Satpam.',500),'notifikasi.html','arrival:'||NEW.id);
  END IF;
  RETURN NEW;
END $function$;

CREATE TRIGGER guest_visits_notify AFTER INSERT OR UPDATE OF status ON guest_visits
FOR EACH ROW EXECUTE FUNCTION trg_guest_visit_notify();

CREATE FUNCTION gate_manual(n text,addr text,ph text,pl text,blk smallint,house text,host text,why text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE vid uuid;
BEGIN
 IF NOT app_is_security() THEN RAISE insufficient_privilege; END IF;
 INSERT INTO guest_visits(reporter_id,visitor_name,visitor_address,visitor_phone,vehicle_plate,
 host_block_id,host_house,host_unit_id,host_name,purpose)
 VALUES(app_uid(),trim(n),trim(addr),nullif(ph,''),nullif(upper(trim(pl)),''),blk,upper(trim(house)),
 (SELECT id FROM units WHERE block_id=blk AND house_number=upper(trim(house))),trim(host),trim(why))
 RETURNING id INTO vid;
 RETURN vid;
END $$;

CREATE FUNCTION gate_action(vid uuid,action text,reason text,checked boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT app_is_security() THEN RAISE insufficient_privilege; END IF;
 IF action='aktif' AND checked IS TRUE THEN
   UPDATE guest_visits SET status='aktif' WHERE id=vid AND status='menunggu_verifikasi' AND valid_until>now();
 ELSIF action='ditolak' AND length(trim(reason)) BETWEEN 3 AND 300 THEN
   UPDATE guest_visits SET status='ditolak', rejection_reason=trim(reason)
     WHERE id=vid AND status='menunggu_verifikasi' AND valid_until>now();
 ELSIF action='selesai' THEN
   UPDATE guest_visits SET status='selesai' WHERE id=vid AND status='aktif' AND valid_until>now();
 ELSE RETURN 'invalid'; END IF;
 IF NOT FOUND THEN RETURN 'conflict'; END IF;
 RETURN 'ok';
EXCEPTION WHEN SQLSTATE 'P4701' OR no_data_found OR too_many_rows THEN RETURN 'mismatch';
END $$;
REVOKE ALL ON FUNCTION gate_manual(text,text,text,text,smallint,text,text,text),gate_action(uuid,text,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gate_manual(text,text,text,text,smallint,text,text,text),gate_action(uuid,text,text,boolean) TO complex_app;
COMMIT;
