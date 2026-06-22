import { Router } from 'express';
import { purchaseController } from './purchase.controller';
import { PurchaseValidationSchema } from './purchase.dto';
import validateRequest from '../../middlewares/validateRequest';

const router: Router = Router();

router.post(
  '/',
  validateRequest(PurchaseValidationSchema.purchaseValidation),
  purchaseController.purchaseDrop,
);

export const purchaseRoute = router;
