import { z } from 'zod';
import { emailField, interestsField } from '@/shared/lib';

export const editProfileSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(50),
  email: emailField,
  city: z.string().trim().min(2, 'Enter your city').max(50, 'City can have up to 50 characters'),
  interests: interestsField,
});

export type EditProfileValues = z.infer<typeof editProfileSchema>;
