export class ApiError extends Error {
  readonly status: number;
  /** `errors[].extensions.code` de la API (o NETWORK / TIMEOUT), si vino uno. */
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Error que vale la pena reintentar más tarde: sin red, tiempo agotado, sesión
 * vencida (se reintenta al volver a iniciar sesión) o falla del servidor.
 */
export function isRetryable(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true; // fetch lanza TypeError cuando no hay red.
  // status 0 = sin red (transport.ts lo marca con el código NETWORK).
  return (
    error.status === 0 || error.status === 401 || error.status === 408 || error.status === 429 || error.status >= 500
  );
}

/** Mensaje legible para mostrar al usuario. */
export function errorMessage(error: unknown, fallback = 'Ocurrió un error. Intenta de nuevo.'): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
