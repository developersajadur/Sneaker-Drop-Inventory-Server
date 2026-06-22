import { Router } from 'express';
import { reservationController } from './reservation.controller';
import { ReservationValidationSchema } from './reservation.dto';
import validateRequest from '../../middlewares/validateRequest';

const router: Router = Router();

router.post(
  '/:dropId/reserve',
  validateRequest(ReservationValidationSchema.reserveValidation),
  reservationController.reserveDrop,
);

export const reservationRoute = router;
