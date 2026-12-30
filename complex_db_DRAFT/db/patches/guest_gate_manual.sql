BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL search_path=public,pg_temp;
DO $guard$ BEGIN
 IF (SELECT replace(prosrc,chr(13),'') FROM pg_proc WHERE oid='public.trg_guest_visit_notify()'::regprocedure) IS DISTINCT FROM $body$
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
END $body$ THEN
   RAISE EXCEPTION 'Versi fungsi berbeda.';
 END IF;
 IF (SELECT replace(prosrc,chr(13),'') FROM pg_proc WHERE oid='public.gate_manual(text,text,text,text,smallint,text,text,text)'::regprocedure) IS DISTINCT FROM $body$
DECLARE vid uuid;
BEGIN
 IF NOT app_is_security() THEN RAISE insufficient_privilege; END IF;
 INSERT INTO guest_visits(reporter_id,visitor_name,visitor_address,visitor_phone,vehicle_plate,
 host_block_id,host_house,host_unit_id,host_name,purpose)
 VALUES(app_uid(),trim(n),trim(addr),nullif(ph,''),nullif(upper(trim(pl)),''),blk,upper(trim(house)),
 (SELECT id FROM units WHERE block_id=blk AND house_number=upper(trim(house))),trim(host),trim(why))
 RETURNING id INTO vid;
 RETURN vid;
END $body$ THEN
   RAISE EXCEPTION 'Versi fungsi berbeda.';
 END IF;
END $guard$;
CREATE OR REPLACE FUNCTION public.trg_guest_visit_notify()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE r record;
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.guest_session_id IS NULL AND NEW.reporter_id=app_uid() AND app_is_security() THEN
      RETURN NEW;
    END IF;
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

CREATE OR REPLACE FUNCTION public.gate_manual(n text,addr text,ph text,pl text,blk smallint,house text,host text,why text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE vid uuid;
BEGIN
 IF app_is_security() IS NOT TRUE OR app_uid() IS NULL THEN RAISE insufficient_privilege; END IF;
 INSERT INTO guest_visits(reporter_id,visitor_name,visitor_address,visitor_phone,vehicle_plate,
 host_block_id,host_house,host_unit_id,host_name,purpose)
 VALUES(app_uid(),trim(n),trim(addr),nullif(ph,''),nullif(upper(trim(pl)),''),blk,upper(trim(house)),
 (SELECT id FROM units WHERE block_id=blk AND house_number=upper(trim(house))),trim(host),trim(why))
 RETURNING id INTO vid;
 IF gate_action(vid,'aktif',NULL,true) IS DISTINCT FROM 'ok' THEN
   RAISE EXCEPTION 'Tujuan tidak cocok.';
 END IF;
 RETURN vid;
END $$;

COMMIT;
