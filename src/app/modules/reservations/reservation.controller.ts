import httpStatus from 'http-status';
import catchAsync from '../../helpers/catchAsync';
import sendResponse from '../../helpers/sendResponse';
import { reservationService } from './reservation.service';

const reserveDrop = catchAsync(async (req, res) => {
  const dropId = req.params.dropId as string;
  const { userId } = req.body;

  const result = await reservationService.reserveDrop(dropId, userId);

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Reservation created successfully',
    data: result,
  });
});

const getMyActiveReservations = catchAsync(async (req, res) => {
  const userId = req.params.userId as string;
  const result = await reservationService.getMyActiveReservations(userId);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Active reservations retrieved',
    data: result,
  });
});

export const reservationController = {
  reserveDrop,
  getMyActiveReservations,
};
