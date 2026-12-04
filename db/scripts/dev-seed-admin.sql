-- SOLO PARA DESARROLLO LOCAL. No es una migración: no lo apliques en Neon.
-- Crea un administrador en la Empresa Demo para entrar al panel web:
--   código de empresa: demo   correo: admin@trazent.mx   contraseña: demo1234
-- Requiere haber corrido antes dev-seed-login.sql (crea la Empresa Demo).
-- Uso:  psql -U postgres -d trazent_dev -f db/scripts/dev-seed-admin.sql
-- Se puede correr varias veces: si el registro ya existe, no hace nada.

INSERT INTO public.users (id, company_id, full_name, role, status, user_name, email,
                          password_hash, security_stamp, concurrency_stamp)
VALUES ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001',
        'Administrador Demo', 0, 0, 'admin@trazent.mx', 'admin@trazent.mx',
        -- Mismo hash de "demo1234" que dev-seed-login.sql (PasswordHasher de ASP.NET Identity).
        'AQAAAAIAAYagAAAAEMslqNSxsYlzaU3uMJDMRMjtRFweXC1ti5dsC9JHk9PcV0F0R3ArVmWJbzynr9XIrQ==',
        gen_random_uuid()::text, gen_random_uuid()::text)
ON CONFLICT DO NOTHING;
