-- SOLO PARA DESARROLLO LOCAL. No es una migración: no lo apliques en Neon.
-- Crea una empresa y un contratista para probar el login de la app móvil:
--   código de empresa: el que pongas en Tenants de appsettings.Development.json (ej. demo)
--   correo: contratista@trazent.mx   contraseña: demo1234
-- Uso (Git Bash o PowerShell):  psql -U postgres -d trazent_dev -f db/scripts/dev-seed-login.sql
-- Se puede correr varias veces: si los registros ya existen, no hace nada.

INSERT INTO public.companies (id, name)
VALUES ('00000000-0000-0000-0000-000000000001', 'Empresa Demo')
ON CONFLICT DO NOTHING;

INSERT INTO public.users (id, company_id, full_name, role, status, user_name, email,
                          password_hash, security_stamp, concurrency_stamp)
VALUES ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001',
        'Contratista Demo', 2, 0, 'contratista@trazent.mx', 'contratista@trazent.mx',
        'AQAAAAIAAYagAAAAEMslqNSxsYlzaU3uMJDMRMjtRFweXC1ti5dsC9JHk9PcV0F0R3ArVmWJbzynr9XIrQ==',
        gen_random_uuid()::text, gen_random_uuid()::text)
ON CONFLICT DO NOTHING;

INSERT INTO public.contractors (user_id, company_id, specialty)
VALUES ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'Mantenimiento')
ON CONFLICT DO NOTHING;
