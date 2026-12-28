/**
 * Numeric input sanitization and validation helpers for phone and PAN fields.
 * Keeps shopkeeper entry fast on mobile keyboards (digits only).
 */

export function sanitizeDigits(value: string, maxLength = 15): string {
  return value.replace(/\D/g, '').slice(0, maxLength);
}

export function isDigitsOnly(value: string): boolean {
  return /^\d+$/.test(value);
}

/**
 * Phone number is optional; when provided, it must contain 7 to 15 digits only.
 */
export function isValidPhone(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  return /^\d{7,15}$/.test(trimmed);
}

/**
 * PAN number is optional; when provided, it must contain digits only (6 to 15 digits).
 * Nepal IRD PAN numbers are normally 9 digits, while keeping 6–15 avoids blocking test IDs.
 */
export function isValidPan(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  return /^\d{6,15}$/.test(trimmed);
}
