import { editProfileSchema } from './schema';

const valid = { name: 'Aidar Nurlan', email: 'aidar@example.com', city: 'Almaty', interests: ['English'] };

describe('editProfileSchema', () => {
  it('accepts valid values', () => {
    expect(editProfileSchema.safeParse(valid).success).toBe(true);
  });

  it('asks for a city', () => {
    const result = editProfileSchema.safeParse({ ...valid, city: ' ' });
    expect(result.error?.issues[0].message).toBe('Enter your city');
  });

  it('rejects a bad email', () => {
    expect(editProfileSchema.safeParse({ ...valid, email: 'nope' }).success).toBe(false);
  });

  it('needs at least one interest', () => {
    expect(editProfileSchema.safeParse({ ...valid, interests: [] }).success).toBe(false);
  });
});
