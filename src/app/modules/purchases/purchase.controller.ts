import httpStatus from 'http-status';
import catchAsync from '../../helpers/catchAsync';
import sendResponse from '../../helpers/sendResponse';
import { purchaseService } from './purchase.service';

const purchaseDrop = catchAsync(async (req, res) => {
  const { userId, dropId } = req.body;
  const result = await purchaseService.purchaseDrop(userId, dropId);

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Purchase completed successfully',
    data: result,
  });
});

export const purchaseController = {
  purchaseDrop,
};
