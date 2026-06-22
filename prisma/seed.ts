import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // Create sample users
  const user1 = await prisma.user.upsert({
    where: { username: 'alex' },
    update: {},
    create: { username: 'alex' },
  });
  console.log(`Created user: ${user1.username} (${user1.id})`);

  const user2 = await prisma.user.upsert({
    where: { username: 'john' },
    update: {},
    create: { username: 'john' },
  });
  console.log(`Created user: ${user2.username} (${user2.id})`);

  // Create sample drop 1: standard drop
  const drop1 = await prisma.drop.create({
    data: {
      title: 'Air Jordan 1',
      totalStock: 5,
      availableStock: 5,
      startsAt: new Date(),
    },
  });
  console.log(`Created drop: "${drop1.title}" (${drop1.id}) — stock: ${drop1.totalStock}`);

  // Create sample drop 2: single-stock drop (for concurrency testing)
  const drop2 = await prisma.drop.create({
    data: {
      title: 'Yeezy Boost 350',
      totalStock: 1,
      availableStock: 1,
      startsAt: new Date(),
    },
  });
  console.log(`Created drop: "${drop2.title}" (${drop2.id}) — stock: ${drop2.totalStock}`);

  console.log('\n--- Drop IDs (copy-paste ready) ---');
  console.log(`Drop 1 (Air Jordan 1):      ${drop1.id}`);
  console.log(`Drop 2 (Yeezy Boost 350):   ${drop2.id}`);
  console.log('--- Seed complete ---');
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error('Seed failed:', e);
    await prisma.$disconnect();
    process.exit(1);
  });
