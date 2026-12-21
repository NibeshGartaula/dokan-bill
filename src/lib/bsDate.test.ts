import { describe, expect, it } from 'vitest';
import { adToBs, bsToAd, formatBsDate, formatBsNumeric } from './bsDate';

describe('Bikram Sambat (BS) date conversion', () => {
  it('matches anchor date BS 2070-01-01 === AD 2013-04-14', () => {
    const bs = adToBs(new Date(2013, 3, 14));
    expect(bs).toEqual({ year: 2070, month: 1, day: 1 });

    const ad = bsToAd({ year: 2070, month: 1, day: 1 });
    expect(ad.getFullYear()).toBe(2013);
    expect(ad.getMonth()).toBe(3);
    expect(ad.getDate()).toBe(14);
  });

  it('converts known Nepali New Year 2081-01-01 (2024-04-13)', () => {
    const ad = bsToAd({ year: 2081, month: 1, day: 1 });
    expect(ad.getFullYear()).toBe(2024);
    expect(ad.getMonth()).toBe(3);
    expect(ad.getDate()).toBe(13);

    expect(adToBs(ad)).toEqual({ year: 2081, month: 1, day: 1 });
  });

  it('round-trips every year boundary from BS 2070 to 2100', () => {
    for (let year = 2070; year <= 2100; year++) {
      const bs = { year, month: 1, day: 1 };
      const ad = bsToAd(bs);
      expect(adToBs(ad)).toEqual(bs);
    }
  });

  it('formats BS dates in Nepali and English', () => {
    expect(formatBsDate({ year: 2083, month: 1, day: 1 }, 'en')).toBe('1 Baisakh 2083');
    expect(formatBsDate({ year: 2083, month: 1, day: 1 }, 'ne')).toBe('1 वैशाख 2083');
    expect(formatBsNumeric({ year: 2083, month: 1, day: 5 })).toBe('2083-01-05');
  });

  it('rejects out-of-range dates cleanly', () => {
    expect(adToBs(new Date(2010, 0, 1))).toBeNull();
    expect(() => bsToAd({ year: 2069, month: 1, day: 1 })).toThrow(RangeError);
    expect(() => bsToAd({ year: 2081, month: 13, day: 1 })).toThrow(RangeError);
  });
});
