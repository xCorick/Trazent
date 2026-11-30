/** Formato del código de empresa (S-02): minúsculas, números y guiones, de 3 a 40 caracteres. */
export const COMPANY_CODE_PATTERN = /^[a-z0-9-]{3,40}$/;

export const isValidCompanyCode = (code: string | undefined): code is string =>
  typeof code === 'string' && COMPANY_CODE_PATTERN.test(code);

/** Limpia lo que escribe el usuario: sin espacios y en minúsculas. */
export const normalizeCompanyCode = (value: string) => value.trim().toLowerCase();
