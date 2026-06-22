import { Router } from 'express';
import { userController } from './user.controller';
import { reservationController } from '../reservations/reservation.controller';
import { UserValidationSchema } from './user.dto';
import validateRequest from '../../middlewares/validateRequest';

const router: Router = Router();

router.post(
  '/',
  validateRequest(UserValidationSchema.createUserValidation),
  userController.createUser,
);
router.get('/', userController.getUsers);

// User-scoped reservation lookup
router.get('/:userId/reservations', reservationController.getMyActiveReservations);

export const userRoute = router;
