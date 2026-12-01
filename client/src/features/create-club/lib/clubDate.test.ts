import { buildStartsAt, isTodayOrLater, isValidTime, parseClubDate } from './clubDate';

describe('parseClubDate', () => {
  it('reads "26 Nov 2026"', () => {
    const date = parseClubDate('26 Nov 2026');
    expect([date?.getFullYear(), date?.getMonth(), date?.getDate()]).toEqual([2026, 10, 26]);
  });

  it('reads an ISO date and ignores case and spaces', () => {
    expect(parseClubDate(' 2026-11-26 ')?.getDate()).toBe(26);
    expect(parseClubDate('5 DEC 2026')?.getMonth()).toBe(11);
  });

  it('rejects nonsense and impossible dates', () => {
    expect(parseClubDate('tomorrow')).toBeNull();
    expect(parseClubDate('31 Feb 2026')).toBeNull();
    expect(parseClubDate('12 Foo 2026')).toBeNull();
  });
});

describe('isValidTime', () => {
  it('accepts HH:MM within a day', () => {
    expect(isValidTime('19:00')).toBe(true);
    expect(isValidTime('24:00')).toBe(false);
    expect(isValidTime('9:00')).toBe(false);
    expect(isValidTime('19:60')).toBe(false);
  });
});

describe('buildStartsAt', () => {
  it('combines date and time in local time', () => {
    const iso = buildStartsAt('26 Nov 2026', '19:30');
    const d = new Date(iso as string);
    expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([26, 19, 30]);
  });

  it('returns null when a part is invalid', () => {
    expect(buildStartsAt('nope', '19:00')).toBeNull();
    expect(buildStartsAt('26 Nov 2026', '7pm')).toBeNull();
  });
});

describe('isTodayOrLater', () => {
  const now = new Date(2026, 10, 25, 15, 0);
  it('allows today and later', () => {
    expect(isTodayOrLater('25 Nov 2026', now)).toBe(true);
    expect(isTodayOrLater('26 Nov 2026', now)).toBe(true);
  });

  it('rejects yesterday', () => {
    expect(isTodayOrLater('24 Nov 2026', now)).toBe(false);
  });
});
