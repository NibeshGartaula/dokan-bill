/**
 * Bikram Sambat (BS) <-> Gregorian (AD) date conversion for BS years 2070–2100.
 * Zero external dependencies so it works 100% offline with guaranteed small bundle size.
 *
 * Anchor: BS 2070-01-01 === AD 2013-04-14 (Baisakh 1, 2070).
 */

export interface BSDate {
  year: number;
  month: number; // 1..12 (1 = Baisakh, 12 = Chaitra)
  day: number;   // 1..32
}

// Number of days in each month (Baisakh..Chaitra) for BS 2070..2100
export const BS_MONTH_DAYS: Record<number, readonly number[]> = {
  2070: [31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30],
  2071: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2072: [31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30],
  2073: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31],
  2074: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2075: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2076: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2077: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2078: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2079: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2084: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2085: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2086: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2087: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2088: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2089: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2090: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2091: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2092: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2093: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2094: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2095: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2096: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2097: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2098: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2099: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2100: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30]
};

export const MIN_BS_YEAR = 2070;
export const MAX_BS_YEAR = 2100;

// Anchor in UTC milliseconds to avoid DST/timezone drift
const ANCHOR_AD_UTC = Date.UTC(2013, 3, 14); // 2013-04-14
const MS_PER_DAY = 86_400_000;

export const BS_MONTH_NAMES_EN = [
  'Baisakh',
  'Jestha',
  'Asar',
  'Shrawan',
  'Bhadra',
  'Ashoj',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra'
] as const;

export const BS_MONTH_NAMES_NE = [
  'वैशाख',
  'जेठ',
  'असार',
  'साउन',
  'भदौ',
  'असोज',
  'कात्तिक',
  'मंसिर',
  'पुस',
  'माघ',
  'फागुन',
  'चैत'
] as const;

export const BS_MONTH_NAMES_HI = [
  'वैशाख',
  'ज्येष्ठ',
  'आषाढ़',
  'श्रावण',
  'भाद्रपद',
  'आश्विन',
  'कार्तिक',
  'मार्गशीर्ष',
  'पौष',
  'माघ',
  'फाल्गुन',
  'चैत्र'
] as const;

/**
 * Convert an AD Date (or ISO string) to Bikram Sambat (BSDate).
 * Returns null if the date falls outside BS 2070–2100.
 */
export function adToBs(adInput: Date | string): BSDate | null {
  const d = typeof adInput === 'string' ? new Date(adInput) : adInput;
  if (Number.isNaN(d.getTime())) return null;

  const targetUtc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  let diffDays = Math.round((targetUtc - ANCHOR_AD_UTC) / MS_PER_DAY);
  if (diffDays < 0) return null;

  for (let year = MIN_BS_YEAR; year <= MAX_BS_YEAR; year++) {
    const months = BS_MONTH_DAYS[year];
    for (let m = 0; m < 12; m++) {
      const daysInMonth = months[m];
      if (diffDays < daysInMonth) {
        return { year, month: m + 1, day: diffDays + 1 };
      }
      diffDays -= daysInMonth;
    }
  }
  return null;
}

/**
 * Convert a Bikram Sambat date to an AD Date (local midnight).
 * Throws if out of supported range or invalid day.
 */
export function bsToAd(bs: BSDate): Date {
  const months = BS_MONTH_DAYS[bs.year];
  if (!months) {
    throw new RangeError(`BS year ${bs.year} out of supported range (${MIN_BS_YEAR}-${MAX_BS_YEAR})`);
  }
  if (bs.month < 1 || bs.month > 12) {
    throw new RangeError(`BS month ${bs.month} out of range (1-12)`);
  }
  const daysInMonth = months[bs.month - 1];
  if (bs.day < 1 || bs.day > daysInMonth) {
    throw new RangeError(`BS day ${bs.day} out of range (1-${daysInMonth}) for ${bs.year}-${bs.month}`);
  }

  let totalDays = 0;
  for (let y = MIN_BS_YEAR; y < bs.year; y++) {
    const yMonths = BS_MONTH_DAYS[y];
    for (let m = 0; m < 12; m++) totalDays += yMonths[m];
  }
  for (let m = 0; m < bs.month - 1; m++) {
    totalDays += months[m];
  }
  totalDays += bs.day - 1;

  const utcDate = new Date(ANCHOR_AD_UTC + totalDays * MS_PER_DAY);
  return new Date(utcDate.getUTCFullYear(), utcDate.getUTCMonth(), utcDate.getUTCDate());
}

export function formatBsDate(bs: BSDate, lang: 'ne' | 'en' | 'hi' = 'en'): string {
  const names =
    lang === 'ne' ? BS_MONTH_NAMES_NE : lang === 'hi' ? BS_MONTH_NAMES_HI : BS_MONTH_NAMES_EN;
  const monthName = names[bs.month - 1];
  return `${bs.day} ${monthName} ${bs.year}`;
}

export function formatBsNumeric(bs: BSDate): string {
  const mm = String(bs.month).padStart(2, '0');
  const dd = String(bs.day).padStart(2, '0');
  return `${bs.year}-${mm}-${dd}`;
}
