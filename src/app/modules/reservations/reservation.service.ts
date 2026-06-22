import prisma from '../../../shared/prisma';
import AppError from '../../errors/appError';
import { getIO } from '../../socket/io';
import { scheduleExpiration } from '../../expiration/timer';
import { expireReservation } from '../../expiration/expireReservation';

const reserveDrop = async (dropId: string, userId: string) => {
  // Check the drop exists
  const drop = await prisma.drop.findUnique({
    where: { id: dropId },
  });
  if (!drop) {
    throw new AppError(404, 'Drop not found');
  }

  // Ensure the user exists — create on the fly if this is a new client-side ID
  await prisma.user.upsert({
    where: { id: userId },
    update: {},
    create: { id: userId, username: `user_${userId.slice(0, 8)}` },
  });

  // Atomic stock decrement — a single SQL UPDATE with WHERE availableStock > 0.
  // This is atomic at the database level: concurrent UPDATEs are serialized by
  // row-level locks, and each sees the latest committed row before deciding
  // whether the WHERE clause matches. No interactive transaction needed.
  const updateResult = await prisma.drop.updateMany({
    where: {
      id: dropId,
      availableStock: { gt: 0 },
    },
    data: {
      availableStock: { decrement: 1 },
    },
  });

  if (updateResult.count === 0) {
    throw new AppError(409, 'Out of stock');
  }

  // Create the reservation with 60-second expiration
  // If this fails (rare), restore the stock as a safety net
  let reservation;
  try {
    reservation = await prisma.reservation.create({
      data: {
        userId,
        dropId,
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
  } catch (err) {
    // Restore the stock we just decremented
    await prisma.drop.update({
      where: { id: dropId },
      data: { availableStock: { increment: 1 } },
    });
    throw err;
  }

  const updatedDrop = await prisma.drop.findUnique({
    where: { id: dropId },
  });

  // Schedule expiration and notify connected clients
  scheduleExpiration(reservation.id, 60_000, expireReservation);
  getIO().to(`drop:${dropId}`).emit('stock-updated', {
    dropId,
    availableStock: updatedDrop!.availableStock,
  });

  return reservation;
};

const getMyActiveReservations = async (userId: string) => {
  return prisma.reservation.findMany({
    where: {
      userId,
      status: 'ACTIVE',
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  });
};

export const reservationService = {
  reserveDrop,
  getMyActiveReservations,
};
