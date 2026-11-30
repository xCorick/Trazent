-- Returns TRUE when a capture's client_id is already registered as an attendance or an evidence.
-- uploads.createSignature uses it so a registered photo can't be overwritten in Cloudinary.

CREATE OR REPLACE FUNCTION public.client_id_is_registered(
    p_client_id uuid
) RETURNS boolean
    LANGUAGE sql STABLE
AS $function$
    SELECT EXISTS (SELECT 1 FROM public.attendances a WHERE a.client_id = p_client_id)
        OR EXISTS (SELECT 1 FROM public.evidences e WHERE e.client_id = p_client_id);
$function$;
