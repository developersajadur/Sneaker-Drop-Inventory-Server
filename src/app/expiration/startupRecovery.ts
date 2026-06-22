import prisma from '../../shared/prisma';
import { expireReservation } from './expireReservation';

export async function runStartupRecovery(): Promise<void> {
  try {
    const expired = await prisma.reservation.findMany({
      where: {
        status: 'ACTIVE',
        expiresAt: { lt: new Date() },
      },
      select: { id: true },
    });

    if (expired.length > 0) {
      console.log(`🔄 Startup recovery: restoring ${expired.length} expired reservation(s)`);
      await Promise.all(expired.map((r) => expireReservation(r.id)));
    } else {
      console.log('🔄 Startup recovery: no expired reservations to restore');
    }
  } catch (err) {
    console.error('❌ Startup recovery error:', err);
  }
}
