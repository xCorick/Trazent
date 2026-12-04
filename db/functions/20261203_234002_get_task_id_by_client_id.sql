-- get_task_id_by_client_id: the task the panel already created with this client_id, if any.
-- The API checks it before validating, so a retry returns the original task even if, meanwhile,
-- the site was deactivated or the contractor changed.

CREATE OR REPLACE FUNCTION public.get_task_id_by_client_id(
    p_client_id uuid,
    p_company_id uuid
) RETURNS uuid
    LANGUAGE sql
    STABLE
AS $function$
    SELECT t.id
      FROM public.tasks t
     WHERE t.client_id = p_client_id
       AND t.company_id = p_company_id;
$function$;
