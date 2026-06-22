import prisma from '../../../shared/prisma';
import { TCreateDrop, TDropResponse } from './drop.type';

const createDrop = async (payload: TCreateDrop) => {
  const drop = await prisma.drop.create({
    data: {
      title: payload.title,
      totalStock: payload.totalStock,
      availableStock: payload.totalStock,
      startsAt: new Date(payload.startsAt),
    },
  });
  return drop;
};

const getActiveDrops = async (): Promise<TDropResponse[]> => {
  const drops = await prisma.drop.findMany({
    where: { startsAt: { lte: new Date() } },
    orderBy: { startsAt: 'desc' },
    include: {
      purchases: {
        orderBy: { createdAt: 'desc' },
        take: 3,
        include: {
          user: { select: { username: true } },
        },
      },
    },
  });

  return drops.map((drop) => ({
    id: drop.id,
    title: drop.title,
    totalStock: drop.totalStock,
    availableStock: drop.availableStock,
    startsAt: drop.startsAt,
    latestPurchasers: drop.purchases.map((p) => ({ username: p.user.username })),
  }));
};

export const dropService = {
  createDrop,
  getActiveDrops,
};
