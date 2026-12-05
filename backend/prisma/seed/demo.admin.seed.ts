import { createHash } from 'node:crypto';
import { AuditService } from '../../src/modules/core/audit/audit.service.js';
import { addDays, addHours, addMinutes, insertChunks, json, makeRng, uid, type DemoCreator, type DemoCtx } from './demo.lib.js';

const AUDIT_LOCK_KEY = 7_340_001;

type ActorType = 'user' | 'creator' | 'brand_member' | 'admin' | 'system';

interface AuditSample {
  action: string;
  entityType: string;
  actor: 'staff' | 'brand' | 'creator' | 'system';
  staffRole?: string;
  reasonCode?: string;
  entity: 'creator' | 'brand' | 'campaign' | 'application' | 'payout' | 'invoice' | 'fee_rule' | 'staff' | 'moderation' | 'kyc';
}

const AUDIT_SAMPLES: AuditSample[] = [
  { action: 'auth.login', entityType: 'user', actor: 'staff', entity: 'staff' },
  { action: 'brand.verify', entityType: 'brand', actor: 'staff', staffRole: 'brand_onboarding', entity: 'brand' },
  { action: 'creator.reveal_contact', entityType: 'creator', actor: 'staff', staffRole: 'creator_support', reasonCode: 'support_ticket', entity: 'creator' },
  { action: 'kyc.decide', entityType: 'kyc_document', actor: 'staff', staffRole: 'creator_approval', reasonCode: 'verified', entity: 'kyc' },
  { action: 'campaign.publish', entityType: 'campaign', actor: 'brand', entity: 'campaign' },
  { action: 'application.approve', entityType: 'application', actor: 'brand', entity: 'application' },
  { action: 'application.stage', entityType: 'application', actor: 'staff', staffRole: 'execution', entity: 'application' },
  { action: 'payout.release', entityType: 'payout', actor: 'staff', staffRole: 'finance', entity: 'payout' },
  { action: 'invoice.create', entityType: 'invoice', actor: 'staff', staffRole: 'finance', entity: 'invoice' },
  { action: 'fee_rule.update', entityType: 'fee_rules', actor: 'staff', staffRole: 'finance', entity: 'fee_rule' },
  { action: 'staff.invite', entityType: 'staff_invite', actor: 'staff', staffRole: 'super_admin', entity: 'staff' },
  { action: 'moderation.decide', entityType: 'moderation_item', actor: 'staff', staffRole: 'compliance', entity: 'moderation' },
  { action: 'trust.override', entityType: 'creator', actor: 'staff', staffRole: 'creator_approval', reasonCode: 'manual_review', entity: 'creator' },
  { action: 'credits.reset', entityType: 'credit_wallet', actor: 'system', entity: 'creator' },
  { action: 'auth.login', entityType: 'user', actor: 'creator', entity: 'creator' },
];

