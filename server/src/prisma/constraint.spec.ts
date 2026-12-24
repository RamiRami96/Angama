import { constraintError } from './constraint.js';

const violation = (index: string) => Object.assign(new Error('violates constraint'), {
  code: 'P2010',
  meta: { driverAdapterError: { cause: { constraint: { index } } } },
});

describe('constraintError', () => {
  it.each(['User_email_key', 'User_email_lower_key'])('answers 409 for a taken email (%s)', (index) => {
    expect(constraintError(violation(index))?.getStatus()).toBe(409);
  });

  it.each(['Club_hostId_fkey', 'Application_userId_fkey', 'PushToken_userId_fkey', 'RefreshToken_userId_fkey'])('answers 401 when the user is gone (%s)', (index) => {
    expect(constraintError(violation(index))?.getStatus()).toBe(401);
  });

  it.each([violation('Club_seatsTotal_check'), new Error('boom'), 'text', null, undefined])('leaves any other error alone: %s', (error) => {
    expect(constraintError(error)).toBeUndefined();
  });
});
