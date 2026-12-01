import { z } from 'zod';
import { emailField, interestsField } from '@/shared/lib';

export const editProfileSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(50),
  email: emailField,
  city: z.string().trim().min(2, 'Enter your city'),
  interests: interestsField,
});

export type EditProfileValues = z.infer<typeof editProfileSchema>;
