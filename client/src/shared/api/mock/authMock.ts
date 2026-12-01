import type { AuthResponse, LoginInput, RegisterInput, User } from '../types';
import { db, makeToken, newId } from './db';
import { fail, reply } from './delay';

export function login(input: LoginInput): Promise<AuthResponse> {
  const account = db.accounts[input.email.toLowerCase()];
  if (!account || account.password !== input.password) return fail(401, 'Wrong email or password');
  return reply({ token: makeToken(account.user), user: account.user });
}

export function register(input: RegisterInput): Promise<AuthResponse> {
  const email = input.email.toLowerCase();
  if (db.accounts[email]) return fail(409, 'This email is already registered');
  const user: User = {
    id: newId('u'),
    name: input.name,
    email,
    city: '',
    avatarUrl: null,
    interests: input.interests,
    role: 'user',
    hostedClubId: null,
  };
  db.accounts[email] = { user, password: input.password };
  db.relations[user.id] = {};
  return reply({ token: makeToken(user), user });
}
