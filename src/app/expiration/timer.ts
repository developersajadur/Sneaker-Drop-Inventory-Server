export const reservationTimers = new Map<string, NodeJS.Timeout>();

export function scheduleExpiration(
  reservationId: string,
  delayMs: number,
  expireFn: (id: string) => Promise<void>,
): void {
  const timer = setTimeout(() => {
    expireFn(reservationId);
  }, delayMs);
  reservationTimers.set(reservationId, timer);
}

export function cancelExpiration(reservationId: string): void {
  const timer = reservationTimers.get(reservationId);
  if (timer) {
    clearTimeout(timer);
    reservationTimers.delete(reservationId);
  }
}
