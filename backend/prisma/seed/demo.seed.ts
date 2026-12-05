import * as argon2 from 'argon2';
import type { ConfigService } from '../../src/config/config.service.js';
import type { CryptoService } from '../../src/infra/crypto/crypto.service.js';
import { seedAdminDemo } from './demo.admin.seed.js';
import { seedIntel } from './demo.intel.seed.js';
import { demoPassword, loadMocks, resolveAnchor, type Db, type DemoCtx } from './demo.lib.js';
import { seedMarketplace } from './demo.marketplace.seed.js';
import { seedMoneyDemo } from './demo.money.seed.js';
import { seedPages } from './demo.pages.seed.js';
import { seedTrust } from './demo.trust.seed.js';
import { seedShowcase } from './showcase.seed.js';
import { seedCommerce } from './commerce.seed.js';
import { seedPeople } from './demo.people.seed.js';
import { seedDiscovery } from './discovery.seed.js';
import { seedWorkflow } from './workflow.seed.js';
import { seedCreatorTools } from './demo.creatortools.seed.js';
import { seedSocial } from './demo.social.seed.js';
import { seedBrandTools } from './brandtools.seed.js';
import { seedTrustSafety } from './trustsafety.seed.js';
import { seedGrowthPush } from './growthpush.seed.js';

export { demoEnabled } from './demo.lib.js';

export interface DemoSeedDeps {
  db: Db;
  crypto: CryptoService;
  config: ConfigService;
  mockDir: string;
}

const ARGON_OPTS = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

async function step(name: string, failures: string[], fn: () => Promise<void>): Promise<boolean> {
  const started = Date.now();
  try {
    await fn();
    console.log(`  ✓ demo/${name} (${Date.now() - started} ms)`);
    return true;
  } catch (err) {
    failures.push(name);
    console.error(`  ✗ demo/${name} failed:`, err);
    return false;
  }
}

export async function seedDemoDataset(deps: DemoSeedDeps): Promise<void> {
  const { db, crypto, config, mockDir } = deps;
  const password = demoPassword(config);
  const passwordHash = await argon2.hash(password, ARGON_OPTS);
  const mocks = loadMocks(mockDir);
  if (!mocks.creators.length || !mocks.brands.length) throw new Error('creators.json and brands.json are required for the demo dataset');

  const counts: Record<string, number> = {};
  const ctx: DemoCtx = {
    db,
    crypto,
    config,
    passwordHash,
    anchor: resolveAnchor(),
    mockDir,
    mocks,
    creators: [],
    brands: [],
    staff: {},
    campaigns: [],
    applications: [],
    superAdminUserId: null,
    log: (section, rows) => {
      counts[section] = (counts[section] ?? 0) + rows;
    },
  };

  const failures: string[] = [];
  if (!(await step('people', failures, () => seedPeople(ctx)))) throw new Error('demo people seed failed');
  if (!(await step('marketplace', failures, () => seedMarketplace(ctx)))) throw new Error('demo marketplace seed failed');
  await step('pages', failures, () => seedPages(ctx));
  await step('intel', failures, () => seedIntel(ctx));
  await step('showcase', failures, async () => {
    await seedShowcase(db, { anchor: ctx.anchor, publicUrl: config.get('PUBLIC_WEB_URL'), log: ctx.log });
  });
  await step('commerce', failures, async () => {
    const counts = await seedCommerce(db, { anchor: ctx.anchor });
    for (const [k, v] of Object.entries(counts)) ctx.log(`commerce_${k}`, v);
  });
  await step('trust', failures, () => seedTrust(ctx));
  await step('money', failures, () => seedMoneyDemo(ctx));
  await step('admin', failures, () => seedAdminDemo(ctx));
  await step('workflow', failures, () => seedWorkflow(ctx));
  await step('creatortools', failures, () => seedCreatorTools(ctx));
  await step('discovery', failures, () => seedDiscovery(ctx));
  await step('social', failures, () => seedSocial(ctx));
  await step('brandtools', failures, async () => {
    await seedBrandTools(db);
  });
  await step('trustsafety', failures, () => seedTrustSafety(db, (s, n) => ctx.log(s, n)));
  await step('growthpush', failures, () => seedGrowthPush(db, (s, n) => ctx.log(s, n), ctx.anchor));

  console.table(Object.entries(counts).map(([section, rows]) => ({ section, rows })));
  console.table(
    ctx.creators.map((c) => ({ key: c.key, handle: c.handle, tier: c.tier, category: c.category, city: c.city, kyc: c.kycStatus, email: c.email, phone: c.phone })),
  );
  console.log(`  demo anchor date: ${ctx.anchor.toISOString().slice(0, 10)}`);
  console.log(`  demo password: ${config.isDev && !process.env.SEED_DEMO_PASSWORD?.trim() ? password : '(from SEED_DEMO_PASSWORD)'}`);
  console.log('  demo logins are listed in backend/prisma/seed/README.md');
  if (failures.length) throw new Error(`demo dataset incomplete: ${failures.join(', ')}`);
}
