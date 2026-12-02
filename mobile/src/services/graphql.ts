import { ApiError } from './apiError';
import { companyStorage } from './companyStorage';
import { SESSION_EXPIRED_MESSAGE, isSessionRejected, session } from './session';
import { postGraphql } from './transport';

export { gql } from './gql';

/** Códigos con los que la API responde cuando el token ya no sirve. */
const AUTH_ERROR_CODES = new Set(['UNAUTHENTICATED', 'ACCESS_DENIED']);

interface GraphqlOptions {
  /** false en las operaciones que no llevan token (login). */
  auth?: boolean;
}

/**
 * Ejecuta una query o mutation contra `<API>/graphql` con la empresa (`X-Company-Code`) y el token.
 * Renueva el token antes de que venza y, si la API lo rechaza, lo renueva una vez y repite la petición.
 * Toma como referencia web/src/services/graphql.ts.
 */
export async function graphql<TData>(
  document: string,
  variables?: object,
  options: GraphqlOptions = {},
): Promise<TData> {
  const companyCode = companyStorage.get();
  if (options.auth === false) return postGraphql<TData>(document, variables, { companyCode });

  const accessToken = await renewing(() => session.validAccessToken());

  try {
    return await postGraphql<TData>(document, variables, { companyCode, accessToken });
  } catch (error) {
    const authFailed = error instanceof ApiError && error.code !== undefined && AUTH_ERROR_CODES.has(error.code);
    if (!authFailed || !accessToken) throw error;

    // El token pudo vencer o ser revocado: se renueva una vez y se repite la petición.
    const renewed = (await renewing(() => session.refresh())).accessToken;
    // Si con el token nuevo vuelve a fallar, es falta de permiso real y el error llega a la pantalla.
    return postGraphql<TData>(document, variables, { companyCode, accessToken: renewed });
  }
}

/**
 * Ejecuta una renovación. Si la API rechaza la sesión, la cierra en el teléfono y lanza
 * «Tu sesión expiró…». Sin red o con el servidor caído, deja pasar el error y conserva la sesión,
 * para que la cola sin conexión reintente más tarde.
 */
async function renewing<T>(renew: () => Promise<T>): Promise<T> {
  try {
    return await renew();
  } catch (error) {
    if (!isSessionRejected(error)) throw error;
    await session.expire();
    throw new ApiError(SESSION_EXPIRED_MESSAGE, 401, 'UNAUTHENTICATED');
  }
}
