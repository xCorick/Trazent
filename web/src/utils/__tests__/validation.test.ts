import { describe, expect, it } from 'vitest';
import { formatPhone, phoneDigits } from '@/utils/validation';

describe('phoneDigits', () => {
  it('deja solo dígitos', () => {
    expect(phoneDigits('(662) 123-4567')).toBe('6621234567');
  });

  it('quita la lada 52 si se pegó con ella', () => {
    expect(phoneDigits('+52 662 123 4567')).toBe('6621234567');
  });

  it('corta a 10 dígitos y tolera null/undefined', () => {
    expect(phoneDigits('66212345678999')).toBe('6621234567');
    expect(phoneDigits(null)).toBe('');
    expect(phoneDigits(undefined)).toBe('');
  });
});

describe('formatPhone', () => {
  it.each([
    ['662', '662'],
    ['662123', '662 123'],
    ['6621234567', '662 123 4567'],
  ])('formatea "%s" como "%s"', (input, expected) => {
    expect(formatPhone(input)).toBe(expected);
  });
});
