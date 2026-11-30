CREATE OR REPLACE FUNCTION public.change_user_password(
    p_id uuid,
    p_password_hash text,
    p_security_stamp text,
    p_company_id uuid DEFAULT NULL
) RETURNS boolean
    LANGUAGE plpgsql
AS $function$
DECLARE
    v_id uuid;
BEGIN
    UPDATE public.users u
       SET password_hash = p_password_hash,
           security_stamp = p_security_stamp,
           must_change_password = false,
           access_failed_count = 0,
           lockout_end = NULL,
           updated_at = NOW()
     WHERE u.id = p_id
       AND (p_company_id IS NULL OR u.company_id = p_company_id)
    RETURNING u.id INTO v_id;

    IF v_id IS NOT NULL THEN
        UPDATE public.refresh_tokens r
           SET revoked_at = NOW()
         WHERE r.user_id = p_id
           AND r.revoked_at IS NULL;
    END IF;

    RETURN v_id IS NOT NULL;
END;
$function$;
