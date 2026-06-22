import { Prisma } from '@prisma/client';
import { TGenericErrorResponse } from './types/error.type';

const handlePrismaError = (
  err: Prisma.PrismaClientKnownRequestError,
): TGenericErrorResponse => {
  let statusCode = 500;
  let message = 'Database error';

  if (err.code === 'P2002') {
    statusCode = 409;
    message = 'Duplicate entry';
  } else if (err.code === 'P2025') {
    statusCode = 404;
    message = 'Record not found';
  }

  return {
    statusCode,
    message,
    errorSources: [
      {
        path: (err.meta as { modelName?: string } | undefined)?.modelName ?? 'unknown',
        message: err.message,
      },
    ],
  };
};

export default handlePrismaError;
