import { api } from './client';
import type { AuthResponse, LoginInput, RegisterInput } from './types';

export function login(input: LoginInput): Promise<AuthResponse> {
  return api.post('/auth/login', input);
}

export function register(input: RegisterInput): Promise<AuthResponse> {
  return api.post('/auth/register', input);
}
