-- create_task accepts the panel's p_client_id and is idempotent by it: if a task with that client_id
-- already exists in the company, it returns that task (is_duplicate = true) instead of creating another.
-- ON CONFLICT covers two identical requests arriving at the same time.
-- Without p_client_id it behaves as before. The return type changes, so the previous version is dropped.

DROP FUNCTION IF EXISTS public.create_task(
    uuid, uuid, uuid, uuid, character varying, text, timestamp with time zone);

CREATE FUNCTION public.create_task(
    p_company_id uuid,
    p_site_id uuid,
    p_assigned_to_id uuid,
    p_created_by_id uuid,
    p_title character varying,
    p_description text DEFAULT NULL,
    p_due_at timestamp with time zone DEFAULT NULL,
    p_client_id uuid DEFAULT NULL
) RETURNS TABLE(
    task_id uuid,
    is_duplicate boolean
)
    LANGUAGE plpgsql
AS $function$
DECLARE
    v_id uuid;
    v_title text := NULLIF(btrim(COALESCE(p_title, '')), '');
BEGIN
    IF p_client_id IS NOT NULL THEN
        SELECT t.id INTO v_id
          FROM public.tasks t
         WHERE t.client_id = p_client_id
           AND t.company_id = p_company_id;
        IF FOUND THEN
            RETURN QUERY SELECT v_id, TRUE;
            RETURN;
        END IF;
    END IF;

    INSERT INTO public.tasks (company_id, site_id, assigned_to_id, created_by_id, title, description, due_at, client_id)
    VALUES (p_company_id, p_site_id, p_assigned_to_id, p_created_by_id, v_title,
            NULLIF(btrim(COALESCE(p_description, '')), ''), p_due_at, p_client_id)
    ON CONFLICT (client_id) DO NOTHING
    RETURNING id INTO v_id;

    IF v_id IS NULL THEN
        SELECT t.id INTO v_id
          FROM public.tasks t
         WHERE t.client_id = p_client_id
           AND t.company_id = p_company_id;
        RETURN QUERY SELECT v_id, TRUE;
        RETURN;
    END IF;

    RETURN QUERY SELECT v_id, FALSE;
END;
$function$;
