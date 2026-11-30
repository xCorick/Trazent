DROP INDEX IF EXISTS public.ux_users_email_lower;

CREATE UNIQUE INDEX ux_users_company_email_lower
    ON public.users USING btree (company_id, lower((email)::text));
