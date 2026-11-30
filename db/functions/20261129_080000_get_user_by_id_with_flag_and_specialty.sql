-- 20261128_173003 recreated get_user_by_id to add specialty but dropped
-- must_change_password (added in 20261126_163603), which login and D-25 need.
-- This version returns both.
DROP FUNCTION IF EXISTS public.get_user_by_id(uuid, uuid);

CREATE FUNCTION public.get_user_by_id(
    p_id uuid,
    p_company_id uuid DEFAULT NULL
) RETURNS TABLE(
    user_id uuid,
    company_id uuid,
    company_name character varying,
    company_is_active boolean,
    full_name character varying,
    user_role smallint,
    user_status smallint,
    user_name character varying,
    email character varying,
    phone_number character varying,
    security_stamp text,
    lockout_end timestamp with time zone,
    created_at timestamp with time zone,
    updated_at timestamp with time zone,
    must_change_password boolean,
    specialty character varying
)
    LANGUAGE plpgsql
AS $function$
BEGIN
    RETURN QUERY
    SELECT u.id, u.company_id, c.name, c.is_active, u.full_name, u.role, u.status,
           u.user_name, u.email, u.phone_number, u.security_stamp, u.lockout_end,
           u.created_at, u.updated_at, u.must_change_password, ct.specialty
      FROM public.users u
      JOIN public.companies c ON c.id = u.company_id
      LEFT JOIN public.contractors ct ON ct.user_id = u.id
     WHERE u.id = p_id
       AND (p_company_id IS NULL OR u.company_id = p_company_id);
END;
$function$;
