import httpStatus from 'http-status';
import catchAsync from '../../helpers/catchAsync';
import sendResponse from '../../helpers/sendResponse';
import { dropService } from './drop.service';

const createDrop = catchAsync(async (req, res) => {
  const result = await dropService.createDrop(req.body);
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Drop created successfully',
    data: result,
  });
});

const getActiveDrops = catchAsync(async (_req, res) => {
  const result = await dropService.getActiveDrops();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Active drops retrieved successfully',
    data: result,
  });
});

export const dropController = {
  createDrop,
  getActiveDrops,
};
