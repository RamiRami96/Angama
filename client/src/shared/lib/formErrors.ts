import type { FieldErrors, FieldValues } from 'react-hook-form';
import { ApiError } from '@/shared/api';

export function collectErrorMessages<T extends FieldValues>(errors: FieldErrors<T>): string[] {
  return Object.values(errors)
    .map((e) => (e as { message?: unknown } | undefined)?.message)
    .filter((m): m is string => typeof m === 'string' && m.length > 0);
}

export type FormBanner = { title: string; messages: string[] };

export function getFormBanner(fieldMessages: string[], serverError: string | null): FormBanner | null {
  if (fieldMessages.length > 0) {
    const n = fieldMessages.length;
    return { title: `Fix ${n} ${n === 1 ? 'thing' : 'things'} to continue`, messages: fieldMessages };
  }
  return serverError ? { title: serverError, messages: [] } : null;
}

export function getErrorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Try again.';
}
