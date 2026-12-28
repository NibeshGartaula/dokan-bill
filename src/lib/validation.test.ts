import { describe, expect, it } from 'vitest';
import { isDigitsOnly, isValidPan, isValidPhone, sanitizeDigits } from './validation';

describe('sanitizeDigits', () => {
  it('removes letters, spaces, and symbols', () => {
    expect(sanitizeDigits('98-123 45abc678')).toBe('9812345678');
  });

  it('respects maxLength cap', () => {
    expect(sanitizeDigits('12345678901234567890', 10)).toBe('1234567890');
  });

  it('handles empty strings', () => {
    expect(sanitizeDigits('')).toBe('');
  });
});

describe('isDigitsOnly', () => {
  it('accepts numeric strings and rejects non-numeric ones', () => {
    expect(isDigitsOnly('12345')).toBe(true);
    expect(isDigitsOnly('123a5')).toBe(false);
    expect(isDigitsOnly('')).toBe(false);
  });
});

describe('isValidPhone', () => {
  it('allows empty value since phone is optional', () => {
    expect(isValidPhone('')).toBe(true);
    expect(isValidPhone('   ')).toBe(true);
  });

  it('accepts valid 7 to 15 digit phone numbers', () => {
    expect(isValidPhone('0235801')).toBe(true);
    expect(isValidPhone('9812345678')).toBe(true);
    expect(isValidPhone('9779812345678')).toBe(true);
  });

  it('rejects too short, too long, or non-numeric phone numbers', () => {
    expect(isValidPhone('12345')).toBe(false);
    expect(isValidPhone('1234567890123456')).toBe(false);
    expect(isValidPhone('98-1234567')).toBe(false);
    expect(isValidPhone('98abc12345')).toBe(false);
  });
});

describe('isValidPan', () => {
  it('allows empty value since PAN is optional', () => {
    expect(isValidPan('')).toBe(true);
    expect(isValidPan('   ')).toBe(true);
  });

  it('accepts numeric PAN values between 6 and 15 digits', () => {
    expect(isValidPan('986786')).toBe(true);
    expect(isValidPan('123456789')).toBe(true);
  });

  it('rejects too short, too long, or non-numeric PAN values', () => {
    expect(isValidPan('12345')).toBe(false);
    expect(isValidPan('1234567890123456')).toBe(false);
    expect(isValidPan('PAN123456')).toBe(false);
    expect(isValidPan('123-456-789')).toBe(false);
  });
});
