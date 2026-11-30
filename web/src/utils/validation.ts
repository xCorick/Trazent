import type { Rule } from 'antd/es/form';

/** Longitudes máximas de las columnas en la base de datos. */
export const MAX_LENGTH = {
  fullName: 150,
  email: 256,
  specialty: 100,
  siteName: 150,
  address: 255,
  taskTitle: 150,
  taskDescription: 500,
  comment: 500,
} as const;

/** Un teléfono de México se guarda como 10 dígitos, sin espacios ni lada internacional. */
export const PHONE_DIGITS = 10;

/** Deja solo los dígitos del teléfono (máximo 10). Quita la lada «52» si se pegó con ella. */
export function phoneDigits(value?: string | null): string {
  let digits = (value ?? '').replace(/\D/g, '');
  if (digits.length > PHONE_DIGITS && digits.startsWith('52')) digits = digits.slice(2);
  return digits.slice(0, PHONE_DIGITS);
}

/** Formato visible del teléfono mientras se escribe: «662 123 4567». */
export function formatPhone(value?: string | null): string {
  const digits = phoneDigits(value);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)} ${digits.slice(3)}`;
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
}

/** Letras (con acentos), espacios, punto, apóstrofo y guion. */
const PERSON_NAME = /^[\p{L}][\p{L}\s.'-]*$/u;

/** Campo de texto obligatorio: no acepta solo espacios y respeta el máximo de la base. */
export const requiredText = (message: string, max: number): Rule[] => [
  { required: true, whitespace: true, message },
  { max, message: `Máximo ${max} caracteres.` },
];

export const personNameRules: Rule[] = [
  ...requiredText('Escribe el nombre.', MAX_LENGTH.fullName),
  { min: 3, message: 'Escribe al menos 3 caracteres.' },
  { pattern: PERSON_NAME, message: 'Usa solo letras, espacios, puntos o guiones.' },
];

export const emailRules: Rule[] = [
  { required: true, whitespace: true, message: 'Escribe el correo.' },
  { type: 'email', message: 'El correo no es válido.' },
  { max: MAX_LENGTH.email, message: `Máximo ${MAX_LENGTH.email} caracteres.` },
];

/** Teléfono opcional: si se escribe, deben ser exactamente 10 dígitos. */
export const phoneRules: Rule[] = [
  {
    validator: (_, value?: string) => {
      const digits = phoneDigits(value);
      return digits.length === 0 || digits.length === PHONE_DIGITS
        ? Promise.resolve()
        : Promise.reject(new Error(`El teléfono debe tener ${PHONE_DIGITS} dígitos.`));
    },
  },
];

/**
 * Los textos se guardan en MAYÚSCULAS (menos el correo y las contraseñas). En pantalla se ven así con la
 * clase `tz-uppercase` (CSS), y al enviar se convierten con estas funciones. Se hace al enviar y no al
 * escribir porque cambiar el valor en cada tecla mueve el cursor al final del campo.
 */
const LOCALE = 'es-MX';

/** Una línea: quita espacios sobrantes y pasa a mayúsculas. Vacío → undefined (campo opcional). */
export function upperText(value?: string | null): string | undefined {
  return cleanText(value)?.toLocaleUpperCase(LOCALE);
}

/** Texto de varias líneas: respeta los saltos de línea, quita espacios al inicio y al final. */
export function upperMultiline(value?: string | null): string | undefined {
  const text = (value ?? '').trim();
  return text === '' ? undefined : text.toLocaleUpperCase(LOCALE);
}

/** Quita espacios sobrantes; un texto vacío se envía como undefined (campo opcional). */
export function cleanText(value?: string | null): string | undefined {
  const text = (value ?? '').trim().replace(/\s+/g, ' ');
  return text === '' ? undefined : text;
}
