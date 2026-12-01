import { applySchema, MESSAGE_MAX } from './schema';

describe('applySchema', () => {
  it('accepts an empty message', () => {
    expect(applySchema.safeParse({}).success).toBe(true);
    expect(applySchema.safeParse({ message: '' }).success).toBe(true);
  });

  it('accepts exactly 300 characters', () => {
    expect(applySchema.safeParse({ message: 'a'.repeat(MESSAGE_MAX) }).success).toBe(true);
  });

  it('rejects 301 characters', () => {
    const result = applySchema.safeParse({ message: 'a'.repeat(MESSAGE_MAX + 1) });
    expect(result.error?.issues[0].message).toBe('Up to 300 characters');
  });
});
