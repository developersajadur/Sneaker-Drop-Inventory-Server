# Sneaker Drop Inventory — Server

Real-time sneaker drop inventory API with atomic reservations, 60-second expiration, WebSocket sync, and concurrency-safe stock depletion.

---

## Quick Start

### Prerequisites
- Node.js >= 18
- PostgreSQL >= 14 (local or remote — Neon, Railway, Supabase all work)
- pnpm or npm

### 1. Install

```bash
cd Sneaker-Drop-Inventory-Server
pnpm install
```

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env`:

```env
DATABASE_URL=postgresql://user:password@host:5432/dbname
PORT=5000
CORS_ORIGIN=http://localhost:5173
```

### 3. Set Up Database

```bash
npx prisma migrate dev --name init   # create tables
npx prisma db seed                    # seed sample drops + users
```

The migration creates these tables:

| Table | Purpose |
|-------|---------|
| `User` | id (UUID), username (unique), createdAt |
| `Drop` | id, title, totalStock, availableStock, startsAt, createdAt |
| `Reservation` | id, userId→User, dropId→Drop, status (ACTIVE/EXPIRED/COMPLETED), expiresAt |
| `Purchase` | id, userId→User, dropId→Drop, reservationId→Reservation (unique) |

Key indexes: `@@index([startsAt])` on Drop, `@@index([status, expiresAt])` on Reservation, `@@index([dropId, createdAt])` on Purchase.

### 4. Run

```bash
npm run dev      # hot-reload on port 5000
npm run build    # compile TypeScript
npm run start    # run compiled JS
```

Health check: `curl http://localhost:5000/` → `{"success":true,"message":"Sneaker Drop API is running"}`

---

## API Reference

| Method | Path | Body | Response |
|--------|------|------|----------|
| `GET` | `/api/v1/drops` | — | Active drops with `latestPurchasers` (top 3) |
| `POST` | `/api/v1/drops` | `{title, totalStock, startsAt}` | Created drop (availableStock = totalStock) |
| `POST` | `/api/v1/drops/:id/reserve` | `{userId}` | Reservation with 60s expiresAt, or 409 Out of stock |
| `POST` | `/api/v1/purchases` | `{userId, dropId}` | Purchase record, or 409 No active reservation |
| `POST` | `/api/v1/users` | `{username}` | Created user, or 409 Username taken |
| `GET` | `/api/v1/users` | — | All users with purchase/reservation counts |
| `GET` | `/api/v1/users/:id/reservations` | — | Active (non-expired) reservations for user |

### Example: Full Purchase Flow

```bash
# 1. Create user
curl -X POST http://localhost:5000/api/v1/users \
  -H "Content-Type: application/json" \
  -d '{"username": "alex"}'

# 2. Create drop
curl -X POST http://localhost:5000/api/v1/drops \
  -H "Content-Type: application/json" \
  -d '{"title":"Air Jordan 1","totalStock":10,"startsAt":"2026-06-23T00:00:00.000Z"}'

# 3. Reserve (use the returned user ID and drop ID)
curl -X POST http://localhost:5000/api/v1/drops/<drop-id>/reserve \
  -H "Content-Type: application/json" \
  -d '{"userId":"<user-id>"}'
# → 201: reservation with expiresAt = now + 60s

# 4. Purchase within 60 seconds
curl -X POST http://localhost:5000/api/v1/purchases \
  -H "Content-Type: application/json" \
  -d '{"userId":"<user-id>","dropId":"<drop-id>"}'
# → 201: purchase created, stock permanently deducted
```

---

## Architecture: Concurrency — Preventing Overselling

### Problem

100 users click "Reserve" simultaneously for the last 1 item. Only 1 must succeed.

### Solution: Atomic Conditional UPDATE

No explicit transactions. No row-level lock management. A single SQL statement:

```ts
// reservation.service.ts:27-35
const updateResult = await prisma.drop.updateMany({
  where: {
    id: dropId,
    availableStock: { gt: 0 },   // ← the guard clause
  },
  data: {
    availableStock: { decrement: 1 },
  },
});

if (updateResult.count === 0) {
  throw new AppError(409, 'Out of stock');
}
```

