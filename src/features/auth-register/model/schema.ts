import { z } from 'zod';
import { emailField, interestsField, passwordField } from '@/shared/lib';

export const registerSchema = z.object({
  email: emailField,
  password: passwordField,
  name: z.string().trim().min(2, 'Enter your name').max(50),
  interests: interestsField,
});

export type RegisterValues = z.infer<typeof registerSchema>;
