import { Router } from 'express';
import { dropRoute } from '../modules/drops/drop.route';
import { reservationRoute } from '../modules/reservations/reservation.route';
import { purchaseRoute } from '../modules/purchases/purchase.route';
import { userRoute } from '../modules/users/user.route';

const router: Router = Router();

const moduleRoutes = [
  {
    path: '/drops',
    route: dropRoute,
  },
  {
    path: '/drops',
    route: reservationRoute,
  },
  {
    path: '/purchases',
    route: purchaseRoute,
  },
  {
    path: '/users',
    route: userRoute,
  },
];

moduleRoutes.forEach(({ path, route }) => {
  router.use(path, route);
});

export default router;
