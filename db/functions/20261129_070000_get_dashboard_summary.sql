-- Counters for the web panel dashboard (dashboard.summary), in one query.
--   attendances_today / inside_geofence: attendances received today in p_timezone.
--   requires_review (D-14): attendances flagged by the system (outside geofence, imprecise or mocked GPS)
--                           that nobody has reviewed yet.
--   pending_attendances (D-27): every attendance still pending review, flagged or not.
--   pending_evidences: evidences still pending review.
--   active_tasks: tasks pending or in progress.
-- The backlog counters (review, evidences, tasks) are not limited to today.

CREATE OR REPLACE FUNCTION public.get_dashboard_summary(
    p_company_id uuid,
    p_timezone text DEFAULT 'America/Hermosillo'
) RETURNS TABLE(
    attendances_today integer,
    inside_geofence integer,
    requires_review integer,
    pending_attendances integer,
    pending_evidences integer,
    active_tasks integer
)
    LANGUAGE plpgsql STABLE
AS $function$
DECLARE
    v_day_start timestamp with time zone :=
        date_trunc('day', now() AT TIME ZONE p_timezone) AT TIME ZONE p_timezone;
BEGIN
    RETURN QUERY
    SELECT
        (SELECT count(*)::integer FROM public.attendances a
          WHERE a.company_id = p_company_id
            AND a.received_at_server >= v_day_start
            AND a.received_at_server < v_day_start + interval '1 day'),
        (SELECT count(*)::integer FROM public.attendances a
          WHERE a.company_id = p_company_id
            AND a.geofence_status = 0
            AND a.received_at_server >= v_day_start
            AND a.received_at_server < v_day_start + interval '1 day'),
        (SELECT count(*)::integer FROM public.attendances a
          WHERE a.company_id = p_company_id
            AND a.requires_review
            AND a.review_status = 0),
        (SELECT count(*)::integer FROM public.attendances a
          WHERE a.company_id = p_company_id
            AND a.review_status = 0),
        (SELECT count(*)::integer FROM public.evidences e
          WHERE e.company_id = p_company_id
            AND e.review_status = 0),
        (SELECT count(*)::integer FROM public.tasks t
          WHERE t.company_id = p_company_id
            AND t.status IN (0, 1));
END;
$function$;
