-- /c/Users/Usuario/Downloads/interaxis/PWA/Trazent/db/functions/20261126_104215_get_password_hash.sql
-- Author: maria
-- Date: Thu Nov 26 10:42:16 HMEEUU 2026
--
DROP FUNCTION IF EXISTS public.get_password_hash(text);

CREATE OR REPLACE FUNCTION public.get_password_hash(
    p_id uuid,
    p_company_id uuid
) RETURNS text
    LANGUAGE sql
    STABLE
AS $function$
    SELECT u.password_hash
      FROM public.users u
     WHERE u.id = p_id
       AND u.company_id = p_company_id;
$function$;