import { ApiError } from './apiError';
import { session } from './session';
import { postGraphql } from './transport';

export { gql } from './gql';

/**
 * Códigos con los que la API responde cuando el token ya no sirve. GraphQL.AspNet responde
 * ACCESS_DENIED cuando un `[Authorize]` falla porque el token venció.
 */
const AUTH_ERROR_CODES = new Set(['UNAUTHENTICATED', 'ACCESS_DENIED']);

/** Sin red no se sabe si la sesión sigue siendo válida: se conserva y el error llega como NETWORK. */
const isNetworkError = (error: unknown) => error instanceof ApiError && error.code === 'NETWORK';

interface GraphqlOptions {
  /** Empresa para una petición sin sesión (el login). Por defecto, la de la sesión o la ruta. */
  companyCode?: string;
  /** false en las operaciones que no llevan token (login). */
  auth?: boolean;
}

/**
 * Ejecuta una query o mutation contra `<API>/graphql` con la empresa (`X-Company-Code`) y el token.
 * Renueva el token antes de que venza y, si la API lo rechaza, lo renueva una vez y repite la petición.
 */
export async function graphql<TData>(
  document: string,
  variables?: object,
  options: GraphqlOptions = {},
): Promise<TData> {
  const companyCode = options.companyCode ?? session.companyCode();
  if (!companyCode) throw new ApiError('Elige la empresa con la que vas a trabajar.', 400, 'NO_COMPANY');

  if (options.auth === false) return postGraphql<TData>(document, variables, { companyCode });

  let accessToken: string | null;
  try {
    accessToken = await session.validAccessToken();
  } catch (error) {
    if (isNetworkError(error)) throw error;
    session.expire();
    throw new ApiError('UNAUTHENTICATED', 401, 'UNAUTHENTICATED');
  }

  try {
    return await postGraphql<TData>(document, variables, { companyCode, accessToken });
  } catch (error) {
    const authFailed = error instanceof ApiError && error.code !== undefined && AUTH_ERROR_CODES.has(error.code);
    if (!authFailed || !accessToken) throw error;

    // El token pudo vencer o ser revocado: se renueva una vez y se repite la petición.
    let renewed: string;
    try {
      renewed = (await session.refresh()).accessToken;
    } catch (refreshError) {
      if (isNetworkError(refreshError)) throw refreshError;
      session.expire();
      throw new ApiError('UNAUTHENTICATED', 401, 'UNAUTHENTICATED');
    }
    // Si con el token nuevo vuelve a fallar, es falta de permiso real y el error llega a la pantalla.
    return postGraphql<TData>(document, variables, { companyCode, accessToken: renewed });
  }
}
