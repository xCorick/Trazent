-- Returns the same columns as get_attendances_by_company so the Attendance type is complete
-- (coordinates, user and reviewer names, review date) for the contractor's own records.

DROP FUNCTION IF EXISTS public.get_my_attendances(uuid, timestamp with time zone, timestamp with time zone, integer, integer);

CREATE FUNCTION public.get_my_attendances(
    p_id uuid,
    p_from timestamp with time zone DEFAULT NULL,
    p_to timestamp with time zone DEFAULT NULL,
    p_limit integer DEFAULT 50,
    p_offset integer DEFAULT 0
) RETURNS TABLE(
    attendance_id uuid,
    client_id uuid,
    user_id uuid,
    user_full_name character varying,
    site_id uuid,
    site_name character varying,
    attendance_type smallint,
    captured_at_device timestamp with time zone,
    received_at_server timestamp with time zone,
    latitude double precision,
    longitude double precision,
    accuracy_meters real,
    distance_meters real,
    is_mocked boolean,
    geofence_status smallint,
    requires_review boolean,
    review_status smallint,
    verification_method smallint,
    reviewer_id uuid,
    reviewer_full_name character varying,
    reviewer_comment character varying,
    reviewed_at timestamp with time zone,
    sync_status smallint,
    photo_key character varying,
    total_count bigint
)
    LANGUAGE plpgsql STABLE
AS $function$
BEGIN
    RETURN QUERY
    SELECT a.id, a.client_id, a.user_id, u.full_name, a.site_id, s.name, a.type, a.captured_at_device,
           a.received_at_server, a.latitude, a.longitude, a.accuracy_meters, a.distance_meters,
           a.is_mocked, a.geofence_status, a.requires_review, a.review_status,
           a.verification_method, a.reviewer_id, r.full_name, a.reviewer_comment, a.reviewed_at,
           a.sync_status, a.photo_key, count(*) OVER ()
      FROM public.attendances a
      JOIN public.users u ON u.id = a.user_id
      JOIN public.sites s ON s.id = a.site_id
      LEFT JOIN public.users r ON r.id = a.reviewer_id
     WHERE a.user_id = p_id
       AND (p_from IS NULL OR a.received_at_server >= p_from)
       AND (p_to IS NULL OR a.received_at_server < p_to)
     ORDER BY a.received_at_server DESC
     LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200)
    OFFSET GREATEST(COALESCE(p_offset, 0), 0);
END;
$function$;
