import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { resolveAnchor, type DemoCtx } from './demo.lib.js';
import { seedSocial } from './demo.social.seed.js';

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
await seedSocial({ db, anchor: resolveAnchor(), log: (s: string, n: number) => console.log(`${s}: ${n}`) } as unknown as DemoCtx);
await db.$disconnect();
