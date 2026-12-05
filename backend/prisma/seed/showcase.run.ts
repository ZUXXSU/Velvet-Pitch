import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { seedCommerce } from './commerce.seed.js';
import { seedShowcase } from './showcase.seed.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required');
const anchorRaw = process.env.SEED_DEMO_ANCHOR?.trim();
const anchor = anchorRaw ? new Date(`${anchorRaw}T00:00:00Z`) : new Date();
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
try {
  const counts = await seedShowcase(db, { anchor, publicUrl: process.env.PUBLIC_WEB_URL || 'http://localhost:8090' });
  const commerce = await seedCommerce(db, { anchor });
  console.table(Object.entries({ ...counts, ...commerce }).map(([section, rows]) => ({ section, rows })));
} finally {
  await db.$disconnect();
}
