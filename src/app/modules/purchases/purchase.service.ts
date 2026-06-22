import prisma from '../../../shared/prisma';
import AppError from '../../errors/appError';
import { cancelExpiration } from '../../expiration/timer';
import { getIO } from '../../socket/io';

const purchaseDrop = async (userId: string, dropId: string) => {
  const { reservationId, purchase } = await prisma.$transaction(async (tx) => {
    const reservation = await tx.reservation.findFirst({
      where: {
        userId,
        dropId,
        status: 'ACTIVE',
        expiresAt: { gt: new Date() },
      },
    });

    if (!reservation) {
      throw new AppError(
        409,
        'No active reservation found for this user and drop, or it has expired',
      );
    }

    await tx.reservation.update({
      where: { id: reservation.id },
      data: { status: 'COMPLETED' },
    });

    const purchase = await tx.purchase.create({
      data: {
        userId,
        dropId,
        reservationId: reservation.id,
      },
    });

    return { reservationId: reservation.id, purchase };
  });

  // After transaction: cancel the pending expiration timer
  cancelExpiration(reservationId);

  // Notify connected clients
  getIO().to(`drop:${dropId}`).emit('purchase-completed', { dropId });

  const latestPurchases = await prisma.purchase.findMany({
    where: { dropId },
    orderBy: { createdAt: 'desc' },
    take: 3,
    include: {
      user: { select: { username: true } },
    },
  });

  const latestPurchasers = latestPurchases.map((p) => ({
    username: p.user.username,
  }));

  getIO()
    .to(`drop:${dropId}`)
    .emit('activity-feed-updated', { dropId, latestPurchasers });

  return purchase;
};

export const purchaseService = {
  purchaseDrop,
};
