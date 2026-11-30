import { mockApi } from '@/mocks/mockApi';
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

export const authService = {
  login: async (input: LoginRequest): Promise<LoginResponse> => {
    if (mocksEnabled) return mockApi.auth.login(input);
    const data = await graphql<{ auth: { login: LoginResponse } }>(
      LOGIN,
      { input },
      { companyCode: input.companyCode, auth: false },
    );
    return data.auth.login;
  },
  logout: async (): Promise<void> => {
    if (mocksEnabled) return mockApi.auth.logout();
    await graphql(LOGOUT);
  },
  changePassword: async (input: ChangePasswordRequest): Promise<void> => {
    if (mocksEnabled) return mockApi.auth.changePassword(input);
    await graphql(CHANGE_PASSWORD, { input });
  },
  restoreSession: (user: User) => {
    if (mocksEnabled) mockApi.auth.restore(user.id);
  },
};
