import { hostButtons } from './host-buttons.js';

const NOW = new Date('2030-01-15T14:30:00.000Z'); // 19:30 in Almaty
const labels = (...args: Parameters<typeof hostButtons>) => hostButtons(...args)?.inline_keyboard.flat().map(({ text }) => text);

describe('hostButtons', () => {
  it('offers the next seven days of the zone', () => {
    expect(labels('day', {}, NOW)).toEqual(['Tue 15 Jan', 'Wed 16 Jan', 'Thu 17 Jan', 'Fri 18 Jan', 'Sat 19 Jan', 'Sun 20 Jan', 'Mon 21 Jan']);
  });

  it('offers only times that are still ahead', () => {
    expect(labels('startsAt', { day: '2030-01-15' }, NOW)).toEqual(['20:00']);
    expect(labels('startsAt', { day: '2030-01-16' }, NOW)).toEqual(['10:00', '12:00', '15:00', '18:00', '19:00', '20:00']);
  });

  it('has none for a question that is answered in words', () => {
    expect(hostButtons('title', {}, NOW)).toBeUndefined();
  });

  it('keeps the data within the 64 bytes of Telegram', () => {
    for (const question of ['type', 'day', 'durationMin', 'language', 'place', 'seatsTotal'] as const) {
      for (const button of hostButtons(question, {}, NOW)!.inline_keyboard.flat()) {
        expect(Buffer.byteLength((button as { callback_data: string }).callback_data)).toBeLessThanOrEqual(64);
      }
    }
  });
});
