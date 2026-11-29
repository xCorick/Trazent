ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.users.must_change_password IS
    'Indica que la contraseña temporal debe cambiarse antes de usar el sistema.';
