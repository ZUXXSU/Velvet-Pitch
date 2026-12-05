import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { seedBrandTools } from './brandtools.seed.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required');
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
try {
  console.table(Object.entries(await seedBrandTools(db)).map(([section, rows]) => ({ section, rows })));
} finally {
  await db.$disconnect();
}
