import { mockApi } from '@/mocks/mockApi';
import { ApiError } from '@/services/apiError';
import { USER_FIELDS } from '@/services/fragments';
import { gql, graphql } from '@/services/graphql';
import { mocksEnabled } from '@/services/mode';
import type { ChangePasswordRequest, LoginRequest, LoginResponse, User } from '@/types';

const LOGIN = gql`
  mutation Login($input: LoginInput!) {
    auth {
      login(input: $input) {
        accessToken
        refreshToken
        mustChangePassword
        user {
          ...UserFields
        }
      }
    }
  }
  ${USER_FIELDS}
`;

const LOGOUT = gql`
  mutation Logout {
    auth {
      logout
    }
  }
`;

const CHANGE_PASSWORD = gql`
  mutation ChangePassword($input: ChangePasswordInput!) {
    auth {
      changePassword(input: $input)
    }
  }
`;

/**
 * La API responde estos dos casos con códigos genéricos y sin mensaje útil: UNAUTHENTICATED en un login
 * fallido (mismo código que un token vencido) y BAD_USER_INPUT si la contraseña actual no coincide.
 * Aquí se les da el mensaje que corresponde a la pantalla; el resto de errores pasa sin cambios.
 */
const LOGIN_MESSAGES: Record<string, string> = {
  // Por seguridad la API no dice si falló el correo, la contraseña, el estado de la cuenta o el bloqueo.
  UNAUTHENTICATED: 'Correo o contraseña incorrectos. Después de 5 intentos fallidos la cuenta se bloquea 15 minutos.',
  BAD_USER_INPUT: 'Escribe tu correo y tu contraseña.',
};

const CHANGE_PASSWORD_MESSAGES: Record<string, string> = {
  BAD_USER_INPUT: 'La contraseña actual no es correcta o la nueva tiene menos de 8 caracteres.',
};

function withMessage(error: unknown, messages: Record<string, string>): unknown {
  if (error instanceof ApiError && error.code && messages[error.code]) {
    return new ApiError(messages[error.code], error.status, error.code);
  }
  return error;
}

export const authService = {
  login: async (input: LoginRequest): Promise<LoginResponse> => {
    if (mocksEnabled) return mockApi.auth.login(input);
    try {
      const data = await graphql<{ auth: { login: LoginResponse } }>(
        LOGIN,
        { input },
        { companyCode: input.companyCode, auth: false },
      );
      return data.auth.login;
    } catch (error) {
      throw withMessage(error, LOGIN_MESSAGES);
    }
  },
  logout: async (): Promise<void> => {
    if (mocksEnabled) return mockApi.auth.logout();
    await graphql(LOGOUT);
  },
  changePassword: async (input: ChangePasswordRequest): Promise<void> => {
    if (mocksEnabled) return mockApi.auth.changePassword(input);
    try {
      await graphql(CHANGE_PASSWORD, { input });
    } catch (error) {
      throw withMessage(error, CHANGE_PASSWORD_MESSAGES);
    }
  },
  restoreSession: (user: User) => {
    if (mocksEnabled) mockApi.auth.restore(user.id);
  },
};
