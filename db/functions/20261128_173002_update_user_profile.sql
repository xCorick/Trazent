DROP FUNCTION IF EXISTS public.update_user_profile(uuid, uuid, character varying, character varying);

CREATE FUNCTION public.update_user_profile(
    p_id uuid,
    p_company_id uuid DEFAULT NULL,
    p_full_name character varying DEFAULT NULL,
    p_email character varying DEFAULT NULL,
    p_user_name character varying DEFAULT NULL,
    p_role smallint DEFAULT NULL,
    p_status smallint DEFAULT NULL,
    p_phone_number character varying DEFAULT NULL,
    p_specialty character varying DEFAULT NULL
) RETURNS uuid
    LANGUAGE plpgsql
AS $function$
DECLARE
    v_id uuid;
    v_role smallint;
    v_company_id uuid;
BEGIN
    UPDATE public.users u
       SET full_name = COALESCE(p_full_name, u.full_name),
           email = COALESCE(p_email, u.email),
           user_name = COALESCE(p_user_name, u.user_name),
           role = COALESCE(p_role, u.role),
           status = COALESCE(p_status, u.status),
           phone_number = COALESCE(p_phone_number, u.phone_number),
           updated_at = NOW()
     WHERE u.id = p_id
       AND (p_company_id IS NULL OR u.company_id = p_company_id)
    RETURNING u.id, u.role, u.company_id INTO v_id, v_role, v_company_id;

    IF v_id IS NULL THEN
        RETURN NULL;
    END IF;

    UPDATE public.contractors ct
       SET phone = COALESCE(p_phone_number, ct.phone),
           specialty = COALESCE(p_specialty, ct.specialty),
           status = COALESCE(p_status, ct.status),
           updated_at = NOW()
     WHERE ct.user_id = v_id
       AND (p_company_id IS NULL OR ct.company_id = p_company_id);

    IF v_role = 2 THEN
        INSERT INTO public.contractors (user_id, company_id, phone, specialty, status)
        VALUES (v_id, v_company_id, p_phone_number, p_specialty, COALESCE(p_status, 0))
        ON CONFLICT (user_id) DO NOTHING;
    END IF;

    RETURN v_id;
END;
$function$;
