import { z } from 'zod';

const purchaseValidation = z.object({
  body: z.object({
    userId: z.string().min(1, 'userId is required'),
    dropId: z.string().min(1, 'dropId is required'),
  }),
});

export const PurchaseValidationSchema = {
  purchaseValidation,
};
