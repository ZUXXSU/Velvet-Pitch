import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { seedNetwork } from './network.seed.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required');
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
try {
  console.table(Object.entries(await seedNetwork(db)).map(([section, rows]) => ({ section, rows })));
} finally {
  await db.$disconnect();
}
