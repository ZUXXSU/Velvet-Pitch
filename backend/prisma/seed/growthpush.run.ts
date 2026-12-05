import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { seedGrowthPush } from './growthpush.seed.js';

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
await seedGrowthPush(db, (s: string, n: number) => console.log(`${s}: ${n}`));
await db.$disconnect();
