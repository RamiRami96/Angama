import { ApiError } from '../client';

const MOCK_DELAY_MS = 450;

export function reply<T>(value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), MOCK_DELAY_MS));
}

export function fail(status: number, message: string): Promise<never> {
  return new Promise((_, reject) => setTimeout(() => reject(new ApiError(status, message)), MOCK_DELAY_MS));
}
