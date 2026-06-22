import { z } from 'zod';

const createUserValidation = z.object({
  body: z.object({
    username: z
      .string()
      .min(2, 'Username must be at least 2 characters')
      .max(30, 'Username must be at most 30 characters'),
  }),
});

export const UserValidationSchema = {
  createUserValidation,
};
