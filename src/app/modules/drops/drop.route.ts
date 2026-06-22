import { Router } from 'express';
import { dropController } from './drop.controller';
import { DropValidationSchema } from './drop.dto';
import validateRequest from '../../middlewares/validateRequest';

const router: Router = Router();

router.post('/', validateRequest(DropValidationSchema.createDropValidation), dropController.createDrop);
router.get('/', dropController.getActiveDrops);

export const dropRoute = router;
