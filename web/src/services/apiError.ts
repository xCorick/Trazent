export class ApiError extends Error {
  readonly status: number;
  /** `errors[].extensions.code` de la API, si vino uno. */
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Mensajes en español para los códigos que devuelve la API. Se usan cuando el mensaje del servidor
 * no sirve para mostrarse (viene vacío, es el propio código o está en inglés).
 */
const FRIENDLY_BY_CODE: Record<string, string> = {
  UNAUTHENTICATED: 'Tu sesión expiró. Inicia sesión de nuevo.',
  FORBIDDEN: 'No tienes permiso para hacer esto.',
  ACCESS_DENIED: 'No tienes permiso para hacer esto.',
  NOT_FOUND: 'No se encontró lo que buscas.',
  NOT_FOUND_ELEMENT: 'No se encontró lo que buscas.',
  SITE_NOT_FOUND: 'El sitio no existe o no está disponible.',
  CONFLICT: 'Ya existe un registro con esos datos.',
  BAD_USER_INPUT: 'Revisa los datos e intenta de nuevo.',
  MODEL_VALIDATION_ERROR: 'Revisa los datos e intenta de nuevo.',
  INVALID_VARIABLE_VALUE: 'Revisa los datos e intenta de nuevo.',
  PASSWORD_IS_REQUIRED: 'Escribe la contraseña.',
  INVALID_DOCUMENT: 'El panel y la API no coinciden en esta operación. Avisa al equipo de desarrollo.',
  INTERNAL_SERVER_ERROR: 'Ocurrió un error en el servidor. Intenta de nuevo en unos minutos.',
  UNHANDLED_EXCEPTION: 'Ocurrió un error en el servidor. Intenta de nuevo en unos minutos.',
  NETWORK: 'No se pudo conectar con el servidor. Revisa tu conexión.',
};

/** Mensajes del servidor que llegan en inglés, con su versión para el usuario. */
const ENGLISH_MESSAGES: [RegExp, string][] = [
  [/^company not found/i, 'No existe una empresa con ese código. Revisa la dirección del panel.'],
  [/^missing x-company-code/i, 'Elige la empresa con la que vas a trabajar.'],
  [/^session does not belong/i, 'Tu sesión pertenece a otra empresa. Inicia sesión de nuevo.'],
  [/^access denied/i, 'No tienes permiso para hacer esto.'],
];

/** true si el mensaje no sirve para el usuario: vacío, igual al código o con forma de código. */
function isTechnical(message: string, code?: string): boolean {
  const text = message.trim();
  return !text || text === code || /^[A-Z][A-Z0-9_]+$/.test(text);
}

/** Mensaje legible para mostrar al usuario. */
export function errorMessage(error: unknown, fallback = 'Ocurrió un error. Intenta de nuevo.'): string {
  if (error instanceof ApiError) {
    const translated = ENGLISH_MESSAGES.find(([pattern]) => pattern.test(error.message.trim()));
    if (translated) return translated[1];
    if (!isTechnical(error.message, error.code)) return error.message;
    return (error.code && FRIENDLY_BY_CODE[error.code]) || FRIENDLY_BY_CODE[error.message.trim()] || fallback;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