**How it works:**

1. `updateMany` compiles to `UPDATE "Drop" SET "availableStock" = "availableStock" - 1 WHERE id = $1 AND "availableStock" > 0`
2. PostgreSQL acquires a row-level lock on the `Drop` row before executing
3. Each concurrent UPDATE waits for the previous one to commit
4. After each commit, the next UPDATE re-evaluates `WHERE availableStock > 0` against the latest committed value
5. When stock hits 0, all remaining UPDATEs match zero rows → `count = 0` → 409

**Why no `SELECT ... FOR UPDATE` + `UPDATE` in a transaction:**
- Two round trips, longer lock duration
- Higher deadlock risk under contention
- More boilerplate, more error paths

**Why no Redis/etcd/consensus:**
- PostgreSQL row-level locking already provides serializability for this operation
- Single source of truth (no cache invalidation)
- Zero additional infrastructure

### Safety Net: Stock Restoration on Reservation Failure

```ts
// reservation.service.ts:44-59
try {
  reservation = await prisma.reservation.create({ ... });
} catch (err) {
  // If reservation row creation fails (constraint violation, etc.),
  // restore the stock we just decremented
  await prisma.drop.update({
    where: { id: dropId },
    data: { availableStock: { increment: 1 } },
  });
  throw err;
}
```

### Concurrency Test

```bash
npm run test:concurrency
```

Runs two scenarios, 100 concurrent requests each:

```
╔═══════════════════════════════════════════════════╗
║  SCENARIO: stock=1, 100 concurrent requests       ║
╠═══════════════════════════════════════════════════╣
║  201 (reserved):       1                          ║
║  409 (out of stock):   99                         ║
║  Final stock on drop:  0                          ║
║  ✅ PASS                                          ║
╚═══════════════════════════════════════════════════╝

╔═══════════════════════════════════════════════════╗
║  SCENARIO: stock=5, 100 concurrent requests       ║
╠═══════════════════════════════════════════════════╣
║  201 (reserved):       5                          ║
║  409 (out of stock):   95                         ║
║  Final stock on drop:  0                          ║
║  ✅ PASS                                          ║
╚═══════════════════════════════════════════════════╝
```

---

## Architecture: 60-Second Expiration

Three complementary mechanisms guarantee stock is always restored:

### Layer 1: In-Memory `setTimeout` (Primary — instant)

```ts
// timer.ts
const reservationTimers = new Map<string, NodeJS.Timeout>();

function scheduleExpiration(reservationId: string, delayMs: number, expireFn) {
  const timer = setTimeout(() => expireFn(reservationId), delayMs);
  reservationTimers.set(reservationId, timer);
}

function cancelExpiration(reservationId: string) {
  clearTimeout(reservationTimers.get(reservationId));
  reservationTimers.delete(reservationId);
}
```

Called on every successful reservation with a 60-second delay. If the user purchases before expiry, `cancelExpiration` clears the timer. This handles the happy path with sub-millisecond precision at the 60-second mark.

### Layer 2: Periodic Sweep (Safety Net — 15s interval)

```ts
// sweep.ts
setInterval(async () => {
  const expired = await prisma.reservation.findMany({
    where: {
      status: 'ACTIVE',
      expiresAt: { lt: new Date() },
    },
    select: { id: true },
  });
  await Promise.all(expired.map((r) => expireReservation(r.id)));
}, 15_000);
```

Catches reservations whose in-memory timer was lost — process crash, event loop stall, timer GC. Uses `@@index([status, expiresAt])` for efficient lookups. Worst case: 15-second delay between actual expiry and sweep detection.

### Layer 3: Startup Recovery

```ts
// server.ts
await runStartupRecovery();   // recover anything that expired while server was down
startExpirationSweep();        // then start periodic sweep
```

On boot, runs the same sweep query once immediately. Recovers reservations that expired during server downtime.

### The Expiration Function

All three layers converge on the same `expireReservation()` — fully idempotent:

