import * as SecureStore from 'expo-secure-store';

/**
 * Código de empresa (multiempresa, D-22). Se pide en el primer inicio de sesión y se
 * guarda en el teléfono. graphql.ts lo envía en el encabezado X-Company-Code (S-01).
 */
const KEY = 'trazent.companyCode';

/** Formato del código (S-02): minúsculas, números y guiones, de 3 a 40 caracteres. */
export const COMPANY_CODE_PATTERN = /^[a-z0-9-]{3,40}$/;

let cache: string | null = null;

export const companyStorage = {
  async load(): Promise<string | null> {
    if (cache) return cache;
    cache = await SecureStore.getItemAsync(KEY);
    return cache;
  },
  async save(code: string): Promise<void> {
    cache = code;
    await SecureStore.setItemAsync(KEY, code);
  },
  get: (): string | null => cache,
};
