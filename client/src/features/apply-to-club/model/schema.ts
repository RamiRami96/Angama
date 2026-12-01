import { z } from 'zod';

export const MESSAGE_MAX = 300;

export const applySchema = z.object({
  message: z.string().max(MESSAGE_MAX, `Up to ${MESSAGE_MAX} characters`).optional(),
});

export type ApplyValues = z.infer<typeof applySchema>;
