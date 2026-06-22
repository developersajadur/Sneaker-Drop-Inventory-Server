import { z } from 'zod';

const createDropValidation = z.object({
  body: z.object({
    title: z.string().min(1, 'Title is required'),
    totalStock: z
      .number({
        required_error: 'totalStock is required',
        invalid_type_error: 'totalStock must be a number',
      })
      .int()
      .positive('totalStock must be positive'),
    startsAt: z.string().datetime('startsAt must be a valid ISO datetime string'),
  }),
});

export const DropValidationSchema = {
  createDropValidation,
};
