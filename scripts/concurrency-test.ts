import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const PORT = process.env.PORT ? Number(process.env.PORT) : 5000;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function request(
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; data: any }> {
  return new Promise((resolve, reject) => {
    const options: http.RequestOptions = {
      hostname: 'localhost',
      port: PORT,
      path,
      method,
      headers: { 'Content-Type': 'application/json' },
      timeout: 10_000,
    };

    const req = http.request(options, (res) => {
      let raw = '';
      res.on('data', (chunk: Buffer) => (raw += chunk.toString()));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode ?? 0, data: JSON.parse(raw) });
        } catch {
          resolve({ status: res.statusCode ?? 0, data: raw });
        }
      });
    });

    req.on('error', (err) => reject(err));
    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Request timed out: ${method} ${path}`));
    });

    if (body !== undefined) req.write(JSON.stringify(body));
    req.end();
  });
}

// ---------------------------------------------------------------------------
// Scenario runner
// ---------------------------------------------------------------------------

async function runScenario(stock: number, totalRequests: number) {
  console.log(`\n${'─'.repeat(60)}`);
  console.log(`SCENARIO: totalStock = ${stock},  ${totalRequests} concurrent requests`);
  console.log(`${'─'.repeat(60)}`);

  // --- Create a fresh drop via the API ---
  console.log(`\nCreating test drop with stock=${stock} ...`);
  const dropRes = await request('POST', '/api/v1/drops', {
    title: `Concurrency Test Drop (stock=${stock})`,
    totalStock: stock,
    startsAt: new Date().toISOString(),
  });
  if (dropRes.status !== 201) {
    throw new Error(`Failed to create drop: ${JSON.stringify(dropRes.data)}`);
  }
  const dropId: string = dropRes.data.data.id;
  console.log(`  Drop ID: ${dropId}`);

  // --- Create test users (one per request) ---
  console.log(`Creating ${totalRequests} test users ...`);

  const runId = Date.now(); // unique per run, avoids cross-run username collisions

  const userRows = Array.from({ length: totalRequests }, (_, i) => ({
    id: randomUUID(),
    username: `concurrency_test_${stock}_${runId}_${i}`,
  }));

  await prisma.user.createMany({ data: userRows });
  const userIds = userRows.map((u) => u.id);
  console.log(`  Created ${userIds.length} users`);

  // --- Fire ALL concurrent reservation requests ---
  console.log(`Firing ${totalRequests} concurrent POST /reserve ...`);

  const startTime = Date.now();

  const results = await Promise.all(
    userIds.map((uid) =>
      request('POST', `/api/v1/drops/${dropId}/reserve`, { userId: uid }),
    ),
  );

  const elapsed = Date.now() - startTime;
  console.log(`  All responses received in ${elapsed}ms`);

  // --- Analyse status codes ---
  const statusCounts: Record<number, number> = {};
  for (const r of results) {
    statusCounts[r.status] = (statusCounts[r.status] ?? 0) + 1;
  }

  const successCount = statusCounts[201] ?? 0;
  const failCount = statusCounts[409] ?? 0;

  console.log(`\n--- Results ---`);
  console.log(`  201 (reserved):   ${successCount}`);
  console.log(`  409 (out of stock): ${failCount}`);

  const unexpected = Object.entries(statusCounts).filter(
    ([k]) => k !== '201' && k !== '409',
  );
  if (unexpected.length > 0) {
    console.log(`  ⚠️  UNEXPECTED STATUS CODES:`);
    for (const [code, count] of unexpected) {
      console.log(`      ${code}: ${count}`);
    }
  }

  // --- Verify final stock via API ---
  const dropsRes = await request('GET', '/api/v1/drops');
  const testDrop = dropsRes.data.data.find((d: any) => d.id === dropId);
  const finalStock = testDrop?.availableStock ?? 'UNKNOWN';

  console.log(`\nFinal availableStock on drop: ${finalStock}`);

  // --- Decide pass/fail ---
  const pass =
    successCount === stock &&
    failCount === totalRequests - stock &&
    finalStock === 0;

  console.log(pass ? '\n✅  PASS' : '\n❌  FAIL');

  // If there are unexpected status codes, always fail
  if (unexpected.length > 0) {
    console.log('    (unexpected status codes → FAIL)');
    return false;
  }

  return pass;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  console.log('='.repeat(60));
  console.log('  CONCURRENCY STRESS TEST — Reservation no-overselling');
  console.log('='.repeat(60));

  // Best-effort cleanup of stale test users from previous runs.
  // Unique usernames (include stock count + index) prevent collisions.
  try {
    await prisma.user.deleteMany({
      where: { username: { startsWith: 'concurrency_test_' } },
    });
    // Note: this only cleans users with no FK references (from crashes during
    // user creation). Users with reservations are left for manual cleanup.
  } catch {
    // Ignore FK constraint violations — orphaned users are harmless
  }

  // Check the server is reachable
  try {
    const health = await request('GET', '/');
    console.log(`\nServer health check: ${health.status} ${JSON.stringify(health.data)}\n`);
  } catch (err) {
    console.error(`\n❌  Cannot reach dev server on port ${PORT}.`);
    console.error(`    Make sure 'npm run dev' is running in another terminal.\n`);
    await prisma.$disconnect();
    process.exit(1);
  }

  const s1 = await runScenario(1, 100);
  const s2 = await runScenario(5, 100);

  console.log(`\n${'='.repeat(60)}`);
  if (s1 && s2) {
    console.log('  ✅  ALL CONCURRENCY TESTS PASSED — no overselling');
  } else {
    console.log('  ❌  SOME CONCURRENCY TESTS FAILED — investigate!');
  }
  console.log(`${'='.repeat(60)}`);

  await prisma.$disconnect();
  process.exit(s1 && s2 ? 0 : 1);
}

main().catch((err) => {
  console.error('\n❌  Fatal error:', err);
  prisma.$disconnect().catch(() => {});
  process.exit(1);
});
