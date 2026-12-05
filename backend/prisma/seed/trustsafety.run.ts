import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { seedTrustSafety } from './trustsafety.seed.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required');
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
const counts: Record<string, number> = {};
try {
  await seedTrustSafety(db, (s, n) => {
    counts[s] = (counts[s] ?? 0) + n;
  });
  console.table(Object.entries(counts).map(([section, rows]) => ({ section, rows })));
} finally {
  await db.$disconnect();
}
