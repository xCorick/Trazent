import { describe, expect, it } from 'vitest';
import { isValidCompanyCode, normalizeCompanyCode } from '@/utils/companyCode';

describe('isValidCompanyCode (S-02)', () => {
  it.each(['demo', 'acme-2026', 'abc'])('acepta "%s"', (code) => {
    expect(isValidCompanyCode(code)).toBe(true);
  });

  it.each(['', 'ab', 'Demo', 'demo empresa', 'demo_1', 'a'.repeat(41)])('rechaza "%s"', (code) => {
    expect(isValidCompanyCode(code)).toBe(false);
  });

  it('rechaza undefined', () => {
    expect(isValidCompanyCode(undefined)).toBe(false);
  });
});

describe('normalizeCompanyCode', () => {
  it('quita espacios y pasa a minúsculas', () => {
    expect(normalizeCompanyCode('  DeMo  ')).toBe('demo');
  });
});
