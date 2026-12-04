-- register_attendance enforces D-33: a contractor has at most one open check-in at a time.
--   * CHECK_IN is rejected while the contractor has an open check-in (at this site or another).
--   * CHECK_OUT is rejected unless the open check-in is at this same site.
-- "Open" = the contractor's latest movement captured at or before this one is a CHECK_IN from the
-- same local day (p_time_zone). An open check-in from a previous day no longer counts, so a
-- forgotten check-out doesn't block the contractor forever.
-- Movements are ordered by captured_at_device (offline records arrive late but were taken earlier).
-- A repeated client_id still returns the existing record before any check (offline retries).
-- New rejections (P0001):
--   CHECK_IN_ALREADY_OPEN (HINT = name of the site with the open check-in; Npgsql redacts DETAIL),
--   NO_OPEN_CHECK_IN.
-- Adds p_time_zone, so the previous signature is dropped to avoid an ambiguous overload.

DROP FUNCTION IF EXISTS public.register_attendance(
    uuid, uuid, uuid, smallint, timestamp with time zone, double precision, double precision,
    real, boolean, character varying, smallint);

CREATE FUNCTION public.register_attendance(
    p_client_id uuid,
    p_user_id uuid,
    p_site_id uuid,
    p_type smallint,
    p_captured_at_device timestamp with time zone,
    p_latitude double precision,
    p_longitude double precision,
    p_accuracy_meters real,
    p_is_mocked boolean,
    p_photo_key character varying,
    p_sync_status smallint DEFAULT 0,
    p_time_zone text DEFAULT 'UTC'
) RETURNS TABLE(
    attendance_id uuid,
    is_duplicate boolean,
    geofence_status smallint,
    distance_meters real,
    requires_review boolean,
    received_at_server timestamp with time zone
)
    LANGUAGE plpgsql
AS $function$
#variable_conflict use_column
DECLARE
    v_existing public.attendances%ROWTYPE;
    v_company_id uuid;
    v_user_role smallint;
    v_user_status smallint;
    v_site_lat double precision;
    v_site_lon double precision;
    v_site_radius integer;
    v_site_active boolean;
    v_distance double precision;
    v_geofence smallint;
    v_new_id uuid;
    v_last_type smallint;
    v_last_site_id uuid;
    v_last_site_name character varying;
    v_last_captured timestamp with time zone;
    v_open boolean;
BEGIN
    SELECT * INTO v_existing FROM public.attendances a WHERE a.client_id = p_client_id;
    IF FOUND THEN
        RETURN QUERY SELECT v_existing.id, TRUE, v_existing.geofence_status,
                            v_existing.distance_meters, v_existing.requires_review,
                            v_existing.received_at_server;
        RETURN;
    END IF;

    SELECT u.company_id, u.role, u.status
      INTO v_company_id, v_user_role, v_user_status
      FROM public.users u
     WHERE u.id = p_user_id;

    IF NOT FOUND OR v_user_role <> 2 OR v_user_status <> 0 THEN
        RAISE EXCEPTION 'USER_NOT_ALLOWED' USING ERRCODE = 'P0001';
    END IF;

    SELECT s.latitude, s.longitude, s.radius_meters, s.is_active
      INTO v_site_lat, v_site_lon, v_site_radius, v_site_active
      FROM public.sites s
     WHERE s.id = p_site_id
       AND s.company_id = v_company_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'SITE_NOT_FOUND' USING ERRCODE = 'P0001';
    END IF;

    IF NOT v_site_active THEN
        RAISE EXCEPTION 'SITE_INACTIVE' USING ERRCODE = 'P0001';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.site_assignments sa
         WHERE sa.site_id = p_site_id
           AND sa.user_id = p_user_id
    ) THEN
        RAISE EXCEPTION 'SITE_NOT_ASSIGNED' USING ERRCODE = 'P0001';
    END IF;

    -- D-33. Serialize this contractor's registrations so two concurrent check-ins can't both pass.
    PERFORM pg_advisory_xact_lock(hashtext('register_attendance:' || p_user_id::text));

    SELECT a.type, a.site_id, s.name, a.captured_at_device
      INTO v_last_type, v_last_site_id, v_last_site_name, v_last_captured
      FROM public.attendances a
      JOIN public.sites s ON s.id = a.site_id
     WHERE a.user_id = p_user_id
       AND a.captured_at_device <= p_captured_at_device
     ORDER BY a.captured_at_device DESC, a.received_at_server DESC
     LIMIT 1;

    v_open := COALESCE(
        v_last_type = 0
        AND (v_last_captured AT TIME ZONE p_time_zone)::date
            = (p_captured_at_device AT TIME ZONE p_time_zone)::date,
        FALSE);

    IF p_type = 0 AND v_open THEN
        RAISE EXCEPTION 'CHECK_IN_ALREADY_OPEN' USING ERRCODE = 'P0001', HINT = v_last_site_name;
    END IF;

    IF p_type = 1 AND (NOT v_open OR v_last_site_id <> p_site_id) THEN
        RAISE EXCEPTION 'NO_OPEN_CHECK_IN' USING ERRCODE = 'P0001';
    END IF;

    v_distance := public.calculate_distance_meters(p_latitude, p_longitude, v_site_lat, v_site_lon);
    v_geofence := public.evaluate_geofence(v_distance, v_site_radius, p_accuracy_meters, p_latitude, p_longitude);

    INSERT INTO public.attendances (
        client_id, company_id, user_id, site_id, type, captured_at_device,
        latitude, longitude, accuracy_meters, distance_meters, is_mocked,
        photo_key, geofence_status, sync_status
    ) VALUES (
        p_client_id, v_company_id, p_user_id, p_site_id, p_type, p_captured_at_device,
        p_latitude, p_longitude, p_accuracy_meters, v_distance::real, COALESCE(p_is_mocked, FALSE),
        btrim(p_photo_key), v_geofence, p_sync_status
    )
    ON CONFLICT (client_id) DO NOTHING
    RETURNING id INTO v_new_id;

    IF v_new_id IS NULL THEN
        SELECT * INTO v_existing FROM public.attendances a WHERE a.client_id = p_client_id;
        RETURN QUERY SELECT v_existing.id, TRUE, v_existing.geofence_status,
                            v_existing.distance_meters, v_existing.requires_review,
                            v_existing.received_at_server;
        RETURN;
    END IF;

    RETURN QUERY
    SELECT a.id, FALSE, a.geofence_status, a.distance_meters, a.requires_review, a.received_at_server
      FROM public.attendances a
     WHERE a.id = v_new_id;
END;
$function$;
