import { env } from '@/config/env';
import { ApiError } from './apiError';

/** Encabezado con el que la API elige la base de datos de la empresa (D-21, S-01). */
export const COMPANY_HEADER = 'X-Company-Code';

const TIMEOUT_MS = 15_000;

interface GraphQLErrorItem {
  message: string;
  extensions?: { code?: string };
}

/**
 * Estatus HTTP equivalente de cada `errors[].extensions.code` (docs/api-graphql.md), para que
 * isRetryable() decida si la cola sin conexión reintenta. GraphQL.AspNet responde ACCESS_DENIED
 * cuando un `[Authorize]` falla porque el token venció.
 */
const STATUS_BY_CODE: Record<string, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  ACCESS_DENIED: 403,
  NOT_FOUND: 404,
  NOT_FOUND_ELEMENT: 404,
  SITE_NOT_FOUND: 404,
  CONFLICT: 409,
  BAD_USER_INPUT: 422,
  MODEL_VALIDATION_ERROR: 422,
  INVALID_VARIABLE_VALUE: 422,
  PASSWORD_IS_REQUIRED: 422,
  INVALID_DOCUMENT: 400,
  SYNTAX_ERROR: 400,
  GRAPHQL_PARSE_FAILED: 400,
  GRAPHQL_VALIDATION_FAILED: 400,
};

export interface TransportOptions {
  companyCode: string | null;
  accessToken?: string | null;
}

/**
 * Una sola petición a `<API>/graphql`, sin renovar la sesión. La usan graphql() y la renovación
 * de tokens (session.ts), que no puede pasar por graphql() porque esta renueva a su vez.
 */
export async function postGraphql<TData>(
  document: string,
  variables: object | undefined,
  { companyCode, accessToken }: TransportOptions,
): Promise<TData> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (companyCode) headers[COMPANY_HEADER] = companyCode;
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${env.apiUrl}/graphql`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query: document, variables }),
      signal: controller.signal,
    });
  } catch {
    if (controller.signal.aborted) {
      throw new ApiError('El servidor tardó demasiado en responder. Intenta de nuevo.', 408, 'TIMEOUT');
    }
    throw new ApiError('No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.', 0, 'NETWORK');
  } finally {
    clearTimeout(timeout);
  }

  let body: { data?: TData | null; errors?: GraphQLErrorItem[] } | undefined;
  try {
    body = (await response.json()) as typeof body;
  } catch {
    // Respuesta sin JSON (por ejemplo, un error del proxy).
  }

  const error = body?.errors?.[0];
  if (error) {
    const code = error.extensions?.code ?? '';
    // Un código desconocido se trata como falla del servidor (se puede reintentar).
    throw new ApiError(error.message, STATUS_BY_CODE[code] ?? (response.ok ? 500 : response.status), code || undefined);
  }
  if (!response.ok) throw new ApiError(`Error ${response.status}`, response.status);
  if (!body?.data) throw new ApiError('La API no devolvió datos.', 500);
  return body.data;
}