```ts
// expireReservation.ts
await prisma.$transaction(async (tx) => {
  const reservation = await tx.reservation.findUnique({
    where: { id: reservationId },
  });

  // Idempotency: skip if already COMPLETED or EXPIRED
  if (!reservation || reservation.status !== 'ACTIVE') {
    return;
  }

  await tx.reservation.update({
    where: { id: reservationId },
    data: { status: 'EXPIRED' },
  });

  const updatedDrop = await tx.drop.update({
    where: { id: reservation.dropId },
    data: { availableStock: { increment: 1 } },
  });

  // Emit WebSocket event to all clients watching this drop
  getIO().to(`drop:${dropId}`).emit('stock-updated', {
    dropId,
    availableStock: updatedDrop.availableStock,
  });
});
```

The `status !== 'ACTIVE'` guard ensures that if both the timer and sweep fire for the same reservation, only one actually processes it. The transaction guarantees stock is never double-incremented.

### Why Not Redis?

| Approach | Pros | Cons |
|----------|------|------|
| **in-memory timers** | Instant, zero infra | Not shared across instances |
| **Redis TTL + keyspace** | Cross-instance, precise | Additional infrastructure, cache invalidation risk |
| **Postgres sweep** | Single source of truth, always correct | Up to 15s delay on failure |

For single-instance deployment (this assessment), timers + sweep is optimal. For multi-instance, swap timers for Redis keyspace notifications and keep the sweep as durability fallback.

---

## Real-Time: WebSocket Architecture

```
Client                    Server                    Database
  │                         │                          │
  ├─socket.connect()───────►│                          │
  │◄──connection────────────┤                          │
  ├─emit('join-drop')──────►│                          │
  │  {dropId}               │  socket.join('drop:<id>')│
  │                         │                          │
  │  POST /reserve ────────►│                          │
  │                         ├─UPDATE stock─────────────►│
  │                         │◄───updated row────────────┤
  │◄──emit('stock-updated')─│                          │
  │  {dropId, availableStock}                          │
  │                         │                          │
  │  POST /purchase ───────►│                          │
  │                         ├─tx: complete reserv──────►│
  │                         │◄───purchase row───────────┤
  │◄──emit('activity-feed')─│                          │
  │  {dropId, latestPurchasers}                        │
```

**Room model:** `drop:<dropId>` — clients join on connect, leave on disconnect. Server broadcasts stock/purchase events to the room.

**Events emitted:**
- `stock-updated` → `{dropId, availableStock}` — after reserve, expire, purchase
- `purchase-completed` → `{dropId}` — toast notification
- `activity-feed-updated` → `{dropId, latestPurchasers}` — top 3 purchasers

---

## Project Structure

```
src/
├── app/
│   ├── config/index.ts           # env validation
│   ├── errors/                   # AppError, Zod handler, Prisma handler
│   ├── expiration/
│   │   ├── timer.ts              # setTimeout map + schedule/cancel
│   │   ├── expireReservation.ts  # idempotent expire fn (called by all 3 layers)
│   │   ├── sweep.ts              # 15s periodic sweep
│   │   └── startupRecovery.ts   # on-boot recovery
│   ├── helpers/
│   │   ├── catchAsync.ts         # async error wrapper
│   │   └── sendResponse.ts       # uniform JSON response
│   ├── middlewares/
│   │   ├── globalErrorHandler.ts # Zod/Prisma/AppError → JSON
│   │   ├── notFound.ts           # 404 fallback
│   │   └── validateRequest.ts    # Zod schema middleware
│   ├── modules/
│   │   ├── drops/                # create, list (with nested purchasers)
│   │   ├── reservations/         # reserve (atomic), lookup by user
│   │   ├── purchases/            # complete purchase (transaction)
│   │   └── users/                # create, list, reservations lookup
│   ├── routes/index.ts           # route registration
│   └── socket/io.ts              # Socket.io init + room management
├── shared/prisma.ts              # Prisma singleton
└── server.ts                     # entry point
```

---

## Running Tests

```bash
# Concurrency stress test (requires running server)
npm run test:concurrency

# Lint
npm run lint

# Format
npm run format
```
