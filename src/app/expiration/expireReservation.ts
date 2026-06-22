import prisma from '../../shared/prisma';
import { getIO } from '../socket/io';
import { cancelExpiration } from './timer';

export async function expireReservation(reservationId: string): Promise<void> {
  let dropId: string | undefined;
  let newAvailableStock: number | undefined;

  await prisma.$transaction(async (tx) => {
    const reservation = await tx.reservation.findUnique({
      where: { id: reservationId },
    });

    // Idempotency guard: skip if already gone or not ACTIVE
    if (!reservation || reservation.status !== 'ACTIVE') {
      return;
    }

    dropId = reservation.dropId;

    await tx.reservation.update({
      where: { id: reservationId },
      data: { status: 'EXPIRED' },
    });

    const updatedDrop = await tx.drop.update({
      where: { id: dropId },
      data: { availableStock: { increment: 1 } },
    });

    newAvailableStock = updatedDrop.availableStock;
  });

  // Emit socket event after the transaction commits
  if (dropId && newAvailableStock !== undefined) {
    getIO().to(`drop:${dropId}`).emit('stock-updated', {
      dropId,
      availableStock: newAvailableStock,
    });
  }

  // Clean up the timer entry regardless
  cancelExpiration(reservationId);
}