const IPS = ['203.0.113.10', '203.0.113.24', '203.0.113.77', '198.51.100.8', '198.51.100.42'];
const AGENTS = ['Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/537.36 Chrome/126.0 Safari/537.36', 'VelvetApp/1.4.0 (Android 14)', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Gecko/20100101 Firefox/127.0'];

async function seedAudit(ctx: DemoCtx): Promise<void> {
  const { db } = ctx;
  const marker = await db.auditLog.count({ where: { requestId: { startsWith: 'demo-seed-' } } });
  if (marker > 0) {
    ctx.log('audit_log', 0);
    return;
  }
  const r = makeRng('audit');
  const staff = Object.values(ctx.staff);
  const total = 64;
  const rows: Array<Record<string, unknown>> = [];
  for (let i = 0; i < total; i++) {
    const sample = AUDIT_SAMPLES[i % AUDIT_SAMPLES.length] as AuditSample;
    const ts = addMinutes(addDays(ctx.anchor, -25), Math.round((i / total) * 24 * 24 * 60) + r.int(0, 30));
    let actorId: string | null = null;
    let actorType: ActorType = 'system';
    let actorRole: string | null = null;
    let orgId: string | null = null;
    if (sample.actor === 'staff') {
      const s = (sample.staffRole ? ctx.staff[sample.staffRole] : undefined) ?? r.pick(staff);
      actorId = s.userId;
      actorType = 'admin';
      actorRole = s.role;
    } else if (sample.actor === 'brand') {
      const b = ctx.brands[i % ctx.brands.length]!;
      actorId = b.owner.userId;
      actorType = 'brand_member';
      actorRole = b.owner.role;
      orgId = b.id;
    } else if (sample.actor === 'creator') {
      const c = ctx.creators[i % ctx.creators.length] as DemoCreator;
      actorId = c.userId;
      actorType = 'creator';
    }
    let entityId: string | null = null;
    switch (sample.entity) {
      case 'creator':
      case 'kyc':
        entityId = (ctx.creators[(i * 3) % ctx.creators.length] as DemoCreator).id;
        break;
      case 'brand':
        entityId = (ctx.brands[i % ctx.brands.length] as { id: string }).id;
        break;
      case 'campaign':
        entityId = ctx.campaigns[i % ctx.campaigns.length]?.id ?? null;
        break;
      case 'application':
        entityId = ctx.applications[(i * 5) % Math.max(1, ctx.applications.length)]?.id ?? null;
        break;
      case 'staff':
        entityId = (r.pick(staff)).userId;
        break;
      default:
        entityId = uid('demo:audit_entity', `${sample.entity}:${i}`);
    }
    rows.push({
      ts,
      actorId,
      actorType,
      actorRole,
      sessionId: null,
      ip: r.pick(IPS),
      userAgent: r.pick(AGENTS),
      action: sample.action,
      entityType: sample.entityType,
      entityId,
      orgId,
      reasonCode: sample.reasonCode ?? null,
      diff: sample.action === 'fee_rule.update' ? { before: { percentBps: 1200 }, after: { percentBps: 1300 } } : sample.action === 'kyc.decide' ? { before: { status: 'pending' }, after: { status: 'verified' } } : { data: { demo: true, sequence: i } },
      requestId: `demo-seed-${String(i + 1).padStart(4, '0')}`,
    });
  }
  await db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${AUDIT_LOCK_KEY})`;
      const last = await tx.auditLog.findFirst({ orderBy: { id: 'desc' }, select: { hash: true } });
      let prev: Buffer | null = last?.hash ? Buffer.from(last.hash) : null;
      for (const row of rows) {
        const hash = AuditService.computeHash(prev, row);
        await tx.auditLog.create({
          data: {
            ts: row['ts'] as Date,
            actorId: row['actorId'] as string | null,
            actorType: row['actorType'] as ActorType,
            actorRole: row['actorRole'] as string | null,
            sessionId: null,
            ip: row['ip'] as string,
            userAgent: row['userAgent'] as string,
            action: row['action'] as string,
            entityType: row['entityType'] as string,
            entityId: row['entityId'] as string | null,
            orgId: row['orgId'] as string | null,
            reasonCode: row['reasonCode'] as string | null,
            diff: json(row['diff']),
            requestId: row['requestId'] as string,
            prevHash: prev ? new Uint8Array(prev) : null,
            hash: new Uint8Array(hash),
          },
        });
        prev = hash;
      }
    },
    { timeout: 120_000, maxWait: 15_000 },
  );
  ctx.log('audit_log', rows.length);
}

async function seedDsr(ctx: DemoCtx): Promise<void> {
  const { db } = ctx;
  const compliance = ctx.staff['compliance']?.userId ?? null;
  const active = ctx.creators.filter((c) => c.accountStatus === 'active');
  const suspended = ctx.creators.find((c) => c.accountStatus === 'suspended');
  const pending = ctx.creators.find((c) => c.accountStatus === 'pending');
  const brandOwner = ctx.brands[0]?.owner.userId;
  const plan: Array<{
    type: 'access' | 'correction' | 'erasure' | 'grievance' | 'nominate';
    status: 'open' | 'in_progress' | 'completed' | 'rejected';
    userId: string;
    details: string;
    ageDays: number;
    legalHold?: boolean;
    resolution?: string;
  }> = [
    { type: 'access', status: 'completed', userId: (active[2] as DemoCreator).userId, details: 'Please share a copy of all personal data you hold about me.', ageDays: 40, resolution: 'Data export delivered to the registered email.' },
    { type: 'access', status: 'open', userId: (active[5] as DemoCreator).userId, details: 'I would like to know which brands viewed my profile.', ageDays: 6 },
    { type: 'correction', status: 'in_progress', userId: (active[8] as DemoCreator).userId, details: 'My city is shown as Pune but I live in Nagpur.', ageDays: 12 },
    { type: 'erasure', status: 'open', userId: (pending ?? (active[11] as DemoCreator)).userId, details: 'Delete my account and all associated data.', ageDays: 3 },
    { type: 'erasure', status: 'in_progress', userId: (suspended ?? (active[14] as DemoCreator)).userId, details: 'Erase my profile and social data.', ageDays: 18, legalHold: true },
    { type: 'grievance', status: 'completed', userId: (active[17] as DemoCreator).userId, details: 'A payout was delayed beyond the stated cycle.', ageDays: 55, resolution: 'Payout released and the delay explained to the creator.' },
    { type: 'grievance', status: 'rejected', userId: (active[20] as DemoCreator).userId, details: 'I want a refund of the credits I spent on a cancelled campaign.', ageDays: 30, resolution: 'Credits were already refunded automatically on cancellation.' },
    { type: 'nominate', status: 'open', userId: brandOwner ?? (active[1] as DemoCreator).userId, details: 'Nominating my colleague to exercise rights on my behalf.', ageDays: 2 },
  ];
  let holdUserId: string | null = null;
  let holdId: string | null = null;
  for (const [i, d] of plan.entries()) {
    const id = uid('demo:dsr', `dsr_${i + 1}`);
    const createdAt = addDays(ctx.anchor, -d.ageDays);
    const done = d.status === 'completed' || d.status === 'rejected';
    const data = {
      userId: d.userId,
      type: d.type,
      status: d.status,
      details: d.details,
      dueAt: addDays(createdAt, 30),
      slaDueAt: addDays(createdAt, 90),
      acknowledgedAt: addHours(createdAt, 3),
      legalHold: d.legalHold ?? false,
      evidence: json({ channel: 'app', verifiedIdentity: true }),
      handledById: d.status === 'open' ? null : compliance,
      resultKey: d.type === 'access' && d.status === 'completed' ? `exports/demo/dsr_${i + 1}.zip` : null,
      resolution: d.resolution ?? null,
      completedAt: done ? addDays(createdAt, 9) : null,
    };
    await db.dsrRequest.upsert({ where: { id }, create: { id, createdAt, ...data }, update: data });
    if (d.legalHold) {
      holdUserId = d.userId;
      holdId = id;
    }
  }
  if (holdUserId && holdId) {
    const id = uid('demo:legal_hold', 'hold_1');
    const data = { userId: holdUserId, entityType: 'payouts', reason: 'Open payout dispute and TDS filing requirements.', holdUntil: addDays(ctx.anchor, 365), dsrId: holdId, createdById: compliance };
    await db.legalHold.upsert({ where: { id }, create: { id, ...data }, update: data });
  }
  ctx.log('dsr_requests', plan.length);
}

async function seedConsents(ctx: DemoCtx): Promise<void> {
  const { db } = ctx;
  const purposes = await db.consentPurpose.findMany({ where: { active: true }, select: { key: true, required: true } });
  const notice = await db.privacyNoticeVersion.findFirst({ where: { isCurrent: true, locale: 'en' }, select: { id: true } });
  if (!purposes.length) {
    ctx.log('consent_records', 0);
    return;
  }
  const subjects: Array<{ userId: string; at: Date }> = [
    ...ctx.creators.map((c) => ({ userId: c.userId, at: c.createdAt })),
    ...ctx.brands.map((b) => ({ userId: b.owner.userId, at: addDays(ctx.anchor, -90) })),
  ];
  const rows: Array<{
    id: string;
    userId: string;
    purposeKey: string;
    noticeVersionId: string | null;
    grantedAt: Date;
    withdrawnAt: Date | null;
    channel: string;
    ip: string;
    userAgent: string;
    action: string;
    createdAt: Date;
  }> = [];
  for (const s of subjects) {
    const r = makeRng(`consent:${s.userId}`);
    for (const p of purposes) {
      const grant = p.required || r.chance(p.key === 'analytics' ? 0.7 : p.key === 'marketing' ? 0.45 : 0.8);
      if (!grant) continue;
      const grantedAt = addMinutes(s.at, r.int(1, 20));
      const withdraw = !p.required && r.chance(0.18);
      const withdrawnAt = withdraw ? addDays(grantedAt, r.int(5, 60)) : null;
      const base = {
        userId: s.userId,
        purposeKey: p.key,
        noticeVersionId: notice?.id ?? null,
        channel: r.pick(['app', 'web']),
        ip: `203.0.113.${r.int(2, 250)}`,
        userAgent: 'VelvetApp/1.4.0 (Android 14)',
      };
      rows.push({ id: uid('demo:consent', `${s.userId}:${p.key}:granted`), ...base, grantedAt, withdrawnAt, action: 'granted', createdAt: grantedAt });
      if (withdrawnAt && withdrawnAt.getTime() < ctx.anchor.getTime()) {
        rows.push({ id: uid('demo:consent', `${s.userId}:${p.key}:withdrawn`), ...base, grantedAt: withdrawnAt, withdrawnAt, action: 'withdrawn', createdAt: withdrawnAt });
      }
    }
  }
  await insertChunks(rows, 500, (batch) => db.consentRecord.createMany({ data: batch, skipDuplicates: true }));
  ctx.log('consent_records', rows.length);
}

async function seedIncident(ctx: DemoCtx): Promise<void> {
  const compliance = ctx.staff['compliance']?.userId ?? null;
  const id = uid('demo:incident', 'incident_1');
  const detectedAt = addDays(ctx.anchor, -9);
  const data = {
    title: 'Credential stuffing attempt on creator login',
    summary: 'A burst of failed logins from a small set of IP ranges was detected on the creator login endpoint. Rate limits blocked the traffic and 14 accounts were temporarily locked as a precaution. No successful unauthorised access was found.',
    severity: 'medium' as const,
    status: 'contained' as const,
    scope: json({ systems: ['auth'], window: '2h', blockedRequests: 18420 }),
    principalsAffected: 14,
    detectedAt,
    certin6hAt: addHours(detectedAt, 5),
    boardInitialAt: null,
    board72hAt: null,
    usersNotifiedAt: addDays(detectedAt, 1),
    dataCategories: ['credentials', 'login_metadata'],
    affectedUserIds: ctx.creators.slice(0, 3).map((c) => c.userId),
    consequences: 'Temporary account lockout for affected creators. No data disclosure.',
    mitigation: 'Blocked offending ranges, forced password resets on the locked accounts and enabled stricter login throttling.',
    userActions: 'Reset your password and enable multi-factor authentication.',
    createdById: compliance,
    updatedById: compliance,
  };
  await ctx.db.securityIncident.upsert({ where: { id }, create: { id, createdAt: detectedAt, ...data }, update: data });
  ctx.log('security_incidents', 1);
}

async function seedAdminExtras(ctx: DemoCtx): Promise<void> {
  const { db } = ctx;
  const r = makeRng('admin-extras');
  const support = ctx.staff['creator_support']?.userId ?? null;
  const approval = ctx.staff['creator_approval']?.userId ?? null;
  const campaignSupport = ctx.staff['campaign_support']?.userId ?? null;
  const superAdmin = ctx.staff['super_admin']?.userId ?? null;
  let notes = 0;
  const noteBodies = [
    'Creator asked for a payout date update. Shared the cycle schedule.',
    'Verified identity on a call. Profile data is consistent with KYC.',
    'Brand requested faster shortlisting. Escalated to execution.',
    'Flagged for review after repeated late submissions.',
    'Prefers WhatsApp for support follow-ups.',
  ];
  for (const [i, c] of ctx.creators.slice(0, 6).entries()) {
    const id = uid('demo:admin_note', `creator:${i}`);
    const data = { entityType: 'creator', entityId: c.id, authorId: (i % 2 === 0 ? support : approval) ?? (superAdmin as string), body: r.pick(noteBodies), pinned: i === 0 };
    await db.adminNote.upsert({ where: { id }, create: { id, createdAt: addDays(ctx.anchor, -(i + 1) * 3), ...data }, update: data });
    notes++;
  }
  for (const [i, b] of ctx.brands.slice(0, 3).entries()) {
    const id = uid('demo:admin_note', `brand:${i}`);
    const data = { entityType: 'brand', entityId: b.id, authorId: (campaignSupport ?? superAdmin) as string, body: r.pick(noteBodies), pinned: false };
    await db.adminNote.upsert({ where: { id }, create: { id, createdAt: addDays(ctx.anchor, -(i + 2) * 4), ...data }, update: data });
    notes++;
  }

  const reasons = ['support_ticket', 'kyc_review', 'payout_dispute'];
  let logs = 0;
  for (const [i, c] of ctx.creators.slice(6, 12).entries()) {
    if (!support) break;
    const id = uid('demo:pii_access', `log:${i}`);
    const createdAt = addDays(ctx.anchor, -(i + 1) * 2);
    const data = { actorId: support, subjectType: 'creator', subjectId: c.id, fields: ['email', 'phone'], reasonCode: reasons[i % reasons.length] as string, ip: '203.0.113.24', expiresAt: addMinutes(createdAt, 15) };
    await db.piiAccessLog.upsert({ where: { id }, create: { id, createdAt, ...data }, update: data });
    logs++;
  }

  let meta = 0;
  for (const [i, c] of ctx.creators.filter((x) => !x.mock).slice(0, 4).entries()) {
    const data = { tierOverride: i === 0 ? 'macro' : null, notes: i === 0 ? 'Cross-platform reach justifies macro tier pricing.' : 'Manual review completed.', updatedById: approval };
    await db.creatorAdminMeta.upsert({ where: { creatorId: c.id }, create: { creatorId: c.id, ...data }, update: data });
    meta++;
  }

  const roleRow = await db.role.findUnique({ where: { scope_key: { scope: 'admin', key: 'creator_support' } }, select: { id: true } });
  if (roleRow && superAdmin) {
    const invites = [
      { key: 'pending', email: 'new.support@velvet-demo.test', name: 'New Support Hire', expiresAt: addDays(ctx.anchor, 5), revokedAt: null as Date | null },
      { key: 'revoked', email: 'former.candidate@velvet-demo.test', name: 'Former Candidate', expiresAt: addDays(ctx.anchor, 2), revokedAt: addDays(ctx.anchor, -1) },
    ];
    for (const inv of invites) {
      const id = uid('demo:staff_invite', inv.key);
      const data = { email: inv.email, name: inv.name, roleIds: [roleRow.id], tokenHash: createHash('sha256').update(`demo-staff-invite:${inv.key}`).digest('hex'), invitedById: superAdmin, expiresAt: inv.expiresAt, revokedAt: inv.revokedAt };
      await db.staffInvite.upsert({ where: { id }, create: { id, ...data }, update: data });
    }
  }

  const logRows = [
    { policyKey: 'inactive_accounts', action: 'notify', count: 3, details: { thresholdDays: 1095 } },
    { policyKey: 'kyc_aadhaar', action: 'purge', count: 11, details: { reason: 'purge_after reached' } },
    { policyKey: 'otp_challenges', action: 'delete', count: 482, details: { olderThanDays: 7 } },
  ];
  for (const [i, l] of logRows.entries()) {
    const id = uid('demo:retention_log', `log:${i}`);
    const data = { policyKey: l.policyKey, action: l.action, count: l.count, details: json(l.details) };
    await db.retentionLog.upsert({ where: { id }, create: { id, createdAt: addDays(ctx.anchor, -(i + 1) * 2), ...data }, update: data });
  }
  ctx.log('admin_extras', notes + logs + meta + logRows.length + 2);
}

export async function seedAdminDemo(ctx: DemoCtx): Promise<void> {
  await seedAudit(ctx);
  await seedDsr(ctx);
  await seedConsents(ctx);
  await seedIncident(ctx);
  await seedAdminExtras(ctx);
}
