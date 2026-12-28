import { adToBs, formatBsDate } from './bsDate';
import type { DateSystem, Language } from '../types';

const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

export function toDevanagariDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => DEVANAGARI_DIGITS[Number(d)]);
}

export function formatNumber(
  value: number,
  options?: { devanagari?: boolean; decimals?: number }
): string {
  const decimals = options?.decimals ?? (Number.isInteger(value) ? 0 : 2);
  const formatted = value.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
  return options?.devanagari ? toDevanagariDigits(formatted) : formatted;
}

export function formatCurrency(
  amount: number,
  lang: Language,
  devanagari: boolean
): string {
  const prefix = lang === 'ne' || lang === 'hi' ? 'रु' : 'Rs';
  const rounded = Math.round((amount + Number.EPSILON) * 100) / 100;
  const num = formatNumber(rounded, {
    devanagari: (lang === 'ne' || lang === 'hi') && devanagari,
    decimals: Number.isInteger(rounded) ? 0 : 2
  });
  return `${prefix} ${num}`;
}

export function formatDisplayDate(
  isoDate: string,
  dateSystem: DateSystem,
  lang: Language,
  devanagari: boolean
): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;

  let text: string;
  if (dateSystem === 'bs') {
    const bs = adToBs(d);
    text = bs ? formatBsDate(bs, lang) : d.toISOString().slice(0, 10);
  } else {
    text = d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  return (lang === 'ne' || lang === 'hi') && devanagari ? toDevanagariDigits(text) : text;
}

export function formatDisplayDateTime(
  isoDate: string,
  dateSystem: DateSystem,
  lang: Language,
  devanagari: boolean
): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  const datePart = formatDisplayDate(isoDate, dateSystem, lang, false);
  const timePart = d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });
  const combined = `${datePart}, ${timePart}`;
  return (lang === 'ne' || lang === 'hi') && devanagari ? toDevanagariDigits(combined) : combined;
}

export function toLocalDateInputValue(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayIsoStart(): string {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
