import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateClubDto } from './create-club.dto.js';

describe('CreateClubDto', () => {
  const valid = {
    title: 'Zebra',
    description: 'A description here',
    type: 'speaking',
    startsAt: '2099-12-20T12:00:00.000Z',
    durationMin: 60,
    seatsTotal: 6,
    language: 'English',
    place: 'Online',
    interests: ['English'],
  };

  // names of the fields that failed validation
  const invalidFields = async (changes: object) => {
    const errors = await validate(plainToInstance(CreateClubDto, { ...valid, ...changes }));
    return errors.map((error) => error.property);
  };

  it('accepts a title of 60 and a description of 500 characters', async () => {
    await expect(invalidFields({ title: 'a'.repeat(60), description: 'a'.repeat(500) })).resolves.toEqual([]);
  });

  it('rejects a title longer than 60 characters', async () => {
    await expect(invalidFields({ title: 'a'.repeat(61) })).resolves.toEqual(['title']);
  });

  it('rejects a description longer than 500 characters', async () => {
    await expect(invalidFields({ description: 'a'.repeat(501) })).resolves.toEqual(['description']);
  });
});
