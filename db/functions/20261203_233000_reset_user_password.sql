-- reset_user_password: an administrator gives a user a new temporary password (users.resetPassword).
-- Same as an account just created: must_change_password = true, so the user has to change it on the
-- next login (D-17, D-25). It also unlocks the account and closes every open session (refresh tokens),
-- because whoever had the old password must not keep using the system.
-- Returns false when the user doesn't exist in that company.

CREATE OR REPLACE FUNCTION public.reset_user_password(
    p_id uuid,
    p_company_id uuid,
    p_password_hash text,
    p_security_stamp text
) RETURNS boolean
    LANGUAGE plpgsql
AS $function$
DECLARE
    v_id uuid;
BEGIN
    UPDATE public.users u
       SET password_hash = p_password_hash,
           security_stamp = p_security_stamp,
           must_change_password = true,
           access_failed_count = 0,
           lockout_end = NULL,
           updated_at = now()
     WHERE u.id = p_id
       AND u.company_id = p_company_id
    RETURNING u.id INTO v_id;

    IF v_id IS NOT NULL THEN
        UPDATE public.refresh_tokens r
           SET revoked_at = now()
         WHERE r.user_id = p_id
           AND r.revoked_at IS NULL;
    END IF;

    RETURN v_id IS NOT NULL;
END;
$function$;
