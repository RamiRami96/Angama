import { parseWhen, toDate, today } from './parse-date.js';

describe('parseWhen', () => {
  it.each([
    ['26 Nov 2030 19:00', { day: '2030-11-26', time: '19:00' }],
    ['26 november 2030, 9:05', { day: '2030-11-26', time: '09:05' }],
    ['2030-11-26 19:00', { day: '2030-11-26', time: '19:00' }],
    ['2030-11-26', { day: '2030-11-26' }],
    ['1 Sept 2030', { day: '2030-09-01' }],
    ['29 Feb 2028', { day: '2028-02-29' }],
    ['19:00', { time: '19:00' }],
  ])('reads %s', (text, expected) => {
    expect(parseWhen(text)).toEqual(expected);
  });

  it.each([
    '', 'tomorrow', '26 Nov', '26 Nov 19:00', '05/06/2030', '5.6.2030', '31 Feb 2030', '29 Feb 2030', '2030-13-01', '0 Nov 2030',
    '26 Foo 2030', '26 Novel 2030', '26 No 2030', '26 Nov 2030 24:00', '26 Nov 2030 19:60', '26 Nov 2030 7pm', '19', '26 Nov 203019:00',
  ])('does not guess what "%s" means', (text) => {
    expect(parseWhen(text)).toBeUndefined();
  });
});

describe('toDate', () => {
  it('reads the time in the zone of the bot', () => {
    expect(toDate('2030-01-15', '03:00', 'Asia/Almaty')).toEqual(new Date('2030-01-14T22:00:00.000Z'));
    expect(toDate('2030-01-15', '19:00', 'America/New_York')).toEqual(new Date('2030-01-16T00:00:00.000Z'));
  });

  it('follows summer time, and refuses an hour that the clocks skip', () => {
    expect(toDate('2030-03-30', '12:00', 'Europe/Berlin')).toEqual(new Date('2030-03-30T11:00:00.000Z'));
    expect(toDate('2030-03-31', '12:00', 'Europe/Berlin')).toEqual(new Date('2030-03-31T10:00:00.000Z'));
    expect(toDate('2030-03-31', '02:30', 'Europe/Berlin')).toBeUndefined();
  });
});

describe('today', () => {
  it('is the day in the zone, not in UTC', () => {
    expect(today('Asia/Almaty', new Date('2030-01-15T20:00:00.000Z'))).toBe('2030-01-16');
    expect(today('America/New_York', new Date('2030-01-15T02:00:00.000Z'))).toBe('2030-01-14');
  });
});
