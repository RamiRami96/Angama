import { z } from 'zod';

export const emailField = z.string().email('Enter a valid email, like you@example.com');
export const passwordField = z.string().min(8, 'Password needs at least 8 characters');
export const interestsField = z.array(z.string()).min(1, 'Pick at least one interest');
