-- register_evidence now checks the task before inserting: it must belong to the user's company,
-- be assigned to the user, and still be open (pending or in progress).
-- A repeated client_id still returns the existing record (offline retries), before any check.
-- Rejections raise P0001 with a fixed message the API maps to an error code:
--   USER_NOT_ALLOWED, TASK_NOT_FOUND, TASK_NOT_ASSIGNED, TASK_CLOSED.

CREATE OR REPLACE FUNCTION public.register_evidence(
    p_client_id uuid,
    p_user_id uuid,
    p_task_id uuid,
    p_file_key character varying,
    p_captured_at_device timestamp with time zone,
    p_comment character varying DEFAULT NULL,
    p_latitude double precision DEFAULT NULL,
    p_longitude double precision DEFAULT NULL
) RETURNS TABLE(
    evidence_id uuid,
    is_duplicate boolean,
    uploaded_at timestamp with time zone,
    task_status smallint
)
    LANGUAGE plpgsql
AS $function$
#variable_conflict use_column
DECLARE
    v_existing public.evidences%ROWTYPE;
    v_company_id uuid;
    v_user_role smallint;
    v_user_status smallint;
    v_task_status smallint;
    v_task_assignee uuid;
    v_comment text := NULLIF(btrim(COALESCE(p_comment, '')), '');
    v_new_id uuid;
BEGIN
    SELECT * INTO v_existing FROM public.evidences e WHERE e.client_id = p_client_id;
    IF FOUND THEN
        RETURN QUERY
        SELECT v_existing.id, TRUE, v_existing.uploaded_at,
               (SELECT t.status FROM public.tasks t WHERE t.id = v_existing.task_id);
        RETURN;
    END IF;

    SELECT u.company_id, u.role, u.status
      INTO v_company_id, v_user_role, v_user_status
      FROM public.users u
     WHERE u.id = p_user_id;

    IF NOT FOUND OR v_user_role <> 2 OR v_user_status <> 0 THEN
        RAISE EXCEPTION 'USER_NOT_ALLOWED' USING ERRCODE = 'P0001';
    END IF;

    SELECT t.status, t.assigned_to_id
      INTO v_task_status, v_task_assignee
      FROM public.tasks t
     WHERE t.id = p_task_id
       AND t.company_id = v_company_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'TASK_NOT_FOUND' USING ERRCODE = 'P0001';
    END IF;

    IF v_task_assignee <> p_user_id THEN
        RAISE EXCEPTION 'TASK_NOT_ASSIGNED' USING ERRCODE = 'P0001';
    END IF;

    IF v_task_status NOT IN (0, 1) THEN
        RAISE EXCEPTION 'TASK_CLOSED' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO public.evidences (client_id, company_id, task_id, user_id, file_key, comment,
                                  latitude, longitude, captured_at_device)
    VALUES (p_client_id, v_company_id, p_task_id, p_user_id, btrim(p_file_key), v_comment,
            p_latitude, p_longitude, p_captured_at_device)
    ON CONFLICT (client_id) DO NOTHING
    RETURNING id INTO v_new_id;

    IF v_new_id IS NULL THEN
        SELECT * INTO v_existing FROM public.evidences e WHERE e.client_id = p_client_id;
        RETURN QUERY SELECT v_existing.id, TRUE, v_existing.uploaded_at, v_task_status;
        RETURN;
    END IF;

    -- The first evidence moves a pending task to "in progress".
    IF v_task_status = 0 THEN
        UPDATE public.tasks t SET status = 1, updated_at = NOW() WHERE t.id = p_task_id;
        v_task_status := 1;
    END IF;

    RETURN QUERY
    SELECT e.id, FALSE, e.uploaded_at, v_task_status
      FROM public.evidences e
     WHERE e.id = v_new_id;
END;
$function$;
