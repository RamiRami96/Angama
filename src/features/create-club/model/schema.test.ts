import { toCreateClubInput, stepSeats } from '../lib/toCreateClubInput';
import { createClubDefaults, createClubSchema } from './schema';

const future = new Date();
future.setDate(future.getDate() + 10);
const iso = `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, '0')}-${String(future.getDate()).padStart(2, '0')}`;

const valid = {
  ...createClubDefaults,
  title: 'Thursday Talk',
  description: 'Practice everyday English.',
  date: iso,
  startTime: '19:00',
  place: 'Almaty',
  interests: ['English'],
};

describe('createClubSchema', () => {
  it('has the defaults from the spec', () => {
    expect(createClubDefaults).toMatchObject({ type: 'speaking', durationMin: 90, seats: 10, language: 'English' });
  });

  it('accepts a complete future club', () => {
    expect(createClubSchema.safeParse(valid).success).toBe(true);
  });

  it('rejects a short name and description', () => {
    const result = createClubSchema.safeParse({ ...valid, title: 'ab', description: 'short' });
    const messages = result.error?.issues.map((i) => i.message);
    expect(messages).toEqual(expect.arrayContaining(['Name is too short', 'Tell people what to expect']));
  });

  it('rejects a past date', () => {
    const result = createClubSchema.safeParse({ ...valid, date: '2020-01-01' });
    expect(result.error?.issues[0].message).toBe('Pick a date in the future');
  });

  it('rejects a bad time and seats outside 2 to 30', () => {
    expect(createClubSchema.safeParse({ ...valid, startTime: '7pm' }).success).toBe(false);
    expect(createClubSchema.safeParse({ ...valid, seats: 1 }).success).toBe(false);
    expect(createClubSchema.safeParse({ ...valid, seats: 31 }).success).toBe(false);
  });

  it('needs an interest and a place', () => {
    expect(createClubSchema.safeParse({ ...valid, interests: [] }).success).toBe(false);
    expect(createClubSchema.safeParse({ ...valid, place: '' }).error?.issues[0].message).toBe('Enter a place or Online');
  });
});

describe('toCreateClubInput', () => {
  it('maps the form to the request body', () => {
    const input = toCreateClubInput(valid);
    expect(input).toMatchObject({ title: 'Thursday Talk', seatsTotal: 10, durationMin: 90, place: 'Almaty' });
    expect(new Date(input.startsAt).getHours()).toBe(19);
  });
});

describe('stepSeats', () => {
  it('moves by one and stays between 2 and 30', () => {
    expect(stepSeats(10, 1, 2, 30)).toBe(11);
    expect(stepSeats(2, -1, 2, 30)).toBe(2);
    expect(stepSeats(30, 1, 2, 30)).toBe(30);
  });
});
