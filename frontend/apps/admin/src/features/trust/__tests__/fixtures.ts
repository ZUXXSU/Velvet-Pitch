import type { BranchRequest, EnforcementAction, ReportAdmin, VerificationCandidate } from '@velvet/api-client';

export const report = (o: Partial<ReportAdmin> = {}): ReportAdmin => ({
  id: 'r1',
  targetType: 'page',
  targetId: 'p1',
  targetName: 'Kaya Glow',
  reason: 'fraud',
  details: 'Never paid',
  evidenceUrls: ['https://x.test/1.png'],
  reporter: { id: 'u1', name: 'Riya', credibility: 0.6 },
  credible: true,
  priority: 'high',
  status: 'open',
  dueAt: new Date(Date.now() + 5 * 3600_000).toISOString(),
  overdue: false,
  sameTargetOpen: 3,
  createdAt: new Date().toISOString(),
  ...o,
});

export const action = (o: Partial<EnforcementAction> = {}): EnforcementAction => ({
  id: 'e1',
  targetType: 'brand',
  targetId: 'b1',
  targetName: 'Kaya',
  action: 'terminate',
  reason: 'Repeated non-payment to creators',
  status: 'pending_approval',
  requiresSecondApproval: true,
  createdBy: { id: 'a1', name: 'Asha' },
  appealable: true,
  cascade: { campaignsPaused: 2, applicationsNotified: 9, creditsRefunded: 4 },
  createdAt: new Date().toISOString(),
  ...o,
});

const page = (id: string, name: string) => ({ id, slug: name.toLowerCase(), name, categoryKey: 'beauty', verified: false, followersCount: 10 });

export const branch = (o: Partial<BranchRequest> = {}): BranchRequest => ({
  id: 'br1',
  page: page('p2', 'Kaya Pune'),
  master: page('m1', 'Kaya'),
  requestedByBrand: { id: 'b2', name: 'Kaya Pune LLP' },
  message: 'We are the Pune franchise',
  status: 'pending',
  createdAt: new Date().toISOString(),
  ...o,
});

export const candidate = (o: Partial<VerificationCandidate> = {}): VerificationCandidate => ({
  id: 'c1',
  subjectType: 'brand',
  subjectId: 'b1',
  subjectName: 'Kaya',
  tier: 'trusted',
  status: 'pending',
  snapshot: {
    tier: 'trusted',
    eligible: true,
    criteria: [
      { key: 'completedCampaigns', label: 'Completed campaigns', required: 5, actual: 7, met: true },
      { key: 'minAvgRating', label: 'Average rating', required: 4.2, actual: 4.1, met: false },
    ],
  },
  createdAt: new Date().toISOString(),
  ...o,
});
