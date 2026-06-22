import prisma from '../../shared/prisma';
import { expireReservation } from './expireReservation';

export function startExpirationSweep(intervalMs = 15_000): void {
  setInterval(async () => {
    try {
      const expired = await prisma.reservation.findMany({
        where: {
          status: 'ACTIVE',
          expiresAt: { lt: new Date() },
        },
        select: { id: true },
      });

      if (expired.length > 0) {
        console.log(`🧹 Sweep: found ${expired.length} expired reservation(s)`);
        await Promise.all(expired.map((r) => expireReservation(r.id)));
      }
    } catch (err) {
      console.error('❌ Sweep error:', err);
    }
  }, intervalMs);
}
