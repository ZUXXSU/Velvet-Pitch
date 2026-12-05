export const routes = {
  home: '/',
  login: '/login/',
  signup: '/signup/',
  verifyOtp: '/verify-otp/',
  mfa: '/mfa/',
  forgot: '/forgot/',
  reset: '/reset/',
  inviteAccept: '/invite/accept/',
  welcome: '/welcome/',
  space: '/space/',
  dashboard: '/dashboard/',
  creator: {
    home: '/creator/',
    campaign: (id: string) => `/creator/campaign/?id=${encodeURIComponent(id)}`,
    applications: '/creator/applications/',
    application: (id: string) => `/creator/applications/view/?id=${encodeURIComponent(id)}`,
    analytics: '/creator/analytics/',
    payouts: '/creator/payouts/',
    rateCard: '/creator/rate-card/',
    mediaKit: '/creator/media-kit/',
    calendar: '/creator/calendar/',
    earnings: '/creator/earnings/',
    linkInBio: '/creator/link-in-bio/',
    portfolio: '/creator/portfolio/',
    socials: '/creator/socials/',
    hashtags: '/creator/hashtags/',
    notifications: '/creator/notifications/',
    profile: '/creator/profile/',
    settings: '/creator/settings/',
    following: '/creator/following/',
    plans: '/creator/plans/',
    gems: '/creator/gems/',
    boosts: '/creator/boosts/',
    referrals: '/creator/referrals/',
    rewards: '/creator/rewards/',
    leaderboard: '/creator/leaderboard/',
    credits: '/creator/credits/',
    myReports: '/creator/my-reports/',
    kyc: '/creator/kyc/',
    invoices: '/creator/invoices/',
    store: '/creator/store/',
    accountStatus: '/creator/account-status/',
    appearance: '/creator/appearance/',
    search: (q?: string) => (q ? `/creator/search/?q=${encodeURIComponent(q)}` : '/creator/search/'),
    messages: '/creator/messages/',
    thread: (id: string) => `/creator/messages/thread/?id=${encodeURIComponent(id)}`,
    drafts: (id: string) => `/creator/applications/drafts/?id=${encodeURIComponent(id)}`,
    savedSearches: '/creator/saved-searches/',
    showcase: '/creator/showcase/',
    notificationSettings: '/creator/settings/notifications/',
    sponsored: '/creator/sponsored/',
    referralLeaderboard: '/creator/referrals/leaderboard/',
    protection: '/creator/payments/protection/',
    protectionDetail: (id: string) => `/creator/payments/protection/detail/?id=${encodeURIComponent(id)}`,
  },
  campaigns: '/campaigns/',
  newCampaign: '/campaigns/new/',
  campaign: (id: string, tab?: 'overview' | 'applicants' | 'posts') =>
    `/campaigns/view/?id=${encodeURIComponent(id)}${tab && tab !== 'overview' ? `&tab=${tab}` : ''}`,
  applicants: '/applicants/',
  applicant: (id: string) => `/applicants/view/?id=${encodeURIComponent(id)}`,
  applicantDrafts: (id: string) => `/applicants/drafts/?id=${encodeURIComponent(id)}`,
  messages: '/messages/',
  thread: (id: string) => `/messages/thread/?id=${encodeURIComponent(id)}`,
  campaignBoard: (id: string) => `/campaigns/board/?id=${encodeURIComponent(id)}`,
  reports: '/reports/',
  roi: '/roi/',
  campaignRoi: (id: string) => `/roi/campaign/?id=${encodeURIComponent(id)}`,
  templates: '/campaigns/templates/',
  agency: '/agency/',
  agencyAccess: '/team/agency/',
  team: '/team/',
  billing: '/billing/',
  settings: '/settings/',
  notifications: '/notifications/',
  feed: '/feed/',
  pricing: '/pricing/',
  plans: '/plans/',
  gems: '/gems/',
  boosts: '/boosts/',
  referrals: '/referrals/',
  referralLeaderboard: '/referrals/leaderboard/',
  trustVerify: '/trust/verify/',
  protection: '/payments/protection/',
  protectionDetail: (id: string) => `/payments/protection/detail/?id=${encodeURIComponent(id)}`,
  notificationSettings: '/settings/notifications/',
  sponsored: '/sponsored/',
  rewards: '/rewards/',
  leaderboard: '/leaderboard/',
  myReports: '/my-reports/',
  search: (q?: string) => (q ? `/search/?q=${encodeURIComponent(q)}` : '/search/'),
  publicPage: (slug: string, tab?: 'about' | 'managed') =>
    `/p/?slug=${encodeURIComponent(slug)}${tab ? `&tab=${tab}` : ''}`,
  myPages: '/pages/',
  newPage: '/pages/new/',
  editPage: (id: string) => `/pages/edit/?id=${encodeURIComponent(id)}`,
  pageAnalytics: (id: string) => `/pages/analytics/?id=${encodeURIComponent(id)}`,
  creatorPublic: (handle: string) => `/c/?handle=${encodeURIComponent(handle.replace(/^@/, ''))}`,
  mediaKitPublic: (token: string) => `/mk/?t=${encodeURIComponent(token)}`,
  trending: (city?: string) => (city ? `/trending/?city=${encodeURIComponent(city)}` : '/trending/'),
  store: '/store/',
  accountStatus: '/account-status/',
  appearance: '/appearance/',
  findCreators: '/creators/',
  savedSearches: '/saved-searches/',
  showcase: '/showcase/',
  post: (id: string) => `/posts/?id=${encodeURIComponent(id)}`,
} as const;

export function creatorDeepLink(deepLink?: string | null): string | null {
  if (!deepLink) return null;
  const path = deepLink.replace(/^[a-z]+:\/\/[^/]*/i, '').replace(/^\/+/, '/');
  if (path.startsWith('/posts')) return path;
  const m = /^\/(campaigns|applications|payouts|invoices|portfolio|socials)(?:\/([^/?#]+))?/.exec(path);
  if (!m) return null;
  const [, kind, id] = m;
  if (kind === 'campaigns') return id ? routes.creator.campaign(id) : routes.creator.home;
  if (kind === 'applications') return id ? routes.creator.application(id) : routes.creator.applications;
  if (kind === 'portfolio') return routes.creator.portfolio;
  if (kind === 'socials') return routes.creator.socials;
  return routes.creator.payouts;
}

export function deepLinkToRoute(deepLink?: string | null): string | null {
  if (!deepLink) return null;
  const path = deepLink.replace(/^[a-z]+:\/\/[^/]*/i, '').replace(/^\/+/, '/');
  const m = /^\/(campaigns|applications|applicants|invoices|billing|reports|team)(?:\/([^/?#]+))?/.exec(path);
  if (!m) return path.startsWith('/') ? path : null;
  const [, kind, id] = m;
  switch (kind) {
    case 'campaigns':
      return id ? routes.campaign(id) : routes.campaigns;
    case 'applications':
    case 'applicants':
      return id ? routes.applicant(id) : routes.applicants;
    case 'invoices':
    case 'billing':
      return routes.billing;
    case 'reports':
      return routes.reports;
    case 'team':
      return routes.team;
    default:
      return null;
  }
}
