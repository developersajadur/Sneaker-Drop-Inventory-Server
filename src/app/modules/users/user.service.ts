import prisma from '../../../shared/prisma';
import AppError from '../../errors/appError';
import { TCreateUser } from './user.type';

const createUser = async (payload: TCreateUser) => {
  const existing = await prisma.user.findUnique({
    where: { username: payload.username },
  });

  if (existing) {
    throw new AppError(409, 'Username already taken');
  }

  const user = await prisma.user.create({
    data: { username: payload.username },
  });

  return user;
};

const getUsers = async () => {
  return prisma.user.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      username: true,
      createdAt: true,
      _count: { select: { purchases: true, reservations: true } },
    },
  });
};

export const userService = {
  createUser,
  getUsers,
};
