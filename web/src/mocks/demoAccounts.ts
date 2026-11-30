/** Cuentas de demostración del modo simulado. Se entra por la empresa `demo` (S-03). */
export interface DemoAccount {
  label: string;
  description: string;
  email: string;
  password: string;
}

export const demoAccounts: DemoAccount[] = [
  {
    label: 'Administrador',
    description: 'Usuarios, sitios, geocercas y reportes',
    email: 'admin@trazent.mx',
    password: 'demo1234',
  },
  {
    label: 'Supervisor',
    description: 'Asignar tareas y revisar evidencias',
    email: 'supervisor@trazent.mx',
    password: 'demo1234',
  },
];
