import { formatClubDate, formatClubDayTime, formatClubDateLong, formatClubTime, formatClubTimeRange, formatClubWhen, getDateTile } from './formatClubDate';

const thursday = new Date(2026, 10, 26, 19, 5).toISOString();

describe('club date formatting', () => {
  it('formats the date', () => {
    expect(formatClubDate(thursday)).toBe('Thu 26 Nov');
  });

  it('formats the time with a leading zero', () => {
    expect(formatClubTime(thursday)).toBe('19:05');
    expect(formatClubTime(new Date(2026, 10, 26, 9, 0).toISOString())).toBe('09:00');
  });

  it('joins date and time', () => {
    expect(formatClubWhen(thursday)).toBe('Thu 26 Nov · 19:05');
  });

  it('gives day and month for the date tile', () => {
    expect(getDateTile(thursday)).toEqual({ day: '26', month: 'Nov' });
  });

  it('formats the long date', () => {
    expect(formatClubDateLong(thursday)).toBe('Thursday, 26 November');
  });

  it('formats the time range from the duration', () => {
    expect(formatClubTimeRange(new Date(2026, 10, 26, 19, 0).toISOString(), 90)).toBe('19:00 to 20:30');
  });

  it('formats the short day with time', () => {
    expect(formatClubDayTime(thursday)).toBe('Thu 19:05');
  });
});
