import {
  Star,
  BarChart3,
  Building2,
  Gem,
  Rocket,
  ReceiptText,
  TicketPercent,
  TrendingUp,
  Package,
  CheckCheck,
  Ban,
  BadgeCheck,
  FileLock,
  Flag,
  GitBranch,
  Crown,
  Inbox,
  KeyRound,
  Layers,
  LayoutDashboard,
  Megaphone,
  BellRing,
  PartyPopper,
  Gift,
  Percent,
  PlugZap,
  Scale,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Siren,
  SquareKanban,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { P } from './permissions';
import { routes } from './routes';

export interface NavItem {
  key: string;
  href: string;
  label: string;
  icon: LucideIcon;
  permission?: string;
  badgeKey?: string;
}

export interface NavGroup {
  key: string;
  label: string;
  items: NavItem[];
}

export const navGroups: NavGroup[] = [
  {
    key: 'home',
    label: 'Home',
    items: [
      { key: 'overview', href: routes.overview, label: 'Overview', icon: LayoutDashboard },
      { key: 'reports', href: routes.reports, label: 'Reports', icon: BarChart3, permission: P.reportRead },
    ],
  },
  {
    key: 'marketplace',
    label: 'Marketplace',
    items: [
      { key: 'creators', href: routes.creators, label: 'Creators', icon: Users, permission: P.creatorRead },
      { key: 'brands', href: routes.brands, label: 'Brands', icon: Building2, permission: P.brandRead },
      { key: 'campaigns', href: routes.campaigns, label: 'Campaigns', icon: Megaphone, permission: P.campaignRead },
      {
        key: 'campaign-requests',
        href: routes.campaignRequests,
        label: 'Requests',
        icon: Inbox,
        permission: P.campaignRequestManage,
        badgeKey: 'openCampaignRequests',
      },
      { key: 'approvals', href: routes.approvals, label: 'Approvals', icon: CheckCheck, permission: P.applicationDecide, badgeKey: 'pendingApprovals' },
      { key: 'execution', href: routes.execution, label: 'Execution', icon: SquareKanban, permission: P.applicationExecute },
    ],
  },
  {
    key: 'money',
    label: 'Money & KYC',
    items: [
      { key: 'kyc', href: routes.kyc, label: 'KYC', icon: ShieldCheck, permission: P.kycRead, badgeKey: 'pendingKyc' },
      { key: 'payouts', href: routes.payouts, label: 'Payouts', icon: Wallet, permission: P.payoutRead, badgeKey: 'payoutsDue' },
      { key: 'payout-batches', href: routes.payoutBatches, label: 'Batches', icon: Layers, permission: P.payoutRead },
      { key: 'discrepancies', href: routes.discrepancies, label: 'Discrepancies', icon: Scale, permission: P.discrepancyManage },
      { key: 'fee-rules', href: routes.feeRules, label: 'Fee rules', icon: Percent, permission: P.feeRuleManage },
      { key: 'integrations', href: routes.integrations, label: 'Integrations', icon: PlugZap, permission: P.integrationManage },
    ],
  },
  {
    key: 'monetization',
    label: 'Monetization',
    items: [
      { key: 'money-revenue', href: routes.revenue, label: 'Revenue', icon: TrendingUp, permission: P.billingRead },
      { key: 'money-plans', href: routes.plans, label: 'Plans', icon: Package, permission: P.feeRuleManage },
      { key: 'money-packs', href: routes.gemPacks, label: 'Gem packs', icon: Gem, permission: P.feeRuleManage },
      { key: 'money-coupons', href: routes.coupons, label: 'Coupons', icon: TicketPercent, permission: P.feeRuleManage },
      { key: 'money-boosts', href: routes.boostInventory, label: 'Boost inventory', icon: Rocket, permission: P.feeRuleManage },
      { key: 'money-orders', href: routes.storeOrders, label: 'Orders', icon: ReceiptText, permission: P.billingRead },
    ],
  },
  {
    key: 'growth',
    label: 'Growth',
    items: [
      { key: 'growth-push', href: routes.growthPush, label: 'Push', icon: BellRing, permission: P.billingRead },
      { key: 'growth-sponsored', href: routes.growthSponsored, label: 'Sponsored', icon: Megaphone, permission: P.feeRuleManage },
      { key: 'growth-festive', href: routes.growthFestive, label: 'Festive', icon: PartyPopper, permission: P.feeRuleManage },
      { key: 'growth-referrals', href: routes.growthReferrals, label: 'Referral prizes', icon: Gift, permission: P.feeRuleManage },
    ],
  },
  {
    key: 'safety',
    label: 'Trust & privacy',
    items: [
      { key: 'moderation', href: routes.moderation, label: 'Moderation', icon: ShieldAlert, permission: P.moderationManage, badgeKey: 'moderationQueue' },
      { key: 'trust-reports', href: routes.trustReports, label: 'User reports', icon: Flag, permission: P.moderationManage },
      { key: 'trust-reviews', href: routes.trustReviews, label: 'Reviews', icon: Star, permission: P.moderationManage },
      { key: 'trust-enforcement', href: routes.enforcement, label: 'Enforcement', icon: Ban, permission: P.moderationManage },
      { key: 'trust-pages', href: routes.masterPages, label: 'Master pages', icon: Crown, permission: P.brandRead },
      { key: 'trust-branches', href: routes.branchRequests, label: 'Branch requests', icon: GitBranch, permission: P.brandVerify },
      { key: 'trust-verification', href: routes.verification, label: 'Verification', icon: BadgeCheck, permission: P.brandVerify },
      { key: 'trust-verifications', href: routes.trustVerifications, label: 'Business KYB', icon: FileLock, permission: P.brandVerify },
      { key: 'trust-audience', href: routes.trustAudience, label: 'Audience quality', icon: ShieldAlert, permission: P.creatorRead },
      { key: 'trust-escrow', href: routes.trustEscrow, label: 'Escrow', icon: ShieldCheck, permission: P.applicationDecide },
      { key: 'audit', href: routes.audit, label: 'Audit log', icon: ScrollText, permission: P.auditRead },
      { key: 'dsr', href: routes.dsr, label: 'DSR queue', icon: FileLock, permission: P.dsrManage, badgeKey: 'openDsr' },
      { key: 'incidents', href: routes.incidents, label: 'Incidents', icon: Siren, permission: P.dsrManage, badgeKey: 'openIncidents' },
    ],
  },
  {
    key: 'access',
    label: 'Access',
    items: [
      { key: 'roles', href: routes.roles, label: 'Roles', icon: KeyRound, permission: P.roleManage },
      { key: 'staff', href: routes.staff, label: 'Staff', icon: UserCog, permission: P.staffManage },
      { key: 'settings', href: routes.settings, label: 'Settings', icon: Settings },
    ],
  },
];

export function activeNavKey(pathname: string | null): string | null {
  const parts = (pathname ?? '/').replace(/^\/admin(?=\/|$)/, '').split('/').filter(Boolean);
  const [a, b] = parts;
  if (a === 'payouts' && b === 'batches') return 'payout-batches';
  if (a === 'payouts' && b === 'discrepancies') return 'discrepancies';
  if (a === 'trust') return `trust-${b ?? 'reports'}`;
  if (a === 'monetization') return `money-${b ?? 'revenue'}`;
  if (a === 'growth') return `growth-${b ?? 'push'}`;
  if (a === 'privacy') return b === 'incidents' ? 'incidents' : 'dsr';
  return a ?? 'overview';
}
