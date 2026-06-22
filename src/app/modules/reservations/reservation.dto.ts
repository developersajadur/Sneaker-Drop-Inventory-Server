import { z } from 'zod';

const reserveValidation = z.object({
  body: z.object({
    userId: z.string().min(1, 'userId is required'),
  }),
});

export const ReservationValidationSchema = {
  reserveValidation,
};
