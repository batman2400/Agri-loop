import { PrismaClient } from '@prisma/client';
import { seedDemoDatabase } from '../src/common/prisma/demo-seed';

export { DEMO_AREAS, DEMO_IDS, resetDemoDatabase, seedDemoDatabase } from '../src/common/prisma/demo-seed';

if (require.main === module) {
  const prisma = new PrismaClient();
  seedDemoDatabase(prisma)
    .then(() => {
      console.log('AgriLoop demo database seeded successfully.');
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
