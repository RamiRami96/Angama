import { BadRequestException } from '@nestjs/common';
import { cutPage, decodeCursor, encodeCursor } from './cursor.js';

describe('cursor', () => {
  const at = new Date('2030-01-15T18:00:00.123Z');
  const raw = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

  it('comes back with the same time, to the millisecond, and the same id', () => {
    expect(decodeCursor(encodeCursor(at, 'a-1'))).toEqual({ at: '2030-01-15T18:00:00.123Z', id: 'a-1' });
  });

  it.each([undefined, ''])('means the first page for %j', (cursor) => {
    expect(decodeCursor(cursor)).toEqual({ at: null, id: null });
  });

  it.each(['abc', '2', raw(null), raw({}), raw(['soon', 'a1']), raw(['2030-01-15', 'a1']), raw([at.toISOString()]), raw([at.toISOString(), 'a\u0000'])])(
    'refuses %s',
    (cursor) => {
      expect(() => decodeCursor(cursor)).toThrow(BadRequestException);
    },
  );

  it('refuses a cursor that was sent twice', () => {
    expect(() => decodeCursor(['a', 'b'] as unknown as string)).toThrow(BadRequestException);
  });
});

describe('cutPage', () => {
  const rows = ['a', 'b', 'c'].map((id, day) => ({ id, at: new Date(Date.UTC(2030, 0, day + 1)) }));

  it('drops the extra row and points at the last row that is shown', () => {
    expect(cutPage(rows, 2, (row) => row.at)).toEqual({ page: rows.slice(0, 2), nextCursor: encodeCursor(rows[1].at, 'b') });
  });

  it('has no next cursor when the rows fit exactly, or when there are none', () => {
    expect(cutPage(rows, 3, (row) => row.at)).toEqual({ page: rows, nextCursor: null });
    expect(cutPage([] as typeof rows, 3, (row) => row.at)).toEqual({ page: [], nextCursor: null });
  });
});
