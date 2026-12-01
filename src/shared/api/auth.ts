import { USE_MOCKS } from '@/shared/config';
import { api } from './client';
import * as mock from './mock/authMock';
import type { AuthResponse, LoginInput, RegisterInput } from './types';

export function login(input: LoginInput): Promise<AuthResponse> {
  return USE_MOCKS ? mock.login(input) : api.post('/auth/login', input);
}

export function register(input: RegisterInput): Promise<AuthResponse> {
  return USE_MOCKS ? mock.register(input) : api.post('/auth/register', input);
}
