# Velvet Pitch — Build Contract (single source of truth for all agents)

Read with `docs/PLAN.md` and `docs/research/*.md`. Do not deviate from names here; if something is missing, add it **inside your own owned area** and note it in `docs/NOTES-<area>.md`.

## 0. Global conventions
- Monorepo root: `/Volumes/KRYPTIX/test2/Velvet Pitch`. pnpm workspaces: `backend`, `frontend/apps/*`, `frontend/packages/*`, `packages/*`, `tools/*`.
- Package names: `@velvet/shared`, `@velvet/backend`, `@velvet/brand-web`, `@velvet/admin-web`, `@velvet/ui`, `@velvet/theme`, `@velvet/api-client`, `@velvet/web-auth`, `@velvet/velvet-cli`.
- API base: `/v1`. JSON camelCase. IDs: uuid strings. Timestamps: ISO-8601 UTC. Dates: `YYYY-MM-DD`.
- **Money: integer paise**, field suffix `Paise` (e.g. `budgetPaise`). Clients format with Indian grouping (`₹12,34,567`).
- Lists: `{ "data": [...], "meta": { "page": 1, "pageSize": 20, "total": 134 } }`. Query: `page`, `pageSize` (max 100), `sort` (`field` or `-field`).
- Errors: HTTP status + `{ "error": { "code": "INSUFFICIENT_CREDITS", "message": "...", "details": {} } }`.
- Auth: `Authorization: Bearer <accessToken>`. Access JWT 15 min (EdDSA), refresh opaque rotating 30 d.
- Async jobs (PDF/export): `POST` returns `{ "jobId" }`; poll `GET /v1/jobs/:id` → `{ id, status: queued|running|done|failed, resultUrl?, error? }`.
- Uploads: `POST /v1/uploads/presign {purpose, contentType, sizeBytes}` → `{ uploadUrl, method, headers, key, expiresAt }`; client PUTs file; then pass `key` to the owning endpoint. `purpose`: `avatar|brand_logo|campaign_cover|portfolio_cover|kyc_document|content_proof`.
- Env var contract: `docs/PLAN.md` §6 (exact keys). `CLOUD_PROVIDER=aws|azure|gcp|local`.
- **Creator contact (email/phone/whatsapp) must never appear in any `/v1/brand/*` response or brand-visible DTO.**
- Credits: free monthly allowance (default 100/month, reset 1st IST). **CHANGE (2026-11-27):** creators may also buy credit packs (see §19.8); bought credits never expire and are spent after the monthly free ones. Creator monetization = payout commission (`fee_rules` scope `creator_payout`).

## 1. Enums (packages/shared/src/enums.ts — exact string values)
```
UserKind: creator | brand_member | admin
CreatorTier: nano | micro | macro | mega | celebrity
CampaignType: paid | barter
ContentType: reel | post | video | story | mixed
CampaignStatus: draft | pending_review | live | paused | completed | cancelled
ApplicationStatus: applied | under_review | shortlisted | rejected | content_submitted | live | completed | withdrawn
PayoutStatus: queued | processing | paid | failed | reversed | on_hold
InvoiceStatus: draft | pending | paid | void
KycDocType: pan | aadhaar | bank_account | cancelled_cheque | gst
KycStatus: not_started | pending | verified | rejected | skipped
SocialPlatform: instagram | youtube
NotificationType: shortlisted | rejected | payout | credits | new_campaign | reminder | applicant | invoice | report | kyc | system
BrandRole: owner | campaign_manager | analyst | finance
AdminRole (seed keys): super_admin | brand_onboarding | creator_onboarding | campaign_support | creator_support | creator_approval | execution | finance | compliance
CreditReason: monthly_free | application_spend | refund | admin_adjust | bonus
OtpChannel: whatsapp | sms | email
ExportFormat: xlsx | csv | pdf
```
Permission keys (packages/shared/src/permissions.ts), format `<resource>.<action>`: `creator.read, creator.read_contact, creator.update, creator.export, brand.read, brand.create, brand.update, brand.verify, campaign.read, campaign.create, campaign.update, campaign.publish, campaign_request.manage, application.read, application.decide, application.execute, kyc.read, kyc.view_document, kyc.decide, payout.read, payout.batch, payout.release, invoice.read, invoice.manage, discrepancy.manage, fee_rule.manage, role.manage, staff.manage, audit.read, moderation.manage, trust.override, dsr.manage, report.read, team.manage, billing.read`.

## 2. Core DTOs (field names are binding)
```ts
Me { id, kind, name, avatarUrl?, creatorId?, brandId?, brandRole?, adminRoles: string[], permissions: string[], onboardingStage?: 'signup'|'profile'|'complete' }
AuthTokens { accessToken, refreshToken, expiresIn, user: Me, isNewUser: boolean }
OtpSent { otpId, maskedTarget, channel, resendAfterSec, expiresInSec }

Lookups { categories:[{key,label,emoji}], tiers:[{key,label,minFollowers,maxFollowers?}], languages:[{code,label}], cities:[{id,name,state,tier}] }

BrandSummary { id, name, logoUrl?, coverUrl?, category, city, verified, rating? }
Campaign { id, brand: BrandSummary, title, coverUrl?, type, contentType, budgetPaise?, productValuePaise?,
  deliverables: string[], slots, slotsFilled, applicantsCount, deadline, guidelines,
  criteria: { category?, tiers: CreatorTier[], languages: string[], locations: string[], minEngagement?, minFollowers? },
  status, creditCost, createdAt, publishedAt?, hasApplied?: boolean /* creator view */ }

CreatorPublic /* brand-safe */ { id, name, handle, avatarUrl?, coverUrl?, category, tier, city, state?, languages: string[],
  followers, engagementRate, avgViews, trustScore, trustBand: 'excellent'|'good'|'review'|'high_risk'|'unverified', premium, yearsExperience,
  portfolio?: PortfolioItem[] }
CreatorProfile /* self */ = CreatorPublic & { bio?, ratePaise?, email, whatsapp, socials: SocialAccount[], kycStatus: KycStatus }
CreatorAdmin = CreatorProfile & { contactRevealed: boolean, flags: string[], collabs: number, createdAt }
SocialAccount { platform, username, connected: boolean, status: 'active'|'reauth_required'|'disconnected', followers?, lastSyncedAt? }
PortfolioItem { id, brandName, title, type: ContentType, coverUrl?, link, views?, likes?, position }

Application { id, campaign: Campaign(summary: id,title,coverUrl,type,brand,deadline), creator?: CreatorPublic /* brand/admin */,
  status, appliedAt, note?, creditCost, reason?, liveLink?, metrics?: PostMetrics,
  timeline: [{ event, at, actor? }], payout?: { amountPaise, status, expectedAt?, paidAt?, utr? } }
PostMetrics { views, likes, comments, shares?, saves?, reach?, engagementRate, capturedAt, daily?: [{date, views}] }

Credits { balance, monthlyFree, usedThisMonth, resetsOn, history: [{ id, delta, reason, label, at }] }
CreatorDashboard { lifetimeCampaigns, totalRevenuePaise, timeSavedHours, trustScore, monthlyEarnings:[{month, valuePaise}], activity:[{text, at}] }
Payouts { summary:{lifetimeEarningsPaise, pendingPaise, thisMonthPaise, avgCycleDays}, upcoming: Payout[], history: Payout[] }
Payout { id, campaignId, campaignTitle, grossPaise, commissionPaise, tdsPaise, netPaise, status, expectedAt?, paidAt?, utr? }
Invoice { id, number, brandName, campaignId?, issuedAt, amountPaise, gstPaise, totalPaise, status, pdfUrl? }
Hashtags { yourTop:[{tag, posts, avgViews, lift, lowEvidence}], competitors:[{tag, creators, avgViews, lift}], trending:[{tag, growth, region}] }
KycOverview { overallStatus, docs:[{ type, status, last4?, rejectReason?, updatedAt? }], payoutAccount?: { holderName, accountLast4, ifsc, verified } }
Notification { id, type, title, body, deepLink?, read, at }
BrandDashboard { kpis:{liveCampaigns,totalApplicants,activeCreators,totalReach,totalEngagement,spendMtdPaise}, weeklyReach:[{day,value}] }
CampaignReport { campaignId, title, reach, engagement, ctr, posts, cpePaise }
TeamMember { id, userId, name, email, role: BrandRole, avatarUrl?, lastActiveAt? }   // brand's OWN staff emails are fine
TeamInvite { id, email, role, sentAt, expiresAt }
DelegationRules { delegateToVelvet: boolean, autoApprove: boolean, minEngagement?, minFollowers?, minTrustScore? }
TrustBreakdown { score, band, confidence, components:[{key,label,score,weight,peerMedian,value,reason}], caps:[string], computedAt }
```

## 3. Endpoints (all under /v1)
**Auth / me**: `POST auth/otp/send {channel, identifier, purpose:'login'|'signup'}`→OtpSent · `POST auth/otp/verify {otpId, code}`→AuthTokens · `POST auth/creator/signup {name, instagram, youtube?, email, whatsapp, yearsExperience}`→OtpSent · `POST auth/brand/signup {companyName, gstin, workEmail, phone, password}`→OtpSent · `POST auth/login {email,password}`→AuthTokens | `{mfaRequired:true, mfaToken}` · `POST auth/google {idToken}` · `POST auth/mfa/verify {mfaToken, code}` · `POST auth/refresh {refreshToken}` · `POST auth/logout` · `POST auth/password/forgot|reset|change` · `GET me` · `POST me/devices {token, platform}` · `GET meta/lookups` · `POST uploads/presign` · `GET jobs/:id` · `GET notifications` · `PATCH notifications/:id/read` · `POST notifications/read-all`.

**Creator** (`creator/*`, role creator): `GET|PATCH creator/profile` · `GET creator/socials` · `POST creator/socials/:platform/connect`→{authUrl} · `DELETE creator/socials/:platform` · `GET social/:platform/callback` · `GET creator/kyc` · `PUT creator/kyc/pan {pan,nameOnPan}` · `POST creator/kyc/aadhaar/digilocker`→{redirectUrl} · `PUT creator/kyc/documents/:type {key}` · `PUT creator/kyc/bank {holderName, accountNumber, ifsc}` · `PUT creator/kyc/gst {gstin}|{skip:true}` · `POST creator/kyc/submit` · `GET campaigns?q&type&category&tier&budgetMin&budgetMax&page` (live, creator-eligible) · `GET campaigns/:id` · `POST campaigns/:id/apply {note?}`→{application, creditsCharged, balanceAfter} (402 `INSUFFICIENT_CREDITS`, 409 `ALREADY_APPLIED`) · `GET creator/applications?status` · `GET creator/applications/:id` · `POST creator/applications/:id/withdraw` · `POST creator/applications/:id/submissions {url, caption?}` · `GET creator/applications/:id/metrics` · `GET creator/dashboard` · `GET creator/payouts` · `GET creator/credits` · `GET|POST creator/invoices` · `POST creator/invoices/:id/pdf`→{jobId} · `POST creator/rate-cards {brandName, deliverables, ratePaise}`→{jobId} · `GET|POST creator/portfolio` · `PATCH|DELETE creator/portfolio/:id` · `GET portfolio-templates` · `POST creator/portfolio/export {templateId, itemIds}`→{jobId} · `GET creator/hashtags` · `GET|PUT creator/settings` · `GET|POST|DELETE creator/blocked-brands[/:brandId]`.

**Brand** (`brand/*`, brand_member; scoped to own brand; role-gated): `GET|PATCH brand/profile` · `GET brand/campaigns?status` · `POST brand/campaigns` · `GET|PATCH brand/campaigns/:id` · `POST brand/campaigns/:id/{publish|pause|resume|close}` · `GET|PUT brand/campaigns/:id/delegation` · `GET brand/campaigns/:id/posts` · `POST brand/campaign-requests {brief}` · `GET brand/applications?campaignId&status` · `GET brand/applications/:id` · `POST brand/applications/:id/{approve|shortlist|reject} {reason?}` · `POST brand/applications/bulk {ids, action}` · `GET brand/reports/dashboard?range=7d|30d|90d|all` · `GET brand/reports/campaigns` · `POST exports {scope:'brand_campaign'|'brand_applicants'|'admin_creators'|'admin_campaigns'|'admin_payouts', format, range?, fields[], filters?}`→{jobId} · `GET brand/team` · `POST brand/team/invites [{email, role}]` · `POST brand/team/invites/:id/resend` · `DELETE brand/team/invites/:id` · `PATCH|DELETE brand/team/:memberId` · `POST brand/invites/accept {token}` · `GET brand/billing/summary` · `GET brand/invoices` · `POST brand/invoices/:id/pay`→{razorpayOrderId, keyId, amountPaise} · `POST brand/payments/verify {razorpayOrderId, razorpayPaymentId, razorpaySignature}` · `GET|PUT brand/settings` · `GET|POST|DELETE brand/blocked-creators[/:creatorId]`.

**Admin** (`admin/*`, admin + permission): `GET admin/overview` · `GET admin/creators?q&tier[]&language[]&state&city&cityTier[]&category[]&minEngagement&maxEngagement&minAvgViews&maxAvgViews&rateMin&rateMax&minTrust&premium&kycStatus&page&pageSize&sort` · `GET|PATCH admin/creators/:id` · `POST admin/creators/:id/reveal-contact {reasonCode}` · `GET admin/creators/:id/trust` · `POST admin/creators/:id/trust/override {score, reason}` · `GET|POST admin/brands` · `GET|PATCH admin/brands/:id` · `POST admin/brands/:id/verify` · `GET|POST admin/campaigns` (POST takes brandId) · `GET|PATCH admin/campaigns/:id` · `GET admin/campaign-requests` · `PATCH admin/campaign-requests/:id {status, campaignId?}` · `GET admin/approvals` · `POST admin/applications/:id/{approve|shortlist|reject}` · `GET admin/execution?stage` · `PATCH admin/applications/:id/stage {status, note?}` · `GET admin/kyc?status` · `GET admin/kyc/:creatorId` · `POST admin/kyc/:creatorId/documents/:type/view-url` (step-up) · `POST admin/kyc/:creatorId/{approve|reject} {reason?}` · `GET admin/payouts?status` · `GET|POST admin/payout-batches` · `POST admin/payout-batches/:id/release` · `GET|POST admin/discrepancies` · `POST admin/discrepancies/:id/resolve {creatorRatePaise, declaredRatePaise}` · `GET|PUT admin/fee-rules` · `GET admin/permissions` · `GET|POST admin/roles` · `PATCH|DELETE admin/roles/:id` · `GET|POST admin/staff` · `PATCH admin/staff/:id {roleIds}` · `GET admin/audit?entityType&entityId&actorId&from&to` · `GET admin/moderation` · `POST admin/moderation/:id/resolve {action:'allow'|'mask'|'strike'}` · `GET admin/dsr` · `POST admin/dsr/:id/complete` · `GET admin/reports/overview`.

**Privacy**: `GET privacy/notice` · `POST privacy/consents {purposeKeys[]}` · `DELETE privacy/consents/:purposeKey` · `POST privacy/requests {type:'access'|'correction'|'erasure'|'grievance', details}` · `GET privacy/requests`.

**Webhooks**: `POST webhooks/razorpay` · `POST webhooks/razorpayx` · `POST webhooks/meta/deauthorize` · `POST webhooks/meta/data-deletion` · `POST webhooks/kyc/:provider`.

## 4. Static images (defaults) — ids, paths, aspect ratios
Flutter: `velvet_pitch_app/assets/images/<path>` · Web: `frontend/apps/brand/public/images/<path>` and `frontend/apps/admin/public/images/<path>` (same relative paths). Format PNG placeholders now; user replaces with generated art (prompts in `docs/IMAGES.md`). Dart constants: `velvet_pitch_app/lib/shared/assets/app_images.dart` (`AppImages.<camelId>`). TS constants: `frontend/packages/ui/src/images.ts` (`images.<camelId>` → `/images/<path>`).

| id | path | ratio / px |
|---|---|---|
| logoMark | brand/logo_mark.png | 1:1 · 1024×1024 |
| logoWordmark | brand/logo_wordmark.png | 4:1 · 1600×400 |
| splashBg | brand/splash_bg.png | 9:19.5 · 1290×2796 |
| ogImage | brand/og_image.png | 1.91:1 · 1200×630 |
| onboardCreator1..3 | onboarding/creator_1..3.png | 4:5 · 1080×1350 |
| onboardBrand1..3 | onboarding/brand_1..3.png | 4:5 · 1080×1350 |
| roleCreator | onboarding/role_creator.png | 3:2 · 1200×800 |
| roleBrand | onboarding/role_brand.png | 3:2 · 1200×800 |
| authCreatorHero | auth/creator_hero.png | 4:3 · 1600×1200 |
| authBrandHero | auth/brand_hero.png | 4:3 · 1600×1200 |
| webAuthPanel | auth/web_auth_panel.png | 3:4 · 1200×1600 |
| adminLoginBg | auth/admin_login_bg.png | 16:9 · 1920×1080 |
| webLandingHero | marketing/landing_hero.png | 16:9 · 1920×1080 |
| emptyCampaigns, emptyApplications, emptyApplicants, emptyNotifications, emptyPayouts, emptyInvoices, emptyPortfolio, emptySearch, errorGeneric, offline | empty/<snake_id>.png | 1:1 · 800×800 |
| kycShield | illustrations/kyc_shield.png | 1:1 · 800×800 |
| payoutSuccess | illustrations/payout_success.png | 1:1 · 800×800 |
| applySuccess | illustrations/apply_success.png | 1:1 · 800×800 |
| creditsCoins | illustrations/credits_coins.png | 1:1 · 800×800 |
| socialConnect | illustrations/social_connect.png | 1:1 · 800×800 |
| hashtagIntel | illustrations/hashtag_intel.png | 1:1 · 800×800 |
| avatarCreatorDefault | defaults/avatar_creator.png | 1:1 · 512×512 |
| avatarBrandDefault | defaults/logo_brand.png | 1:1 · 512×512 |
| coverCreatorDefault | defaults/cover_creator.png | 3:1 · 1500×500 |
| coverCategory<Cat> (fashion, beauty, tech, food, fitness, travel, gaming, finance, parenting, automotive, lifestyle, education) | covers/<category>.png | 16:9 · 1600×900 |
| templateMinimal, templateBold, templateEditorial, templateGrid, templateSplit | templates/<name>.png | 3:4 · 900×1200 |

Rule for clients: any null/failed network image → fall back to the matching default (`coverCategory<campaign.category>`, `avatarCreatorDefault`, `avatarBrandDefault`).

## 5. Ownership map (who may write where)
| Agent | Owns |
|---|---|
| backend-core | root `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `.gitignore`, `.editorconfig`, `docker-compose.yml`, `.env.example`, `packages/shared/**`, `backend/**` except `backend/src/modules/{marketplace,money,intel,admin,privacy}/**` and `backend/prisma/schema/{marketplace,money,intel,admin,privacy}.prisma` (core creates these files as stubs only) |
| infra | `infra/**`, `tools/velvet-cli/**`, `.github/**`, `docs/SETUP.md`, `docs/RUNBOOK.md` |
| web-brand | `frontend/packages/**`, `frontend/apps/brand/**` (except `public/images/**`) |
| flutter | `velvet_pitch_app/**` except `assets/images/**` and `lib/shared/assets/app_images.dart` |
| images | `docs/IMAGES.md`, `velvet_pitch_app/assets/images/**`, `velvet_pitch_app/lib/shared/assets/app_images.dart`, `frontend/apps/*/public/images/**`, `frontend/packages/ui/src/images.ts`, `tools/images/**` |
| batch 2 backend modules | `backend/src/modules/<group>/**` + `backend/prisma/schema/<group>.prisma` + `backend/src/modules/<group>/<group>.module.ts` |
| web-admin (batch 2) | `frontend/apps/admin/**` (except public/images) |

Backend module registration: `backend/src/app.module.ts` imports `MarketplaceModule, MoneyModule, IntelModule, AdminModule, PrivacyModule` from `src/modules/<group>/<group>.module.ts` (core creates empty stubs). Groups:
- **marketplace**: creators, brands, team, campaigns, campaign-requests, delegation, applications, submissions, credits, portfolio, notifications, moderation (contact detector), lookups, uploads, settings, blocked lists.
- **money**: payments (Razorpay), payouts (RazorpayX), payout accounts, invoices (GST), fee rules, discrepancies/penalties, kyc (vendor adapter), documents (PDF: invoice, rate card, portfolio), exports (xlsx/csv), webhooks.
- **intel**: social connect (IG/YT OAuth), token refresh, tracked posts + polling, metric snapshots, trust score, hashtags, brand/creator reports & dashboards.
- **admin**: all `admin/*` controllers not covered by other groups' services (reuse services via exported providers), RBAC role editor, staff, audit query, overview.
- **privacy**: DPDP consents, notices, DSR, retention sweep, guardian consent, incidents.

## 6. Design system — "Blush" (SUPERSEDED by §14 "Velvet") (DEFAULT theme everywhere: Flutter, brand web, admin web, images)
Reference: soft social-app UI — rose→lavender gradient canvas, frosted white cards with very large radii, everything pill-shaped, black ink pill CTAs with a white circular icon chip on the right, floating dark pill bottom nav with circular items (active = white circle + black icon), circular translucent icon buttons, segmented pill tabs, black count badges, red "Live" pill, green online dot.

### Tokens (exact)
| token | light | dark |
|---|---|---|
| bgGradient (top→mid→bottom, vertical) | #F0A8BF → #F7D5E0 (45%) → #ECE6FA | #2A1422 → #1A1220 (45%) → #16142A |
| bgGlow (radial, top-left) | #F48FB1 @35% | #E46C93 @22% |
| surface (card, frosted) | #FFFFFF @78% (solid fallback #FDF6F9) | #221C27 @82% (solid #221C27) |
| surfaceSolid | #FFFFFF | #2A2330 |
| surfaceMuted (icon btn, inactive pill, input) | #FFFFFF @60% (solid #F8EEF3) | #2C2531 |
| chip (soft pink pill) | #F3C6D4 | #4A2A3A |
| onSurface | #121014 | #F7F2F5 |
| onSurfaceVariant | #6E6670 | #B3A8B2 |
| outline | #EADDE4 | #3A3040 |
| primary (ink pill CTA) | #0F0F12 | #FFFFFF |
| onPrimary | #FFFFFF | #0F0F12 |
| accent (rose) | #E46C93 | #F08AAE |
| accentSoft | #F7D0DD | #4A2A3A |
| secondary (lavender) | #A99BE6 | #B9ADF2 |
| live / danger | #F0443A | #FF5A4F |
| success (online) | #22C55E | #34D399 |
| warning | #F59E0B | #FBBF24 |
| info | #3B82F6 | #60A5FA |
| barter (violet) | #7C3AED | #A78BFA |
| navBg (floating pill) | #141416 | #F7F2F5 |
| navItem (circle) | #2A2A2E | #E6DDE4 |
| navIcon | #FFFFFF | #1A1418 |
| navActiveBg / navActiveIcon | #FFFFFF / #0F0F12 | #0F0F12 / #FFFFFF |
| badge (count) | #0F0F12 bg, #FFFFFF text | #FFFFFF bg, #0F0F12 text |
| shadowSoft | 0 12px 32px rgba(214,120,160,.18) | 0 12px 32px rgba(0,0,0,.45) |

Radii: `cardXl 32` (sheets/feature cards), `card 28`, `media 24` (images inside cards), `input 28`, `pill 999`, `iconBtn` = circle. Sizes: icon button 52 (Flutter dp / web px), primary CTA height 60 with trailing 48 circle chip, input height 60, bottom nav pill height 76 with 56 circles, gap 8. Card padding 20. Screen padding 20. Glass: backdrop blur 24 on cards/nav/app bars.

Typography: **Figtree** (Google Fonts) everywhere. Display 40/44 w600 (one accent word in *italic*), H1 28/34 w600, H2 22/28 w600, Title 18/24 w600, Body 15/22 w400, BodyStrong 15 w500, Label 13 w500, Caption 12/16 w400. Numbers tabular. Keep the other existing Flutter fonts as optional variants only.

Components (both platforms, same names):
- `GradientScaffold` / `<GradientShell>`: full-bleed bgGradient + bgGlow; content sits on it.
- `GlassCard`: surface + blur + radius 28 + shadowSoft, 20 padding.
- `CircleIconButton`: 52 circle, surfaceMuted, 22 icon; variant `ink` (primary bg).
- `PillButton` primary: ink pill, label left, trailing white 48 circle with icon (e.g. arrow/Google/phone). Secondary: surfaceSolid pill, onSurface text, trailing muted circle.
- `PillInput`: surfaceSolid pill 60 high, trailing circle action.
- `SegmentedPills`: track surfaceMuted pill; active segment surfaceSolid with text onSurface w600; inactive onSurfaceVariant.
- `FilterChips`: active ink pill (onPrimary text); inactive chip color; trailing "+" circle chip.
- `CountBadge`: 20 circle badge colors. `LivePill`: live bg, white text. `StatPill`: surfaceSolid/60% pill with icon + count (likes/comments/saves/views on media).
- `FloatingPillNav`: navBg pill, centered, 16 from bottom, 4–5 circle items, active circle = navActiveBg. Replaces Material NavigationBar.
- `AvatarListTile`: 56 avatar, name Title, subtitle Caption variant, trailing time Caption + CountBadge / status dot (online success, offline danger).
- Media cards: image radius 24 inset inside GlassCard; overlay StatPills bottom; top-right pills (views + Live).
- Headers: circular back button left, centered H2 title, circular actions right (ink "+" for create).
Theme switching: system / light / dark toggle; persisted (Flutter shared_preferences `settings.themeMode`; web `next-themes` `class` on <html>, CSS vars under `:root` and `.dark`). Blush is the default `themeId`; old Flutter themes remain selectable in Theme Studio.

Image art direction (for prompts): soft pastel rose→lavender palette, airy daylight, gentle film grain, modern Indian creators/brands, editorial photography or soft 3D clay illustrations, lots of negative space, no text in images.

## 7. CHANGE (2026-11-24): frontend is served BY the backend (single deployable)
- Both web apps are **static exports** (Next.js `output: 'export'`, `trailingSlash: true`, `images.unoptimized: true`). No Next server, no route handlers, no BFF, no proxy.ts/middleware.
- Build pipeline (root `pnpm build`): build `frontend/apps/brand` → copy `out/` to `backend/build/web/brand/`; build `frontend/apps/admin` (basePath `/admin`) → copy to `backend/build/web/admin/`. Script: `tools/build-web.mjs`. Backend `pnpm build` depends on it (turbo).
- NestJS serves them with `@fastify/static`: `/admin/*` → `build/web/admin` (SPA fallback to `admin/index.html`, optional `ADMIN_HOSTS` env allow-list by Host header + `ADMIN_ALLOWED_CIDRS`); everything not under `/v1`, `/docs`, `/admin` → `build/web/brand` (fallback `index.html`, `404.html`). Long cache for `/_next/static/*`, no-cache for html. CSP + security headers set by backend.
- Dynamic routes: no `[id]` path segments that need runtime params. Use query params: `/campaigns/view/?id=…`, `/applicants/view/?id=…`, `/creators/view/?id=…`. No `[locale]` segment — next-intl client-side with locale from cookie/localStorage (en default, hi).
- **Web auth (same origin, no BFF):** web clients call `/v1/auth/*` with header `X-Client: web`; backend then sets cookies `__Host-velvet_at` (access, 15m) and `__Host-velvet_rt` (refresh, path `/v1/auth`, 30d), HttpOnly, Secure, SameSite=Lax, and omits tokens from body. JwtAuthGuard accepts Bearer OR cookie. Cookie-authenticated mutating requests require header `X-CSRF: 1` + same-origin `Origin` check. `POST /v1/auth/refresh` works from cookie. Mobile unchanged (Bearer + body tokens).
- api-client base URL in browser: `/v1` (same origin). Dev: Next dev server rewrites `/v1/*` → `http://localhost:${PORT}/v1/*` (next.config `rewrites` only in dev).
- Deployables are now **api + worker only**. `backend/Dockerfile.api` is multi-stage: builds shared + frontend exports + backend, copies `build/web`. Infra: remove brand-web/admin-web services; CDN/WAF fronts the api service; `web_url` = `admin_url` host may be same domain (`/admin`) or separate host mapped to same service.

## 8. Backend import paths (binding; backend-core creates, module agents import)
- `src/infra/prisma/prisma.service.ts` → `PrismaService` (full client w/ encryption ext) · `src/infra/prisma/brand-prisma.service.ts` → `BrandPrismaService` (contact fields omitted)
- `src/infra/crypto/crypto.service.ts` → `CryptoService { encrypt(plain): Promise<string>; decrypt(cipher): Promise<string>; blindIndex(value): string }`
- `src/infra/cloud/storage/storage.service.ts` → abstract `StorageService { presignPut({bucket:'public'|'private', key, contentType, maxBytes}); presignGet({bucket,key,ttlSec}); putObject(bucket,key,body,contentType); getObject(bucket,key): Promise<Buffer>; deleteObject(bucket,key); publicUrl(key) }`
- `src/infra/cloud/kms/kms.service.ts` → `KmsService` · `src/infra/cloud/mail/mail.service.ts` → `MailService { send({to, template, data, subject?}) }`
- `src/infra/push/push.service.ts` → `PushService`
- `src/infra/queue/queue.service.ts` → `QueueService { enqueue(queue: QueueName, name: string, data: object, opts?) }` · `src/infra/queue/job-registry.ts` → `JobRegistry { register(queue, name, handler:(data, job)=>Promise<unknown>) }` · `QueueName` type in `src/infra/queue/queues.ts`
- `src/common/types/auth-user.ts` → `AuthUser { userId, kind, sessionId, creatorId?, brandId?, brandRole?, adminRoles: string[], permissions: string[] }`
- Decorators `src/common/decorators/`: `public.decorator.ts (@Public)`, `current-user.decorator.ts (@CurrentUser)`, `permissions.decorator.ts (@RequirePermissions(...keys))`, `roles.decorator.ts (@Kinds('creator'|'brand_member'|'admin'))`, `step-up.decorator.ts (@RequireStepUp)`
- Guards `src/common/guards/`: `jwt-auth.guard.ts` (global), `kinds.guard.ts`, `permissions.guard.ts`, `step-up.guard.ts`
- `src/common/casl/ability.factory.ts` → `AbilityFactory.forUser(user)`; `src/common/pagination.ts` → `parsePage(query)`, `toPage(items,total,page,pageSize)`
- `src/common/zod.ts` → `ZodBody(schema)`/`ZodQuery(schema)` pipes; schemas from `@velvet/shared`
- `src/common/errors.ts` → `AppError(code, message, status, details?)`
- `src/modules/core/notifications/notification.service.ts` → `NotificationService.notify(userId, {type,title,body,deepLink?,channels?:('push'|'email')[]})`
- `src/modules/core/audit/audit.service.ts` → `AuditService.record({actorId, action, entityType, entityId, before?, after?, ip?})`
- `src/modules/core/jobs/jobs.service.ts` → `JobsService.create(type, ownerUserId, payload) → {jobId}`, `.complete(jobId, resultKey)`, `.fail(jobId, error)`
- `CoreModule` is `@Global()` and exports all of the above.

## 9. CHANGE (2026-11-24): dual payment providers — Razorpay + Cashfree, admin-switchable
- Providers: `razorpay` (PG + RazorpayX payouts) and `cashfree` (PG + Cashfree Payouts v2 + Secure ID KYC). Both fully integrated behind interfaces; nothing hardcoded to one.
- Capabilities (each independently configurable by admin at runtime): `brand_checkout`, `payment_links`, `virtual_accounts` (Razorpay Smart Collect / Cashfree Auto Collect), `refunds`, `payouts`, `bank_verification` (penny drop), `kyc_pan`, `kyc_gstin`, `kyc_digilocker`.
- Table `integration_settings` (money.prisma): `capability` PK, `enabled bool`, `primaryProvider`, `fallbackProvider?`, `mode: 'test'|'live'`, `config jsonb` (non-secret), `updatedBy`, `updatedAt`. Secrets stay in env/secret store: `RAZORPAY_KEY_ID RAZORPAY_KEY_SECRET RAZORPAY_WEBHOOK_SECRET RAZORPAYX_ACCOUNT_NO RAZORPAYX_KEY_ID RAZORPAYX_KEY_SECRET RAZORPAYX_WEBHOOK_SECRET CASHFREE_APP_ID CASHFREE_SECRET_KEY CASHFREE_WEBHOOK_SECRET CASHFREE_PAYOUT_CLIENT_ID CASHFREE_PAYOUT_CLIENT_SECRET CASHFREE_PAYOUT_PUBLIC_KEY CASHFREE_ENV (sandbox|production)`. A provider is selectable only if its credentials are present (health check).
- Routing: `ProviderRouter.for(capability)` → primary; on provider outage/5xx and when fallback set → fallback (payouts never auto-fallback mid-transfer; only for new transfers). Each payment/payout/kyc record stores `provider` + provider refs, so webhooks/reconciliation route to the right adapter even after a switch.
- Endpoints: `GET admin/integrations` → `[{capability, enabled, primaryProvider, fallbackProvider, mode, providers:[{key, configured, healthy, lastCheckedAt}]}]` · `PUT admin/integrations/:capability {enabled, primaryProvider, fallbackProvider?, mode}` (permission `integration.manage`, step-up, audited) · `POST admin/integrations/:capability/test` (health ping). Public: `GET payments/config` → `{ brandCheckout: { enabled, provider: 'razorpay'|'cashfree', keyId?: string, mode } }` (no secrets).
- Brand checkout: `POST brand/invoices/:id/pay` → `{ provider, orderId, amountPaise, currency, razorpay?: {keyId, orderId}, cashfree?: {paymentSessionId, mode} }` · `POST brand/payments/verify {provider, orderId, paymentId?, signature?}` (Cashfree verifies via order status API). Web loads Razorpay `checkout.js` OR Cashfree JS SDK v3 (`https://sdk.cashfree.com/js/v3/cashfree.js`) based on `provider`.
- Webhooks: `webhooks/razorpay`, `webhooks/razorpayx`, `webhooks/cashfree` (PG, signature `x-webhook-signature` HMAC-SHA256 base64 of timestamp+rawBody), `webhooks/cashfree-payouts`.
- New permission key: `integration.manage` (super_admin + finance by default).

## 10. CHANGE (2026-11-24): every third-party base URL overridable (local emulators)
All provider adapters MUST read base URLs from config (defaults = real production URLs) so local mocks / cloud emulators (floci etc.) can be swapped in:
Payments: `RAZORPAY_API_BASE` (https://api.razorpay.com), `RAZORPAY_CHECKOUT_URL` (https://checkout.razorpay.com/v1/checkout.js), `CASHFREE_PG_BASE`, `CASHFREE_PAYOUT_BASE`, `CASHFREE_VERIFICATION_BASE`, `CASHFREE_SDK_URL` ·
Social: `INSTAGRAM_OAUTH_BASE` (https://www.instagram.com), `INSTAGRAM_API_BASE` (https://api.instagram.com), `INSTAGRAM_GRAPH_BASE` (https://graph.instagram.com), `FACEBOOK_GRAPH_BASE` (https://graph.facebook.com), `GOOGLE_OAUTH_BASE` (https://accounts.google.com), `GOOGLE_TOKEN_URL`, `YOUTUBE_API_BASE` (https://www.googleapis.com/youtube/v3), `YOUTUBE_ANALYTICS_BASE` ·
Messaging/other: `MSG91_API_BASE`, `GUPSHUP_API_BASE`, `FCM_API_BASE`, `GOOGLE_OIDC_ISSUER` + `GOOGLE_JWKS_URL`, `KYC_API_BASE` ·
Cloud SDK endpoints: `AWS_ENDPOINT_URL` (+ per-service `S3_ENDPOINT`, `KMS_ENDPOINT`, `SES_ENDPOINT`), `S3_FORCE_PATH_STYLE`, `AZURE_STORAGE_CONNECTION_STRING`, `AZURE_KEYVAULT_URL`, `STORAGE_EMULATOR_HOST`, `GCP_KMS_ENDPOINT`.
Payments config endpoint (`GET payments/config`) returns the checkout script URL from config.

## 11. CHANGE (2026-11-24): `plugin/` — all third-party emulators isolated; main project is production-identical
- **Everything that imitates a third party lives ONLY in `plugin/`** (repo root): cloud emulator (floci + complements), payment emulators (Razorpay, RazorpayX, Cashfree PG/Payouts/Secure ID), social emulators (Instagram, Facebook Graph, YouTube, Google OAuth/OIDC), messaging (MSG91/Gupshup/WhatsApp), FCM, KYC vendors, email (Mailpit), local console UI, compose files, env overlays, local TLS CA + DNS gateway.
- **Main project (backend, frontend, Flutter, infra, packages) contains ZERO mock code, mock flags, mock branches or mock-only config keys.** No `INTEGRATIONS_MODE` (the key was removed; plugin supplies values only), no `if (mock)`, no fake providers inside `backend/`. Main code only knows real providers + real URL defaults. (Dev-only conveniences that are NOT third-party mimics — e.g. local KMS adapter for `CLOUD_PROVIDER=local`, console OTP logging — are removed in favour of the plugin emulators.)
- Config keys and their meaning are identical in every environment. The plugin provides values only:
  - **Overlay mode (default):** `plugin/env/local.env` sets the §10 base-URL keys + test credentials to plugin hosts. `docker compose -f docker-compose.yml -f plugin/compose.plugin.yml up`.
  - **Transparent mode (optional):** `plugin/gateway` (Caddy + CoreDNS + local CA) answers for real hostnames (api.razorpay.com, sandbox.cashfree.com, api.cashfree.com, graph.instagram.com, graph.facebook.com, www.googleapis.com, oauth2.googleapis.com, accounts.google.com, fcm.googleapis.com, control.msg91.com, s3.ap-south-1.amazonaws.com, …) and routes to emulators; containers get `NODE_EXTRA_CA_CERTS` + custom DNS; then even base URLs stay at production defaults.
- Root `docker-compose.yml` = only infrastructure the real app needs (postgres, valkey). Root scripts may expose `pnpm plugin:up` / `plugin:down` that delegate into `plugin/`.
- Production images, infra, CI deploy never include or reference `plugin/` (CI may use it for e2e).
- Layout: `plugin/{README.md, compose.plugin.yml, env/{local.env,transparent.env}, gateway/, cloud/ (floci config + seed), payments/, social/, messaging/, push/, kyc/, console/ (Velvet Pitch Local Console UI), shared/}` — Node 24 + Fastify services, each its own Dockerfile, pnpm workspace package `@velvet-plugin/*`.

## 12. RULE (2026-11-24): zero comments in code
- No comments of any kind in any source/config file: `//`, `/* */`, `/** */` JSDoc/TSDoc, `///` Dart doc, `#` (YAML, HCL, Dockerfile, shell, Python, .env, properties), `<!-- -->` (HTML/XML), `{/* */}` JSX, `--` SQL, Prisma `//` and `///`. Includes existing comments in `velvet_pitch_app/` — remove them when touching a file.
- Allowed only where functionally required: shebang `#!`, Dockerfile `# syntax=` parser directive, `// @ts-*` / eslint directives only if unavoidable (prefer none), `<!DOCTYPE>`, Prisma none.
- No commented-out code, no TODO/FIXME/NOTE markers, no section banners, no license headers.
- Markdown docs (`docs/**`, `README.md`) are documentation, not code — allowed.
- GitHub Actions pinned SHAs: no `# vX` trailing comment.

## 13. DECISIONS (2026-11-24, from research 15)
- Push: backend does NOT use firebase-admin for sending. Direct FCM HTTP v1: service-account JWT signed with jose → POST `GOOGLE_TOKEN_URL` (default https://oauth2.googleapis.com/token) for access token → POST `${FCM_API_BASE}/v1/projects/${FCM_PROJECT_ID}/messages:send` (default https://fcm.googleapis.com). firebase-admin may remain only for nothing else (prefer removing dependency).
- Google Sign-In: backend verifies idTokens with `GOOGLE_OIDC_ISSUER` (default https://accounts.google.com, keep same locally) + `GOOGLE_JWKS_URL` (default https://www.googleapis.com/oauth2/v3/certs; locally pointed to plugin/social which serves combined local+real Google keys).
- New §10 keys: `GUPSHUP_SMS_API_BASE` (default https://enterprise.smsgupshup.com), `GUPSHUP_API_BASE` (WhatsApp, default https://api.gupshup.io), `RESEND_BASE_URL` (default https://api.resend.com), `SENTRY_DSN` (empty = disabled).
- Backend prod guard: when `APP_ENV=prod`, config validation rejects loopback/private hosts, plain http base URLs, and NODE_EXTRA_CA_CERTS. No `OTP_PROVIDER=console`, no `KYC_PROVIDER=mock`.
- Plugin ports: payments 4010 · social admin 4600 + 4601–4608 · messaging 4700 · push 4710 · kyc 4720 · console 4800 · mailpit 1025/8025 · floci aws 4566 / az 4577 / gcp 4588.

## 14. BRAND (2026-11-25): product name is **Velvet Pitch**; design system "Velvet" replaces "Blush" (girly, glam)
- Name: **Velvet Pitch** everywhere (UI, titles, emails, PDFs, notifications, store names). Identifiers: package scope `@velvet/*`, Flutter package `velvet_pitch`, folder `velvet_pitch_app`, app id `com.velvetpitch.app`, DB/user `velvet`, buckets `velvet-media`/`velvet-kyc`, cookies `__Host-velvet_at`/`__Host-velvet_rt`.
- **Brand font (logo + brand title ONLY): Great Vibes** (OFL), a Pristacy-like calligraphic script. One setting everywhere: Flutter `lib/shared/theme/brand_font.dart` (`BrandFont.family`), web CSS var `--font-brand`, python `BRAND_FONT_PATH`. Font file bundled locally: `assets/fonts/GreatVibes-Regular.ttf` (Flutter), `frontend/packages/theme/fonts/GreatVibes-Regular.ttf` + copies in each app's public/fonts, `backend/templates/fonts/`. Swapping to Pristacy = replace the file + family name in these 3 places. Wordmark text is "Velvet Pitch" (Velvet normal weight gradient berry→pink, Pitch same script, slightly larger). Logo mark: circular gradient (#FF4D9D→#D6277F) with cursive "V" in white and a small ✦ sparkle.
- Other type: display/headings **Fraunces** (soft serif, 600, italic accent word in accent colour), body/UI **Figtree**. Numbers tabular.
- Theme id `velvet` is default (Flutter `AppThemeId.velvet`, web `data-theme="velvet"`), light + dark. Old Blush widgets/classes are renamed Velvet.
### Tokens
| token | light | dark |
|---|---|---|
| bgGradient (top→45%→bottom) | #FFB3D1 → #FFDDEB → #EFE2FF | #2B0E24 → #1B0D26 → #140B2A |
| bgGlow (radial, top-left) | #FF5FA2 @30% | #FF5FA2 @22% |
| surface (glass) | #FFFFFF @78% (solid #FFF8FB) | #2E1830 @85% (solid #2E1830) |
| surfaceSolid | #FFFFFF | #3A2040 |
| surfaceMuted | #FFFFFF @62% (solid #FFF0F6) | #3A2040 |
| chip | #FFD0E4 | #5A2646 |
| onSurface | #2B0F20 | #FFF1F7 |
| onSurfaceVariant | #7E5C70 | #C9A9BB |
| outline | #F3D3E3 | #4A2C48 |
| primary (CTA; gradient fill) | #D6277F (gradient #FF4D9D→#D6277F) | #FF7DB8 (gradient #FF8DC2→#FF5FA2) |
| onPrimary | #FFFFFF | #2B0A20 |
| ink (badges, deep) | #3A0F2E | #FFE9F3 |
| accent | #FF4D9D | #FF7DB8 |
| accentSoft | #FFD9EA | #5A2646 |
| secondary (lavender) | #B79CFF | #C4B0FF |
| gold (premium/sparkle) | #F2C46D | #F7D488 |
| success / warning / danger(live) / info / barter | #17B26A / #F59E0B / #F43F5E / #6C8CFF / #A855F7 | #34D399 / #FBBF24 / #FF6B86 / #8FA8FF / #C084FC |
| navBg (floating pill) | #3A0F2E | #FFE9F3 |
| navItem | #55203F | #F3CFE0 |
| navIcon | #FFE9F3 | #3A0F2E |
| navActive bg / icon | #FFFFFF / #D6277F | #FF7DB8 / #2B0A20 |
| shadowSoft | 0 14px 36px rgba(255,77,157,.22) | 0 14px 36px rgba(0,0,0,.5) |
All text/background pairs must keep WCAG AA (4.5:1 body, 3:1 large). Radii/sizes as §6 (card 28, cardXl 32, pill 999, icon button 52, CTA 60 with trailing 48 chip, nav pill 76).
### Girly detail language
Primary buttons use the pink gradient with a soft glossy highlight and pink glow; chips look like pearls (subtle white shine); headline accent words italic Fraunces in accent pink; ✦ sparkle and ♡ heart ornaments (section dividers, empty states, badge for premium = gold ✦ crown/bow); soft glitter dots in hero backgrounds; frosted glass cards with pink-tinted shadow; progress/charts in pink→lavender gradients; avatars ringed with a pink→gold gradient for premium; empty-state art = soft 3D clay hearts/bows/ribbons/satin/roses/pearls.
Image art direction (replaces §6): pink coquette aesthetic, satin ribbons, bows, velvet textures, rose petals, pearls, glitter, pastel pink/lavender/gold highlights, airy daylight, soft 3D clay or bright editorial photography, no text, no logos.

## 15. Final state (2026-11-25)
- Superseded: §6 Blush design system is replaced by §14 Velvet; INTEGRATIONS_MODE (§10) no longer exists, the plugin only supplies base URLs and values; `mocks/` paths are now `plugin/`.
- Themes: web (brand + admin) offers light and dark only, no system option, default light, storage key `velvet-theme-mode`. Flutter offers system, light and dark, default system.
- Splash: animated splash exists only in the Flutter app (code-animated: disc pop, V stroke draw, star pop, 14 ornaments burst from centre, handwriting title, tagline; 4.0 s; tap to skip; reduced-motion fallback). The web has no splash; a small looping VelvetLoader replaces full-page spinners. The splash reveal videos exist but are unused.
- Assets: 62 image ids and 12 video slots (mp4 + webm), identical in the Flutter, brand and admin locations, verified by `tools/assets/check_assets.py`. Logo is user-supplied (`branding/logo_vector.svg`); icons come from `python3 tools/images/render_logo_icon.py`.
- Ports: local API 8090 (`PORT` in `.env`; config schema default remains 8080), health at `/health`, web at `/` and `/admin/`, docs at `/docs`, cloud stand-in 4566, payments 4010/4011, social 4600 to 4608, messaging 4700, push 4710, kyc 4720, console 4800.
- Data: Postgres database `velvetpitch` (user `velvet`), buckets `velvet-media` and `velvet-kyc`, cookies `__Host-velvet_at` and `__Host-velvet_rt`.
- Status and open decisions: [STATUS.md](STATUS.md).

## 16. "Liquid Velvet" glass UI + motion (2026-11-26) — applies to web (brand + admin) AND Flutter
Rule: **white/surface content cards stay solid white (light) / solid plum surface (dark)** for readability. EVERYTHING ELSE interactive or chrome is iOS-style liquid glass with 3D depth: buttons (primary, secondary, icon/circle), chips/pills/segmented controls, tabs, floating nav pill, app bars/top bars, side rail, FABs, toggles/switches, sliders, checkboxes/radios, inputs' trailing action chips, badges, tooltips/popovers, sheets' grab handles + sheet chrome, dialogs' action bars, toasts, stat tiles' icon wells, avatars' rings, media overlay pills, empty-state action buttons, pagination, dropdown/menu surfaces.
### Glass material (tokens)
- Fill: light `rgba(255,255,255,0.28)` over content; tinted variant for primary actions = brand rose `rgba(214,39,127,0.55)` (#D6277F) with white label; dark: `rgba(255,255,255,0.10)` / rose `rgba(255,125,184,0.45)`.
- Backdrop: blur 20–28px + saturate(180%) (web `backdrop-filter`; Flutter `BackdropFilter` ImageFilter.blur 20–28 clipped to shape). Max 1 blur layer deep; nested glass uses no extra blur (performance).
- Edge: 1px inner stroke gradient (top-left `rgba(255,255,255,0.85)` → bottom-right `rgba(255,255,255,0.15)`), plus a 1px outer hairline `rgba(43,15,32,0.08)` (dark: `rgba(0,0,0,0.35)`).
- Specular: top highlight sheen (linear gradient white 45%→0% over the top 45%) + a soft moving glint on hover/press; subtle inner shadow at bottom (`inset 0 -6px 12px rgba(214,39,127,0.12)`).
- Depth (3D): layered shadows — ambient `0 1px 2px rgba(43,15,32,.08)`, key `0 8px 24px rgba(214,39,127,.18)`, contact `0 2px 6px rgba(43,15,32,.10)`; on hover lift −2px + stronger key shadow; on press sink +1px, scale 0.96, shadow tightens. Icons inside glass get a tiny embossed look (1px white top highlight, soft shadow) — icons stay Lucide line icons but rendered 3D-ish via layered stroke+shadow (no new icon set).
- Fallbacks: no backdrop-filter support or `prefers-reduced-transparency`/Flutter low-end/disableAnimations → solid tinted fill (light `rgba(255,255,255,0.86)`) with same edge + shadow. Contrast: labels on glass must meet AA (4.5:1) against the WORST case background they can sit on — use rose-tinted glass + white text, or white glass + ink `#2B0F20` text; never mid-grey text on glass.
### Motion (tokens, both platforms)
- Durations: tap 90–120 ms, hover 160 ms, small enter 220 ms, large enter 320 ms, page 360 ms, stagger step 40 ms (max 8 items staggered), skeleton shimmer 1.4 s loop.
- Easing/springs: press = spring (stiffness 520, damping 30); release/hover = cubic-bezier(.2,.8,.2,1); enter = cubic-bezier(.16,1,.3,1) (expo-out); exit = cubic-bezier(.4,0,1,1).
- Micro-interactions: every tappable thing: press-in scale 0.96 + sink + glint sweep, release spring-back with tiny overshoot; ripple-free (no Material ripple) — use a soft radial light bloom from the touch point inside glass; toggles slide with spring; checkboxes draw check stroke; chips pop (scale 0.9→1.04→1) on select; nav pill active indicator morphs/slides between items (shared element); FAB rotates icon 45° on open; like/heart toggles burst 6 tiny sparkles; success states draw a check; numbers count up on load; charts draw in; images fade+scale 1.02→1 on load (blur-up); lists/grids stagger-in on load (fade + 8px rise); page transitions = fade + 12px slide (web route change; Flutter page route); sheets/dialogs = spring up from bottom / scale 0.96→1 with backdrop dim fade; toasts slide+fade; skeletons shimmer; pull-to-refresh (Flutter) shows the logo star twinkle; hover (web) lifts cards' action areas and tilts glass buttons ≤3° toward the cursor (perspective 600px) — disabled on touch devices.
- Reduced motion: respect `prefers-reduced-motion` (web) and `MediaQuery.disableAnimations` (Flutter): replace movement with ≤120 ms opacity changes; no tilt, no stagger, no bursts.
- Performance budget: 60 fps on mid devices — animate only transform/opacity (web) and use AnimatedBuilder/implicit animations with RepaintBoundary (Flutter); no layout thrash; blur regions small; pause offscreen animations.

## 17. Brand Pages, Feed, Unified login (2026-11-27)
Public identity layer over brand accounts. A **Brand Page** is what creators see; a **brand account** (`Brand`) is the billing/team entity. Many-to-many via `brand_page_accounts (pageId, brandId, role: owner|editor)`. Every campaign may carry `pageId` (the page it is published under); existing brands were backfilled with one page each (slug from brand name) and all their campaigns linked. Contact-leak guard applies: no email/phone/whatsapp of anyone in any of these responses.

### DTOs
```ts
PageSocials { instagram?, youtube?, x?, linkedin?, facebook? }            // handles or URLs, strings
PageSummary { id, slug, name, logoUrl?, categoryKey, verified, followersCount }
BrandPage = PageSummary & { coverUrl?, bio?, website?, socials: PageSocials, campaignsCount /* live */,
  following: boolean /* false when anonymous */, brands: [{ id, name, logoUrl?, verified }], createdAt }
BrandPageManaged = BrandPage & { myRole: 'owner'|'editor', accounts: [{ brandId, name, logoUrl?, role, addedAt }] }
FeedItem { id, title, coverUrl?, type, contentType, budgetPaise?, productValuePaise?, deliverables: string[], slots, slotsFilled,
  applicantsCount, deadline, categoryKey?, publishedAt, creditCost,
  page: PageSummary | null, brand: { id, name, logoUrl?, verified },
  saved: boolean /* false when anonymous */, hasApplied: boolean /* creator only, else false */ }
CursorList<T> { data: T[], meta: { nextCursor: string | null, limit } }   // cursor is opaque; pass back as ?cursor=
Session { user: { id, kind, name, avatarUrl?, email?, phone? /* own contact: fine */ },
  roles: ('creator'|'brand'|'admin')[], primaryRole: 'creator'|'brand'|'admin',
  creator?: { id, name, handle?, avatarUrl?, onboardingStage, tier? },
  brandMemberships: [{ brandId, name, logoUrl?, role: BrandRole, status, active: boolean /* = brand in current token */,
    pages: [{ id, slug, name, logoUrl?, verified, role: 'owner'|'editor' }] }],
  onboardingStage?, permissions: string[] }
```
Campaign DTO (§2) gains `pageId?: string | null` and `page?: PageSummary | null` on brand + creator views.

### Routes (all under /v1)
| Method + path | Auth | Request | Response |
|---|---|---|---|
| `GET feed?cursor&limit(1-50, def 20)&q&category&type=paid\|barter` | public (optional Bearer; creator gets saved/hasApplied) | — | `CursorList<FeedItem>`; live campaigns, deadline ≥ today, newest `publishedAt` first |
| `GET feed/saved?cursor&limit` | creator | — | `CursorList<FeedItem>` (saved=true) |
| `POST feed/:campaignId/save` | creator | — | `{ saved: true }` (idempotent; 404 if not live) |
| `DELETE feed/:campaignId/save` | creator | — | `{ saved: false }` (idempotent) |
| `GET search?q(1-80)&type=pages\|campaigns\|all(def all)&limit(1-50, def 10)` | public (optional Bearer) | — | `{ pages: PageSummary[], campaigns: FeedItem[] }` (key omitted→empty array when not requested) |
| `GET pages/:slug` | public (optional Bearer) | — | `BrandPage` (404 `NOT_FOUND`) |
| `GET pages/:slug/campaigns?cursor&limit` | public (optional Bearer) | — | `CursorList<FeedItem>` |
| `POST pages/:slug/follow` | creator | — | `{ following: true, followersCount }` (idempotent) |
| `DELETE pages/:slug/follow` | creator | — | `{ following: false, followersCount }` |
| `GET creator/following?page&pageSize` | creator | — | `{ data: PageSummary[], meta:{page,pageSize,total} }` |
| `GET brand/pages` | brand_member, `brand.read` | — | `{ data: BrandPageManaged[] }` pages the active brand manages |
| `POST brand/pages` | brand_member, `brand.update` | `{ name(2-80), slug?(3-60, [a-z0-9-]), categoryKey, bio?(≤1000), website?(url), socials?: PageSocials, logoKey?, coverKey? }` | `201 BrandPageManaged` (active brand = owner). 409 `SLUG_TAKEN` |
| `GET brand/pages/:id` | brand_member, `brand.read` | — | `BrandPageManaged` (404 if brand doesn't manage it) |
| `PATCH brand/pages/:id` | brand_member, `brand.update`, page role owner\|editor | any of create fields (`logoKey`/`coverKey` may be `null` to clear) | `BrandPageManaged` |
| `POST brand/pages/:id/accounts` | brand_member, `brand.update`, page role owner | `{ brandId, role: 'owner'\|'editor' }` (upserts role) | `BrandPageManaged` |
| `DELETE brand/pages/:id/accounts/:brandId` | brand_member, `brand.update`, page role owner | — | `BrandPageManaged`; 409 `LAST_OWNER` if removing the only owner, 409 `CANNOT_REMOVE_SELF` for the calling brand |
| `POST/PATCH brand/campaigns[/:id]` | (unchanged) | + `pageId?: uuid \| null` — must be a page the brand manages (403 `FORBIDDEN` otherwise); omitted on create → brand's first owned page | Campaign with `page` |
| `GET me/session` | any authenticated kind | — | `Session` |
| `POST auth/switch-brand` | brand_member | `{ brandId }` (must be a membership) | `AuthTokens` re-issued with that brand active (web: cookies) |

### Unified login (mobile app: one screen)
1. `POST auth/otp/send { channel:'email'|'sms'|'whatsapp', identifier, purpose:'login' }` → `OtpSent` (works for creators and brand members; unknown identifiers still return `OtpSent` but never deliver — anti-enumeration).
2. `POST auth/otp/verify { otpId, code }` → `AuthTokens`. Brand members may instead use `POST auth/login { email, password }` (→ `AuthTokens` or `{mfaRequired, mfaToken}` → `POST auth/mfa/verify`).
3. `GET me/session` → route: `roles` has only `creator` → creator shell; only `brand` → brand shell; both (or >1 brand membership) → chooser, then `POST auth/switch-brand` for a non-active brand. `admin` users go to admin web (not in the app).

### Web sign-in for creators + brands (unified, 2026-11-27)
- Web uses the same endpoints as mobile (`auth/otp/send` → `auth/otp/verify`, or `auth/login` for brand passwords) with header `X-Client: web`. The response sets HttpOnly cookies and leaves tokens out of the body, **for any user kind** (creator, brand_member). JwtAuthGuard accepts Bearer OR cookie on every route, including all `creator/*`, `feed/*`, `pages/*`, `me/session`. Cookie-authenticated mutating requests need `X-CSRF: 1` plus a same-origin `Origin` (or one listed in `ALLOWED_ORIGINS`). After sign-in, call `GET me/session` and route as described in step 3.
- Cookie names: over HTTPS (and always when `APP_ENV=prod`) `__Host-velvet_at` / `__Host-velvet_rt` (Secure, SameSite=Lax, Path=/). For **plain-http dev only** (`APP_ENV`≠prod and the request proto is http, e.g. `http://localhost:8090` or `http://192.168.1.42:8090`), browsers reject Secure cookies on LAN IPs, so the backend sets `velvet_at` / `velvet_rt` without Secure. The guard and `auth/refresh` read either name. `auth/logout` clears both.
- For a LAN origin, add it to `ALLOWED_ORIGINS` if the page is served from a different host than the API. Same host:port needs nothing.

### Analytics
| Method + path | Auth | Response |
|---|---|---|
| `GET creator/analytics?range=7d\|30d\|90d\|all(=365d; default 30d)` | creator | `{ range, totals:{views, reach, engagement, engagementRate /* % */, earningsPaise}, series:[{date:'YYYY-MM-DD', views, reach, engagement, earningsPaise}] }`. One point per IST day. views/reach/engagement are daily sums of the latest tracked-post metrics (cumulative per post); earnings = paid payouts net, by `paidAt` |
| `GET brand/pages/:id/analytics?range` | brand_member, `report.read`, brand must manage the page | `{ range, followers:{total, series:[{date, followers, gained}]}, views:{total, series:[{date, views}]}, campaigns:[{id, title, status, brandId, publishedAt, applicantsCount, slots, slotsFilled, posts, views, reach, engagement, engagementRate}] }` |
- Page views are counted per IST day on each `GET pages/:slug` that is not made by a brand member. The follower series rebuilds from current follows, so unfollows are not shown historically. Existing `GET creator/dashboard` and `GET brand/reports/*` are unchanged.

## 18. Page hierarchy, enforcement, reports, ratings, verification (2026-11-27)
All routes are under /v1. Admin routes need `kind=admin` plus the permission listed. Errors use §0. Every free-text field (reasons, review text, replies, appeal text) goes through the contact-mask scan before it is stored.

### 18.1 Page hierarchy
- `BrandPage` gains `kind: 'master'|'branch'|'independent'` (existing pages = `independent`), `parentPageId?: uuid` (only for a branch, and it points to a master), and `status: 'active'|'suspended'|'terminated'`. Page account roles are `owner|editor|analyst` (analyst = read and analytics only).
- Master pages are owned by admins: only admins create, rename, verify or delete them. An admin may attach brand accounts to a master (`POST admin/pages/:id/accounts`); a brand with role `owner` on a master is the **master owner** and can decide branch requests for it. Master names are **reserved**. They are compared case- and space-insensitively (`nameKey = lower(name)` with whitespace removed). `POST brand/pages` with a name that collides with a master's name returns 409 `NAME_RESERVED`. A collision between two masters also returns 409 `NAME_RESERVED`.
- `avatarFallback: { initials: string /* 1–2 letters, uppercase */, hue: number /* 0–359: gradient hue, stable per id */ }` is added to **PageSummary**, every page DTO and **BrandSummary** (which also gains `tier`). Seeded logos are `null` (no third-party avatar URLs), so clients draw the monogram from `avatarFallback`.
- PageSummary also gains `kind`, `parentPageId?`, `tier?: 'verified'|'trusted'|'top_brand'|null`, and `rating?: { average, count }`.
- `BrandPage` (public) gains `parent?: PageSummary`, `branchesCount` and `rating: { average|null, count }`.

| Method + path | Auth | Request | Response |
|---|---|---|---|
| `GET pages/:slug/branches?cursor&limit` | public | — | `CursorList<PageSummary>` (active branches) |
| `GET pages/:slug/branch-campaigns?cursor&limit` | public | — | `CursorList<FeedItem>`: live campaigns of the master's active branches (the "Branches" tab) |
| `POST brand/pages/:id/branch-requests` | brand_member, `brand.update`, owner of page `:id` (an independent page) | `{ masterPageId: uuid /* a master page OR another independent page */, message?: string(≤500) }` | `201 BranchRequest` · 409 `REQUEST_PENDING` / `ALREADY_BRANCH` · 422 `NOT_A_MASTER` (the target is a branch, or is the page itself) |
| `GET brand/branch-requests` | brand_member, `brand.read` | — | `{ data: (BranchRequest & { direction: 'outgoing'\|'incoming' })[] }` (requests the active brand made, plus requests for masters it owns) |
| `POST brand/branch-requests/:id/{approve\|reject}` | brand_member, `brand.update`, a brand with role `owner` on the parent page (master or independent) | `{ reason? }` (required for reject) | `BranchRequest`. An independent parent keeps `kind: 'independent'`, and its branches appear under `pages/:slug/branches` and `branch-campaigns` just as they do for masters |
| `POST admin/pages/:id/accounts` | admin `brand.update` | `{ brandId, role: 'owner'\|'editor'\|'analyst' }` | `BrandPageAdmin` |
| `GET admin/branch-requests?status` | admin `brand.verify` | — | `{ data: BranchRequest[], meta }` |
| `POST admin/branch-requests/:id/{approve\|reject}` | admin `brand.verify` | `{ reason?: string }` (required for reject) | `BranchRequest`. Approve sets `kind=branch` and `parentPageId` on the page |
| `GET admin/pages?kind&status&q&page&pageSize` | admin `brand.read` | — | `{ data: BrandPageAdmin[], meta }` |
| `POST admin/pages` | admin `brand.create` | `{ name, slug?, categoryKey, bio?, website?, socials? }` | `201 BrandPageAdmin` (`kind=master`) |
| `PATCH admin/pages/:id` | admin `brand.update` | `{ name?, slug?, bio?, website?, socials?, verified?: boolean }` | `BrandPageAdmin` |
`BranchRequest { id, page: PageSummary, master: PageSummary, requestedByBrand: { id, name }, message?, status: 'pending'|'approved'|'rejected', decidedBy?: { kind: 'admin'|'master_owner', id }, reason?, createdAt, decidedAt? }`
`BrandPageAdmin = BrandPage & { status, accounts: [{ brandId, name, role }], reportsOpen: number }`

### 18.2 Enforcement (admin termination rights)
- Targets: `page|brand|creator|user`. Actions: `suspend|terminate|reinstate`. A `reason` (10–1000 chars) is required and every action is written to the audit log.
- **Two-admin rule:** if the target is verified (page.verified, brand.verified or tier≠null, creator tier≠null) or high-volume (≥ `enforcement.highVolumeCampaigns` (default 20) campaigns, or ≥ `enforcement.highVolumeApplications` (default 100) applications), a `suspend` or `terminate` is created as `pending_approval`. A **different** admin must approve it before it takes effect.
- **Cascade** when a page or brand is suspended or terminated: its live campaigns are paused (for a page, the campaigns with that pageId). Applicants in applied/under_review/shortlisted are notified, and creators get a credit refund for applications not yet decided. Payouts already owed (status queued/processing/on_hold) are left as they are and still settle. Reinstate does not un-pause campaigns.
- Hidden: a terminated or suspended page/brand/creator is excluded from feed, search, page routes (404) and creator discovery. A suspended or terminated user cannot sign in or refresh (403 `ACCOUNT_SUSPENDED`); their sessions are revoked.

| Method + path | Auth | Request | Response |
|---|---|---|---|
| `POST admin/enforcement` | admin `moderation.manage` | `{ targetType, targetId, action, reason, appealable?: boolean (default true) }` | `201 EnforcementAction` (`status: 'applied'` or `'pending_approval'`) |
| `GET admin/enforcement?status&targetType&page&pageSize` | admin `moderation.manage` | — | `{ data: EnforcementAction[], meta }` |
| `POST admin/enforcement/:id/approve` | admin `moderation.manage`, not the creator of the action | — | `EnforcementAction` (status `applied`). 409 `SAME_ADMIN` |
| `POST admin/enforcement/:id/cancel` | admin `moderation.manage` | `{ reason }` | `EnforcementAction` (status `cancelled`) |
| `GET enforcement/mine` | any authenticated | — | `{ data: EnforcementAction[] }` that affect the caller (their user, creator, brand, or pages their brand owns) |
| `POST enforcement/:id/appeal` | affected party | `{ text: string(20–2000) }` | `EnforcementAction` with `appeal`. One appeal per action, 409 `APPEAL_EXISTS` |
| `POST admin/enforcement/:id/appeal/{uphold\|overturn}` | admin `moderation.manage` | `{ reason }` | `EnforcementAction`. Overturn reinstates the target automatically |
`EnforcementAction { id, targetType, targetId, targetName, action, reason, status: 'pending_approval'|'applied'|'cancelled'|'overturned', requiresSecondApproval, createdBy: {id,name}, approvedBy?: {id,name}, appealable, appeal?: { text, status: 'open'|'upheld'|'overturned', decidedReason?, createdAt, decidedAt? }, cascade?: { campaignsPaused, applicationsNotified, creditsRefunded }, createdAt, appliedAt? }`

### 18.3 Reports
- `targetType: page|campaign|creator|brand|review|content`. `reason: fraud|non_payment|fake_followers|harassment|ip|spam|impersonation|contact_leak|other`.
- Rate limits: 10 reports per reporter per 24h. One open report per reporter per target (409 `ALREADY_REPORTED`).
- **Credibility:** each user has `reportCredibility` in 0..1 (default 0.5). An upheld action (warn/suspend/terminate) moves it +0.1 and a dismissal moves it −0.05, clamped to 0.1..1. A report counts as credible when credibility ≥ 0.4.
- **Auto-hide:** when the credible open reports on a target reach `reports.autoHideThreshold` (default 3) from distinct reporters, the target is hidden (`hidden: true`) for `campaign` (paused), `review` and `content` until an admin acts. Pages, brands and creators are not auto-hidden. They are escalated to priority `high` instead.
- **SLA:** `dueAt` = createdAt + 24h for fraud/non_payment/harassment/contact_leak, +72h for the other reasons. `overdue` = now > dueAt while the report is open.

| Method + path | Auth | Request | Response |
|---|---|---|---|
| `POST reports` | any authenticated | `{ targetType, targetId, reason, details?: string(≤2000), evidenceUrls?: string[] (≤5 urls) }` | `201 { id, status:'open', dueAt }` · 429 `RATE_LIMITED` |
| `GET reports/mine` | any authenticated | — | `{ data: [{ id, targetType, targetId, reason, status, outcome?, createdAt, resolvedAt? }] }` |
| `GET admin/reports?status=open\|resolved&targetType&reason&assignee=me\|unassigned\|<id>&overdue=true&page&pageSize` | admin `moderation.manage` | — | `{ data: ReportAdmin[], meta }`, sorted by priority then dueAt |
| `POST admin/reports/:id/assign` | admin `moderation.manage` | `{ adminId?: uuid }` (default: me) | `ReportAdmin` |
| `POST admin/reports/:id/resolve` | admin `moderation.manage` | `{ action: 'dismiss'\|'warn'\|'suspend'\|'terminate', note: string(≥5) }` | `ReportAdmin`. suspend/terminate creates an §18.2 EnforcementAction (and follows the two-admin rule). warn sends a system notification to the target owner. Every open report on the same target is resolved together. Each reporter is notified of the outcome |
`ReportAdmin { id, targetType, targetId, targetName, reason, details?, evidenceUrls, reporter: { id, name, credibility }, credible, priority: 'normal'|'high', status, outcome?, assignee?: {id,name}, dueAt, overdue, sameTargetOpen: number, createdAt, resolvedAt? }`

### 18.4 Ratings (two-way, double-blind)
- Allowed only for an application with `status=completed`: creator → brand and brand → creator, once each. Scores are integers 1..5.
  - creator → brand: `{ paymentTimeliness, communication, briefClarity }`
  - brand → creator: `{ quality, timeliness, professionalism }`
  - `overall` = mean of the three, to 2 dp. Optional `text` (≤1000, masked).
- **Double-blind:** a review is `revealed` when both sides have submitted, or 14 days after the first submission. Before that, the counterpart sees only `{ submitted: true }`, and public endpoints and aggregates exclude it.
- **Reply:** the reviewed side may post one public reply (≤500, masked) after reveal. 409 `REPLY_EXISTS`.
- **Aggregates:** `rating = { average, count }`. `average` is weighted by deal size: weight = max(1, gross payout paise / 1,00,000) for paid deals, 1 for barter. Only revealed, non-removed reviews count. Shown on brand pages as `rating` (aggregated over the brands that own the page) and on `GET creators/:id/reviews` as a top-level `rating`. CreatorPublic and BrandSummary are unchanged in this release.
- **Collusion flag:** if a brand and a creator have rated each other ≥3 times within 180 days with all scores ≥4.5, all reviews in the pair get `flagged: 'reciprocal'` and an audit entry. Admins list them with `GET admin/reviews?flagged=reciprocal`. They are still shown.

| Method + path | Auth | Request | Response |
|---|---|---|---|
| `GET creator/applications/:id/review` / `GET brand/applications/:id/review` | owner side | — | `{ eligible: boolean, mine?: Review, theirs?: Review \| { submitted: true } }` |
| `POST creator/applications/:id/review` | creator | `{ paymentTimeliness, communication, briefClarity, text? }` | `201 Review`. 409 `ALREADY_REVIEWED`, 422 `NOT_COMPLETED` |
| `POST brand/applications/:id/review` | brand_member `application.decide` | `{ quality, timeliness, professionalism, text? }` | `201 Review` |
| `POST reviews/:id/reply` | the reviewed side | `{ text }` | `Review` |
| `GET pages/:slug/reviews?cursor&limit` | public (cursor = last review id) | — | `CursorList<Review>` (revealed creator→brand reviews of the page's owner brands; reviewer shown as `{ name, avatarUrl }` only) |
| `GET creators/:id/reviews?cursor&limit` | authenticated (brand_member/admin/self) | — | `CursorList<Review> & { rating: { average, count } }` |
| `GET admin/reviews?flagged=reciprocal&removed=true\|false&page&pageSize` | admin `moderation.manage` | — | `{ data: (Review & { brandId, creatorId, removedAt?, hiddenAt? })[], meta }` |
| `DELETE admin/reviews/:id` | admin `moderation.manage` | `{ reason }` | `{ removed: true }` |
`Review { id, direction: 'creator_to_brand'|'brand_to_creator', applicationId, campaign: { id, title }, scores: {...3 keys}, overall, text?, reply?: { text, at }, revealed, revealedAt?, flagged?: 'reciprocal', reviewer: { name, avatarUrl? }, createdAt }`

### 18.5 Verification engine
- Brand tiers `verified < trusted < top_brand`, creator tiers `rising < pro`. Stored as `Brand.tier` and `Creator.badgeTier`. The value is null until an admin confirms a tier.
- Thresholds live in system setting `verification.thresholds` (editable by an admin). Defaults:
```
brand.verified : { kycOrGstVerified:true, completedCampaigns:1, minAccountAgeDays:0 }
brand.trusted  : { kycOrGstVerified:true, completedCampaigns:5, minAvgRating:4.2, minRatings:10, maxUpheldReports90d:0, maxDisputeRatePct:2, minAccountAgeDays:60 }
brand.top_brand: { kycOrGstVerified:true, completedCampaigns:20, minAvgRating:4.5, minRatings:30, maxUpheldReports90d:0, maxDisputeRatePct:1, minAccountAgeDays:180 }
creator.rising : { kycVerified:true, completedCampaigns:1, minAccountAgeDays:0 }
creator.pro    : { kycVerified:true, completedCampaigns:5, minAvgRating:4.2, minRatings:10, maxUpheldReports90d:0, minAccountAgeDays:60 }
```
- A nightly worker job (`verification.evaluate`, 02:30 IST) and on-demand evaluation each compute the highest eligible tier. If it is higher than the current tier, a `VerificationCandidate` (pending) is queued for an admin to confirm. If the current tier's criteria are no longer met, the tier is revoked automatically (dropped to the highest tier still met, or null), with an audit entry and a notification. The dispute rate is the share of the brand's invoices with an open or upheld discrepancy.

| Method + path | Auth | Response |
|---|---|---|
| `GET brand/verification/progress` | brand_member | `VerificationProgress` for the active brand |
| `GET creator/verification/progress` | creator | `VerificationProgress` |
| `POST brand/verification/evaluate` / `POST creator/verification/evaluate` | same | `VerificationProgress` (re-evaluates now; may queue a candidate) |
| `GET admin/verification/candidates?status=pending\|approved\|rejected&subjectType` | admin `brand.verify` | `{ data: VerificationCandidate[], meta }` |
| `POST admin/verification/candidates/:id/{approve\|reject}` | admin `brand.verify` | `{ reason? }` → `VerificationCandidate` |
| `GET admin/verification/thresholds` / `PUT admin/verification/thresholds` | admin `brand.verify` | thresholds JSON (the shape above) |
| `POST admin/verification/run` | admin `brand.verify` | `{ jobId }` (queues the nightly job now) |
`VerificationProgress { subjectType: 'brand'|'creator', subjectId, currentTier: string|null, nextTier: string|null, pendingCandidate?: { id, tier, createdAt }, tiers: [{ tier, eligible, criteria: [{ key, label, required: number|boolean, actual: number|boolean|null, met: boolean }] }] }`
`VerificationCandidate { id, subjectType, subjectId, subjectName, tier, status, snapshot: VerificationProgress['tiers'][number], decidedBy?, reason?, createdAt, decidedAt? }`

### 17.x Feed ranking and test data (2026-11-27)
- Feed, saved, page campaigns and search campaigns are ordered by `feedScore` desc, then id. Score = brand tier (top_brand 30, trusted 20, verified 10) + 5 if the brand is verified + 5 if the page is verified + 15 if there is a cover + a freshness term of 40·e^(−age_days/14). The score is recomputed at most every 10 minutes. The `cursor` is opaque: pass `meta.nextCursor` back unchanged.
- Test data: `brands`, `brand_pages`, `campaigns` and `creators` have `isTest`. It is set automatically when a name or title starts with `E2E`, `API Test` or `API Signup`, a slug starts with `api-test-`, the owner email is `@velvet-test.test` / `@velvet-canary.test`, or the parent brand is a test brand. Existing rows were backfilled. Feed, search, page routes, branches and following hide test data unless `HIDE_TEST_DATA=false` (the e2e harness sets it). Nothing is deleted.

## 19. Monetization and growth (2026-11-27)
All routes are under /v1. Money is integer paise. GST is 18% (CGST+SGST intra-state for Maharashtra, otherwise IGST), and prices are **GST-inclusive** unless `priceExclGst` is set. "Subject" means the paying party: a creator pays as their user, and a brand member pays for the **active brand** (`subjectType: 'user'|'brand'`). Credits (§0, monthly application allowance) are unchanged. Zero comments in code.

### 19.1 Velvet Gems (premium currency)
- **Double-entry, append-only ledger.** Every movement is a `LedgerTransaction` with ≥2 `LedgerEntry` rows that sum to 0. Accounts:
  - per subject: `gems_paid`, `gems_promo`
  - system: `gems_issued_paid` (liability counterpart), `gems_issued_promo`, `gems_spent`, `gems_expired`, `gems_refunded`
- Entries are never updated or deleted. Corrections are reversing transactions.
- **Promo gems** (referrals, streaks, achievements, admin grants, bonus % on packs) are stored as lots with `expiresAt` (default 90 days, setting `gems.promoExpiryDays`). **Paid gems never expire.** Spending consumes promo lots first (earliest expiry), then paid. A nightly job expires lots (promo → `gems_expired`).
- **Packs:** `GemPack { id, key, name, gems, bonusPct, bonusGems, pricePaise, listPricePaise, sale?: { label, endsAt }, audience: 'creator'|'brand'|'all', extras?: { boosts?: [{ kind, days }] } /* bundles */, appleProductId?, googleProductId? }`. The sale price applies while `now < sale.endsAt` (festive or flash). Bonus gems are credited as promo.
- **Purchase** creates a `StoreOrder`. When paid: gems are credited, and a GST tax invoice is issued in the Velvet invoice series (`Invoice.kind = 'brand'`, `brandId` set for brand buyers and null for creators, SAC 998439, notes `Velvet Pitch store order <id>`). The order's `invoiceId` points to it.
- **Refund** (admin): `POST admin/store/orders/:id/refund { reason, amountPaise? }`. It reverses the unspent paid gems from the order (fails 409 `GEMS_SPENT` if fewer remain than were bought, unless `force`), refunds via the gateway (web) or marks the order refunded (IAP refunds come from the store), and, for brand buyers, issues a credit note.

| Method + path | Auth | Request | Response |
|---|---|---|---|
| `GET store/catalog` | any authenticated | `?channel=web\|ios_iap\|android_play` | `{ channel, packs: GemPack[], plans: Plan[], boosts: BoostProduct[], offers: Offer[] }` (filtered by audience and by store product ids for IAP channels) |
| `GET wallet` | any authenticated | — | `{ subjectType, subjectId, gems: { paid, promo, total }, expiring: [{ amount, expiresAt }], credits?: Credits /* creators */ }` |
| `GET wallet/ledger?cursor&limit` | any authenticated | — | `CursorList<{ id, kind, delta, bucket: 'paid'\|'promo', balanceAfter, label, reference?, createdAt }>` |
| `POST store/checkout` | any authenticated | `{ item: { type: 'gem_pack'\|'subscription'\|'bundle', id: string, period? }, couponCode?, channel: 'web' }` | `201 Checkout` (web only; IAP uses 19.6) |
| `POST store/checkout/verify` | any authenticated | `{ orderId, provider, paymentId?, signature? }` | `StoreOrder` (status `paid`; idempotent) |
| `GET store/orders?cursor&limit` | any authenticated | — | `CursorList<StoreOrder>` |
`Checkout { orderId, provider: 'razorpay'|'cashfree', providerOrderId, amountPaise, currency:'INR', breakdown: { listPaise, discountPaise, couponPaise, gstPaise, totalPaise }, razorpay?: { keyId, orderId, name, description, prefill }, cashfree?: { paymentSessionId, mode } }`
`StoreOrder { id, itemType, itemId, itemName, channel, provider, status: 'created'|'paid'|'failed'|'refunded'|'abandoned', amountPaise, discountPaise, gstPaise, totalPaise, couponCode?, invoiceId?, createdAt, paidAt? }`

### 19.2 Subscriptions and entitlements
- **Plans.** Creators: `creator_free`, `creator_plus`, `creator_pro`. Brands: `brand_starter`, `brand_growth`, `brand_scale`, `brand_enterprise` (sales-assisted: checkout returns 409 `CONTACT_SALES`).
- **Periods:** `monthly|quarterly|half_yearly|yearly`. Yearly is the longest period and has the biggest discount. Defaults are 0/5/10/20% off 1×/3×/6×/12× the monthly price.
- `Plan { id, key, audience, name, rank, trialDays, entitlements: Entitlements, prices: [{ id, period, pricePaise, listPricePaise, discountPct, appleProductId?, googleProductId? }] }`
- `Subscription { id, plan: { key, name }, period, status: 'trialing'|'active'|'past_due'|'grace'|'paused'|'canceled'|'expired', currentPeriodStart, currentPeriodEnd, trialEndsAt?, cancelAtPeriodEnd, pausedUntil?, graceEndsAt?, channel, renewsAt? }`
- **Lifecycle:**
  - Trial: `trialDays` (Plus/Growth 7, Pro/Scale 14). One trial per subject per plan.
  - **Upgrade** applies now. Proration = unused value of the current period credited against the new price (the new period starts now).
  - **Downgrade** is scheduled for period end (`pendingChange`).
  - **Cancel** = `cancelAtPeriodEnd: true`. Resume clears it.
  - **Pause** (1–3 cycles, web only): entitlements fall back to free until `pausedUntil`.
  - **Renewal** (worker, hourly): a web renewal creates a payment link and notifies the subject. Unpaid at period end → `past_due` → `grace` for 7 days (`subscriptions.graceDays`), keeping entitlements. Dunning reminders go out on days 1, 3 and 6. After grace → `expired` (free plan).
- **Entitlements matrix** (one JSON object per plan; key → number or boolean, where -1 = unlimited):
  `monthlyCredits, boostsIncludedPerMonth, analyticsDepthDays, savedSearches, prioritySupport, verifiedFastTrack, teamSeats, pageCount, branchPages, aiBriefWriter, exportCsv, exportPdf, competitorInsights, profileThemes, adFree, pushBlastsPerMonth, carouselSlotsPerMonth`
- **Server enforcement:** the `@RequiresEntitlement(key, mode)` guard returns 402 `ENTITLEMENT_REQUIRED` with `details: Paywall`. It is applied to:
  - `POST brand/pages` (`pageCount`)
  - `POST brand/pages/:id/branch-requests` (`branchPages`)
  - `GET creator/analytics` and `GET brand/pages/:id/analytics` when `range` exceeds `analyticsDepthDays`
  - `POST exports` for csv/pdf (`exportCsv`/`exportPdf`)
  - `POST ai/brief` (`aiBriefWriter`)
  - `GET insights/competitors` (`competitorInsights`)
  - boosts paid from plan allowance
- `Paywall { feature, label, locked: true, currentPlan, requiredPlan: { key, name, cheapestPricePaise, period }, plans: [{ key, name, value }] /* value of this feature per plan */, cta: 'upgrade'|'contact_sales' }`

| Method + path | Auth | Request | Response |
|---|---|---|---|
| `GET entitlements` | any authenticated | — | `{ subjectType, subjectId, plan: { key, name, rank }, subscription?: Subscription, entitlements: Entitlements, usage: { pageCount, teamSeats, boostsUsedThisMonth, pushBlastsUsedThisMonth, savedSearches } }` |
| `GET paywall/:feature` | any authenticated | — | `Paywall` (or `{ locked: false }`) |
| `GET subscription` | any authenticated | — | `Subscription \| null` |
| `POST subscription/checkout` | any | `{ planKey, period, couponCode? }` | `Checkout` (`amountPaise` = 0 and status `trialing` if a trial starts, no gateway) |
| `POST subscription/change` | any | `{ planKey, period }` | `{ subscription, proration: { creditPaise, chargePaise }, checkout?: Checkout }` |
| `POST subscription/cancel` / `POST subscription/resume` | any | `{ reason? }` | `Subscription` |
| `POST subscription/pause` | any | `{ cycles: 1..3 }` | `Subscription` |

### 19.3 Boosts and promotion
- **Kinds:**
  - `campaign_boost` (sponsored feed slot, by category and/or city)
  - `page_boost` (search plus `GET pages/suggested`)
  - `creator_spotlight` (brand discovery)
  - `featured_badge`
  - `urgent_tag`
  - `push_blast` (one-off push to matching creators)
  - `carousel_slot` (homepage carousel)
- **Durations** (days): 1, 3, 7, 14 or 30 (`push_blast`: n/a).
- `BoostProduct { kind, name, durations, pricing: 'fixed'|'auction', gemsPerDay, minBidGemsPerDay?, slotsPerSegment, active }`
- **Fixed** price = gemsPerDay × days. **Auction**: a bid in gems/day ≥ min. Per segment (kind+category+city), the top `slotsPerSegment` bids are active and the rest wait (`status: 'queued'`). The winner pays its own bid (first-price). Unspent gems are refunded on end/cancel.
- **Source:** `gems` (debited from the wallet at purchase, held in a `boost_escrow` account and released to `gems_spent` daily) or `plan` (consumes `boostsIncludedPerMonth`).
- **Push blast:** creators matching category/city/tier who have not opted out (`UserSetting` `marketingPush != false`). Limits: max 1 per brand per 24 h, and each creator receives ≤ 2 blasts per 7 days. Response `{ recipients }`.
- **Feed integration:**
  - Sponsored items are inserted at positions 3, 10, 17… with `sponsored: true`, `boostId`, `label: 'Sponsored'`.
  - Frequency cap: the same boost is shown to the same viewer ≤ 3 times per 24 h (Redis). Impressions are logged server-side when served.
  - FeedItem gains `sponsored?: boolean`, `boostId?: string`, `urgent?: boolean`, `featured?: boolean`.
- **Tracking:** `POST boosts/:id/events { type: 'click'|'conversion' }` (public, optional auth, rate-limited). Conversion = apply, follow or save after a click within 24 h. Clients may send it; the server also records it automatically on apply, follow or save.

| Method + path | Auth | Request | Response |
|---|---|---|---|
| `GET boosts/products` | any authenticated | — | `BoostProduct[]` |
| `POST boosts` | brand_member `campaign.update` (campaign/page kinds), creator (creator_spotlight) | `{ kind, targetId, days?, category?, city?, pricing?: 'fixed'\|'auction', bidGemsPerDay?, source: 'gems'\|'plan', startsAt? }` | `201 Boost` · 402 `INSUFFICIENT_GEMS` · 429 `PUSH_LIMIT` |
| `GET boosts?status` | owner | — | `{ data: Boost[] }` |
| `POST boosts/:id/cancel` | owner | — | `Boost` (refunds the unused days) |
| `GET boosts/:id/analytics` | owner | — | `{ boost: Boost, totals: { impressions, clicks, conversions, ctr, cvr, gemsSpent, costPerClickGems }, daily: [{ date, impressions, clicks, conversions }] }` |
| `GET pages/suggested?limit(1-50, def 20)` | public (optional Bearer: excludes pages you follow) | — | `PageSummary[]` (boosted first with `sponsored: true`, then by followers) |
| `GET carousel` | public | — | `[{ boostId, kind, title, imageUrl, target: { type, id, slug? } }]` |
`Boost { id, kind, target: { type: 'campaign'|'page'|'creator', id, name }, status: 'queued'|'scheduled'|'active'|'ended'|'canceled', segment: { category?, city? }, pricing, bidGemsPerDay?, gemsPaid, gemsRefunded, source, startsAt, endsAt, impressions, clicks, conversions }`

### 19.4 Growth
- **Referrals (two-sided).** Every user has a code (`GET referrals/me` → `{ code, link, invited, rewarded, pendingRewards }`). After signup the app calls `POST referrals/redeem { code }` (within 7 days of account creation). The link format is `<PUBLIC_WEB_URL>/r/<code>`; clients keep the code from the deep link until signup completes.
  - Reward on the referee's first qualifying action (creator: first application; brand: first paid order or first published campaign): referrer gets 100 promo gems and referee gets 50 (settings `referrals.referrerGems` / `referrals.refereeGems`).
  - No self-referral. One redemption per referee. Device/IP duplicates are flagged.
- **Coupons:** `Coupon { code, kind: 'percent'|'flat', value, appliesTo: ('gem_pack'|'subscription'|'bundle'|'boost')[], planKeys?, firstPurchaseOnly, maxUses?, perUserLimit (default 1), startsAt?, endsAt?, active }`. `POST store/coupons/validate { code, item }` → `{ valid, discountPaise, reason? }`. Coupons apply at checkout and on IAP-verified orders only when the store offer code matches (otherwise they are ignored).
- **Bundles** are packs with `extras.boosts`. Each included boost is credited as promo gems equal to its list price (gemsPerDay × days, 180-day expiry), so the buyer chooses the target later via `POST boosts`.
- **Streaks:** `POST streaks/check-in` (once per IST day) → `{ current, longest, todayReward, nextMilestone }`. Day 1 = 2 promo gems. Milestones: 3 days → 10, 7 → 30, 14 → 60, 30 → 150. Missing a day resets the streak.
- **Achievements / missions:** `GET achievements` → `[{ key, title, description, progress, target, rewardGems, completedAt?, claimedAt? }]`. `POST achievements/:key/claim` → `{ rewardGems }`.
  - Creator: `complete_profile`, `connect_instagram`, `first_application`, `first_completed`, `five_completed`, `kyc_verified`, `first_review`.
  - Brand: `complete_profile`, `first_campaign`, `first_hire`, `first_review`, `create_page`.
  - Progress is evaluated on read.
- **Leaderboards:** `GET leaderboards/creators?category&period=30d|90d|all&limit` (public) → `[{ rank, creator: { id, name, handle, avatarUrl, tier, badgeTier }, score, completed, avgRating }]`. Score = completed × 10 + avgRating × weight; test data and suspended creators are excluded.
- **Offers:** `Offer { id, key, kind: 'limited_time'|'win_back'|'abandoned_checkout'|'first_purchase', title, body, couponCode?, packId?, planKey?, endsAt }`. `GET offers` returns the offers eligible for the caller:
  - `win_back`: subscription expired or canceled ≥ 14 days ago, or no purchase in 60 days after one before.
  - `abandoned_checkout`: an order created > 1 h ago and unpaid. The worker sends one reminder notification at 1 h and an offer at 24 h.
  - `first_purchase`: no paid orders.

### 19.5 Admin (permissions: `billing.read` for reads, `fee_rule.manage` for writes, `invoice.manage` for refunds)
- `GET|POST admin/store/plans`, `PATCH admin/store/plans/:id` (entitlements, trialDays, active), `PUT admin/store/plans/:id/prices` (`[{ period, pricePaise, appleProductId?, googleProductId?, active }]`)
- `GET|POST admin/store/packs`, `PATCH admin/store/packs/:id` (incl. `sale`)
- `GET|POST admin/store/coupons`, `PATCH admin/store/coupons/:id`
- `GET|POST admin/store/offers`, `PATCH admin/store/offers/:id`
- `GET admin/store/boost-products`, `PUT admin/store/boost-products/:kind`
- `GET admin/store/orders?status&channel&q&page&pageSize`, `POST admin/store/orders/:id/refund`
- `POST admin/store/gems/grant { subjectType, subjectId, amount, reason, promo: true }`
- `GET admin/store/subscriptions?status&planKey&page&pageSize`
- `GET admin/revenue?range=30d|90d|12m` → `{ mrrPaise, arrPaise, activeSubscriptions, trialing, churnRatePct /* subs canceled or expired in range ÷ active at range start */, arpuPaise /* revenue in range ÷ paying subjects */, ltvPaise /* ARPU per month ÷ monthly churn */, revenue: { totalPaise, subscriptionsPaise, gemsPaise, refundsPaise }, gemLiability: { paidOutstanding, promoOutstanding, valuePaise /* paid gems × avg paise per gem */ }, byPlan: [{ planKey, active, mrrPaise }], daily: [{ date, revenuePaise, newSubs, churned }] }`

### 19.6 Purchase channels and app-store compliance
- `purchaseChannel: 'web' | 'ios_iap' | 'android_play'`.
  - Mobile apps **must** buy digital goods (gems, subscriptions, bundles, boosts-by-money) through the store: iOS through StoreKit, Android through Play Billing.
  - Gems that are already owned can be spent anywhere.
  - Web uses Razorpay/Cashfree (`store/checkout`, `subscription/checkout`). `store/checkout` with a non-web channel returns 422 `USE_STORE_BILLING`.
  - Catalog items carry `appleProductId` / `googleProductId`.
- `POST store/iap/apple/verify { signedTransaction?: string, receiptData?: string, productId }` → `StoreOrder` (idempotent on Apple `transactionId`).
  - The server verifies through the App Store Server API. Base URL `APPLE_IAP_API_URL` (default `https://api.storekit.itunes.apple.com`, sandbox `APPLE_IAP_SANDBOX_URL`).
  - JWT auth: `APPLE_IAP_ISSUER_ID`, `APPLE_IAP_KEY_ID`, `APPLE_IAP_PRIVATE_KEY`, bundle `APPLE_IAP_BUNDLE_ID`.
  - Auto-renewable subscriptions map to a Subscription with `channel: 'ios_iap'`.
- `POST store/iap/google/verify { productId, purchaseToken, kind: 'product'|'subscription' }` → `StoreOrder` (idempotent on `purchaseToken`).
  - The server calls the Android Publisher API at `GOOGLE_PLAY_API_URL` (default `https://androidpublisher.googleapis.com`). Auth is a service-account JWT (`GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`) exchanged at `GOOGLE_OAUTH_TOKEN_URL`. Package `GOOGLE_PLAY_PACKAGE_NAME`.
  - Consumables are acknowledged and consumed after crediting.
- Store server notifications:
  - `POST webhooks/apple/notifications` (App Store Server Notifications v2, JWS verified)
  - `POST webhooks/google/rtdn` (Pub/Sub push, `GOOGLE_RTDN_TOKEN` query token)
  - Both handle renewals, refunds (gems reversed, subscription ended) and expirations.
- Local: `plugin/payments` emulates both APIs. Point the base URLs at it, as with every other provider. There is no mock code in `backend/`.

### 19.7 Notes for clients (2026-11-27)
- Feed sponsored items: every FeedItem has `urgent` and `featured` booleans. Sponsored items also carry `sponsored: true`, `boostId` and `label: 'Sponsored'`, and are placed at index 2, 9, 16… of the first page (not when `q` is set). Send `POST boosts/:id/events {type:'click'}` when the user opens a sponsored card. Conversions on apply, follow and save are recorded by the server.
- 402 `ENTITLEMENT_REQUIRED`: `error.details` is the `Paywall` object, so the client can show the upsell sheet directly.
- Plan entitlements are enforced on: brand page creation (Starter = 3 pages), branch requests (Growth+), analytics range > 30d (Plus/Growth+), CSV/PDF exports (Plus/Growth+), `POST ai/brief`, `GET insights/competitors`.
- `POST ai/brief` (brand_member only, entitlement `aiBriefWriter`, 200) **CHANGE (2026-11-27):** request `{ goal: awareness|sales|app_installs|launch|ugc, product, audience, tone: fun|premium|informative|emotional, deliverables?: string[], budgetPaise? }` → `{ title, brief, deliverables: string[], hashtags: string[], doAndDont: { do: string[], dont: string[] } }`. Generated by a pluggable provider (`AI_BRIEF_PROVIDER`); the default is a deterministic offline template (no external calls).
- `GET insights/competitors?category` → `{ category, windowDays: 90, campaigns, medianBudgetPaise, avgApplicantsPerCampaign, contentMix: [{ contentType, sharePct }], topBrands: [{ name, campaigns, avgBudgetPaise, applicants }] }`.
- Monthly credits from plans: `entitlements.monthlyCredits` is published but the monthly credit grant still uses the global allowance (100). Plan-based grants are a follow-up.

### 19.8 Credit packs (creators buy extra application credits, 2026-11-27)
- Credits have two buckets in the same `CreditWallet`: **free** (monthly allowance, topped up to `monthlyFree` on the 1st IST) and **bought** (never expires, not touched by the monthly reset). `balance = free + bought`. Applications spend free first, then bought. Refunds of application spend go back to free. New `CreditReason` value: `purchase`.
- `CreditPack { id, key, name, credits, gemsPrice, pricePaise /* INR, GST-inclusive */, appleProductId?, googleProductId?, active, sort }`. Seeded (idempotent, only if missing): `credits_10` (10 cr, 50 gems, ₹49), `credits_25` (25 cr, 110 gems, ₹99), `credits_60` (60 cr, 240 gems, ₹199), `credits_150` (150 cr, 550 gems, ₹449). Seeded IAP ids: apple `com.velvetpitch.app.<key>`, google `<key>` (consumables).
- `CreditBalance { free, bought, total, monthlyFree, usedThisMonth, resetsOn /* YYYY-MM-DD */ }`

| Method + path | Auth | Request | Response |
|---|---|---|---|
| `GET store/catalog` | any authenticated | (unchanged) | adds `creditPacks: CreditPack[]` (creators only; `[]` for brands; IAP channels filtered by product id) |
| `GET wallet` | any authenticated | — | creators: adds `credits: CreditBalance` (brands: field absent) |
| `POST credits/topup` | creator | header `Idempotency-Key` (required, 8–128 chars `[A-Za-z0-9_-:.]`); body `{ packKey: string, payWith: 'gems' }` | `201 { pack: CreditPack, gemsSpent, creditsAdded, credits: CreditBalance, gems: { paid, promo, total } }` · 402 `INSUFFICIENT_GEMS` · 404 pack · replay returns the same body with header `Idempotent-Replayed: true` |
| `POST store/checkout` | creator | `{ item: { type: 'credit_pack', id: <pack id or key> }, couponCode?, channel: 'web' }` | `201 Checkout`; after `store/checkout/verify` the order is `itemType: 'credit_pack'` and the bought credits are added (GST invoice as for gems) |
| `POST store/iap/apple/verify` / `store/iap/google/verify` | creator | `productId` = the pack's `appleProductId` / `googleProductId` (Google `kind: 'product'`) | `StoreOrder` (`itemType: 'credit_pack'`), credits added once per transaction |
- Gem spend and credit grant run in one DB transaction (gems ledger `kind: 'spend'` to `gems_spent`, label `Credits: <pack name>`). Coupons may target `appliesTo: ['credit_pack']`.
- Admin (`billing.read` / `fee_rule.manage`): `GET admin/store/credit-packs`, `POST admin/store/credit-packs { key, name, credits, gemsPrice, pricePaise, appleProductId?, googleProductId?, active?, sort? }`, `PATCH admin/store/credit-packs/:id` (same fields except `key`, all optional) → `CreditPack`.

## 20. Public creator profile & sharing (2026-11-28)
All routes under /v1. Zero comments in code.

| Method + path | Auth | Response |
|---|---|---|
| `GET creators/public/:handle` | none (optional bearer) · rate-limited (60/min/IP) | `PublicCreatorProfile` · 404 `NOT_FOUND` if unknown, suspended, banned, hidden or deleted |
| `GET creators/public/:handle/reviews?cursor&limit` | none (optional bearer) · rate-limited | `CursorList<Review>` (same shape as the existing creator reviews route) |
| `GET share/:kind/:id` | none · rate-limited | `{ url, title, image: string\|null }`; `kind` = `page` (id = page id or slug) · `creator` (id = creator id or handle) · `campaign` (id = campaign id) · 404 if not public |

`PublicCreatorProfile { id, handle, name, avatarUrl, coverUrl?, bio, category, city, tier, verified, badges: string[], stats: { followers, engagementRate, avgViews }, socials: [{ platform, handle, url, followers }], rating: { avg, count }, portfolio: PortfolioItem[] /* public items only */, recentCollabs: [{ campaignTitle, brandName, brandPageSlug: string|null, completedAt }], viewer?: { isSelf } }`
- `handle` is lowercased; lookup is case-insensitive. `viewer` is present only when a valid bearer is sent.
- **Privacy:** never returns email, phone, address, payout/bank, KYC, DOB, or contact info. Bios keep the masked-contact policy.
- Share URLs use `WEB_BASE_URL`: page → `/p/?slug=<slug>`, creator → `/c/?handle=<handle>`, campaign → `/campaigns/?id=<id>`.
- Web is static-export: the creator page is the query route `/c/?handle=`.
- Brand search: `GET search?type=creators|all` returns `creators: [{ id, handle, name, avatarUrl, category, tier, city, followers }]` for brand members and admins only (omitted for creators/anonymous), so brands can open `/c/?handle=`.

## 22. Network, stories, trending & suggestions (2026-11-28)
All routes under /v1. Zero comments. Schema: `backend/prisma/schema/social_network.prisma`. Module: `backend/src/modules/network`. Existing page follows (§17) unchanged.

### DTOs
```ts
NetworkActor { kind: 'creator'|'page', id, handle?: string /* creator */, slug?: string /* page */, name, avatarUrl: string|null, verified: boolean, category?: string, city?: string|null }
CreatorNetwork { followersCount, followingCount, following: boolean /* viewer follows */, isSelf: boolean, canFollow: boolean }
Story { id, author: NetworkActor, mediaUrl, mediaType: 'image'|'video', durationMs, caption: string|null,
  link: { type:'campaign'|'page', id, label, slug?: string } | null, createdAt, expiresAt, expired: boolean, seen: boolean,
  viewsCount?: number /* author only */ }
StoryRing { author: NetworkActor, stories: Story[] /* oldest first */, hasUnseen, latestAt }
Highlight { id, title, coverUrl: string|null, stories: Story[] }
TrendingCreator = NetworkActor & { rank, score, followers, newFollowers }
TrendingBrand = NetworkActor & { rank, score, followersCount, newFollowers }
TrendingHashtag { tag, rank, posts }
```
- A brand member acts as the active brand's first owned page (follows, stories, highlights). Story authors: creators, or pages the active brand manages (`pageId`, needs `brand.update`).

### Routes
| Method + path | Auth | Request | Response |
|---|---|---|---|
| `POST creators/:handle/follow` | creator, brand_member | — | `{ following: true, followersCount }` idempotent; 409 `CANNOT_FOLLOW_SELF`; notifies the creator (type `system`, deepLink `/c/?handle=`) on first follow |
| `DELETE creators/:handle/follow` | creator, brand_member | — | `{ following: false, followersCount }` |
| `GET creators/public/:handle/network` | public (optional Bearer) | — | `CreatorNetwork` |
| `GET creators/public/:handle/followers?cursor&limit` | public | — | `CursorList<NetworkActor>` newest first |
| `GET creators/public/:handle/following?cursor&limit` | public | — | `CursorList<NetworkActor>` (creators and pages) |
| `GET stories/strip` | public (optional Bearer) | — | `{ data: StoryRing[] }` followed authors first (unseen first), then popular; max 30 rings |
| `GET stories/author/:kind/:key` | public (optional Bearer) | kind `creator` (key = handle) or `page` (key = slug) | `{ data: Story[] }` active only |
| `GET stories/mine?pageId` | creator, brand_member | — | `{ data: Story[] }` last 30 days incl. expired, newest first, with viewsCount |
| `POST stories` | creator, brand_member | `{ mediaKey (upload purpose 'story'), mediaType:'image'\|'video', durationMs?(1000-15000), caption?(≤200), link?: {type, id}, pageId? (brand) }` | `201 Story` expires in 24h |
| `DELETE stories/:id` | author | — | `{ deleted: true }` |
| `POST stories/:id/view` | any authenticated | — | `{ seen: true }` idempotent |
| `GET stories/:id/viewers?cursor&limit` | author | — | `CursorList<NetworkActor> & { count }` |
| `GET highlights/:kind/:key` | public | — | `{ data: Highlight[] }` |
| `POST highlights` | creator, brand_member | `{ title(1-30), storyIds: uuid[] (1-50, own), pageId? }` | `201 Highlight` |
| `PATCH highlights/:id` | owner | `{ title?, storyIds? }` | `Highlight` |
| `DELETE highlights/:id` | owner | — | `{ deleted: true }` |
| `GET trending?kind=all\|creators\|brands\|hashtags&limit(1-50, def 10)` | public | — | `{ weekStart, creators: TrendingCreator[], brands: TrendingBrand[], hashtags: TrendingHashtag[] }` |
| `GET trending/cities` | public | — | `{ data: [{ city, creators }] }` top 20 |
| `GET trending/city/:city?limit` | public | — | `{ city, data: TrendingCreator[] }` city leaderboard (case-insensitive) |
| `GET creators/public/:handle/similar?limit(def 8)` | public (optional Bearer) | — | `{ data: NetworkActor[] }` category, city, shared followers |
| `GET pages/:slug/similar?limit` | public (optional Bearer) | — | `{ data: NetworkActor[] }` category, shared followers |
| `GET network/suggestions?limit` | creator, brand_member | — | `{ creators: NetworkActor[], pages: NetworkActor[] }` not yet followed |

- Upload purpose `story` added: public, image (jpeg/png/webp, ≤10MB) or video (mp4/mov, ≤50MB), creators and brand members.
- Worker: queue `notify`, job `stories-expire` every 15 min marks expired stories (`expired_at`); expired stories stay visible only inside highlights. Job `trending-weekly` (Mon 00:10 IST) snapshots ranks; the API computes live when no snapshot exists for the week.
- Web: `/c/?handle=` gains follow button, counts, followers/following sheet, highlights, similar creators, city rank; `/p/?slug=` gains stories ring, highlights, similar brands; feed gets stories strip + "Suggested for you"; search/discover gets Trending; `/trending/` page with city leaderboards. Flutter mirrors: StoriesStrip, StoryViewer route `/stories`, `/trending`, profile sections.

## 23. Messaging, content approval & shortlist board (2026-11-28)
Schema: backend/prisma/schema/collab_workflow.prisma. Module: backend/src/modules/workflow. Seed: backend/prisma/seed/workflow.seed.ts.
Models: `Conversation` (1:1 Application, opened on shortlist/accept; `brandLastReadAt`, `creatorLastReadAt`, `brandTypingAt`, `creatorTypingAt`, `blockedBy` 'brand'|'creator'|null), `Message` (`senderSide`, `body` masked, `bodyMasked`, `kind` text|image|file|brief, `attachmentKey`, `attachmentName`, `attachmentType`), `ContentDraft` (application + `deliverableId?`, `version`, `caption`, `mediaKeys[]`, `status` in_review|changes_requested|approved|superseded), `DraftComment` (`body`, `timestampSec?`, `side`), `BoardCard` (applicationId PK, `hiredAt?`, `position`).
Upload purpose added: `message_attachment` (images, pdf, mp4; private; creator + brand_member). Drafts use `content_proof`.
Masking: message bodies go through ModerationService.scan (phone/email masked) until the application is hired (BoardCard.hiredAt) or status ≥ content_submitted. Attachment URLs are short-lived presigned GETs.
Realtime: polling (no existing SSE/WS). Clients poll `GET …/conversations/:id/messages?after=<iso>` every 4s on thread, `GET …/inbox/unread` every 30s for nav badge. Typing: `POST …/typing` (TTL 6s), returned as `counterpartTyping`.
Endpoints (creator = `/v1/creator/…`, brand = `/v1/brand/…`, same shapes):
- `GET conversations` → `{data: ConversationSummary[]}` {id, applicationId, campaignTitle, counterpartName, counterpartAvatarUrl, lastMessage, lastMessageAt, unread, blocked}
- `GET conversations/unread` → `{count}`
- `GET conversations/:id` → summary + `{counterpartLastReadAt, counterpartTyping, canSend}`
- `GET conversations/:id/messages?after&before&limit` → `{data: Message[]}` {id, side, mine, kind, body, masked, attachmentUrl, attachmentName, attachmentType, createdAt}
- `POST conversations/:id/messages` {body?, attachmentKey?, attachmentName?, kind?} ; `POST conversations/:id/read` ; `POST conversations/:id/typing` ; `POST conversations/:id/block` {blocked:boolean} ; `POST conversations/:id/report` {reason, details?} (files Report on counterpart creator/brand)
- brand only `POST conversations/:id/brief` sends campaign brief as a `brief` message.
Content approval (draft review sits inside status `shortlisted`; approval keeps status; creator then uses existing `POST creator/applications/:id/submissions` for the live link → `content_submitted`, tracked post as today):
- `GET {creator|brand}/applications/:id/drafts` → `{deliverables:[{id,label}], data: Draft[]}` Draft {id, deliverableId, version, caption, media:[{url,type}], status, createdAt, comments:[{id, side, body, timestampSec, createdAt}]}
- creator `POST creator/applications/:id/drafts` {deliverableId?, caption, mediaKeys[]} (supersedes previous open version of that deliverable)
- `POST {creator|brand}/drafts/:draftId/comments` {body, timestampSec?}
- brand `POST brand/drafts/:draftId/request-changes` {note} ; `POST brand/drafts/:draftId/approve`
Board: `GET brand/campaigns/:id/board?q&tier&city` → `{columns:{applied,shortlisted,hired,content,done}: BoardCard[]}` card {applicationId, creatorId, name, handle, avatarUrl, tier, city, followers, status, hiredAt, draftStatus, unread, appliedAt}.
Column mapping: applied = applied|under_review; shortlisted = shortlisted w/o hiredAt; hired = shortlisted with hiredAt; content = content_submitted; done = live|completed. Rejected/withdrawn hidden.
`POST brand/board/move` {applicationIds[], to: shortlisted|hired|rejected} — uses ApplicationsService.decide (applied→shortlisted), sets hiredAt for hired. Content/done are creator/system driven (not drop targets).
Web routes: creator `/creator/messages`, `/creator/messages/thread?id=`, drafts in `/creator/applications/drafts?id=`; brand `/messages`, `/messages/thread?id=`, `/campaigns/board?id=`, `/applicants/drafts?id=`. Flutter: `/messages`, `/messages/:id`, `/applications/:id/drafts`.

## 21. Posts, engagement & mentions (2026-11-28)
All routes under /v1. Schema: `backend/prisma/schema/social_posts.prisma` (`social_posts`, `social_post_reactions`, `social_comments`). Module: `backend/src/modules/social/`. All text goes through the contact-mask scan before storage. Hidden (report auto-hide), deleted, or posts by suspended/terminated pages/creators are excluded everywhere.

- Authors: a **creator** posts as themself; a **brand member** posts as a Brand Page (`asPageId`) whose account role for the active brand is `owner|editor` (analyst → 403 `FORBIDDEN`). Edit/delete: same rule (creator owns; any owner/editor brand of the page).
- Media: presign with new upload purpose **`post_media`** (public; jpeg/png/webp/heic ≤10 MB or mp4/quicktime ≤100 MB; creator + brand_member). A post has up to 10 images **or** exactly 1 video (422 `INVALID_MEDIA`).
- Reactions: one per user per post, `type: like|heart|fire|heart_eyes|clap|laugh` (❤️ heart, 🔥 fire, 😍 heart_eyes, 👏 clap, 😂 laugh). Re-PUT replaces the type.
- Comments: 1 level of replies (`parentId` must be a top-level comment of the same post, else 422 `INVALID_PARENT`). Text 1–1000. A brand member comments as `asPageId` (any role on the page) or, if omitted, as their first managed page. Delete: the comment author, or an owner/editor of the post's page, or the post's creator author.
- Mentions: `@token` in post/comment text (`[a-z0-9._-]{2,60}`, case-insensitive). Resolved to a creator handle first, else a page slug. Unresolved tokens stay plain text. Mentioned creator's user / the page's owner+editor brand members get a `social` notification (not for self-mentions; once per entity per post/comment).
- Notifications: new NotificationType **`social`**, deepLink `/posts/?id=<postId>`. Likes/reactions, comments and replies on your post (and replies to your comment) are **batched**: while an unread notification for the same `(recipient, kind, postId|commentId)` exists from the last 24h it is updated in place, e.g. title "New likes", body "Neha and 4 others reacted to your post". `data: { groupKey, postId, count }`.
- Reports: §18.3 `targetType` gains `post` and `comment` (auto-hide applies to both).
- Share: `GET share/post/:id` → `{ url: WEB_BASE_URL + '/posts/?id=<id>', title, image }`. Each call increments `counts.shares`.
- Rate limits (per user): create/edit post 10/min, comments 20/min, reactions 60/min, mention suggest 60/min.

```ts
PostAuthor { type: 'page'|'creator', id, key /* slug or handle */, name, avatarUrl: string|null, avatarFallback: { initials, hue }, verified: boolean }
PostMedia { type: 'image'|'video', url, key }
Mention { type: 'page'|'creator', id, key, name }
Post { id, author: PostAuthor, text, media: PostMedia[], campaign: { id, title, coverUrl: string|null } | null, mentions: Mention[],
  counts: { reactions, comments, shares, byType: Record<ReactionType, number> },
  viewer: { reaction: ReactionType|null, canEdit: boolean } /* false/null when anonymous */, createdAt, editedAt: string|null }
Comment { id, postId, parentId: string|null, author: PostAuthor | { type: 'user', id, key: '', name, avatarUrl, avatarFallback, verified: false },
  text, mentions: Mention[], repliesCount, replies?: Comment[] /* first 3, top-level only */, viewer: { canDelete }, createdAt }
MentionSuggestion { type: 'page'|'creator', id, key, name, avatarUrl: string|null, verified }
```

| Method + path | Auth | Request | Response |
|---|---|---|---|
| `GET posts/feed?cursor&limit(1-50, def 20)` | public (optional Bearer) | — | `CursorList<Post>` newest first. Clients interleave: 1 post after every 3 campaign cards of `GET feed` |
| `GET posts?page=<slug>` \| `?creator=<handle>` `&cursor&limit` | public | — | `CursorList<Post>` (the "Posts" tab) |
| `GET posts/:id` | public | — | `Post` · 404 |
| `POST posts` | creator \| brand_member | `{ asPageId?: uuid /* required for brand */, text: string(0-3000), mediaKeys?: string[] (≤10), campaignId?: uuid /* live campaign; brand: of a brand managing the page */ }` (text or media required) | `201 Post` |
| `PATCH posts/:id` | author rule | `{ text?, mediaKeys?, campaignId?: uuid\|null }` | `Post` (sets `editedAt`) |
| `DELETE posts/:id` | author rule | — | `{ deleted: true }` |
| `PUT posts/:id/reaction` | authenticated | `{ type: ReactionType }` | `{ reaction, counts }` |
| `DELETE posts/:id/reaction` | authenticated | — | `{ reaction: null, counts }` |
| `GET posts/:id/comments?cursor&limit` | public | — | `CursorList<Comment>` top-level, oldest first, each with `replies` (first 3) |
| `GET comments/:id/replies?cursor&limit` | public | — | `CursorList<Comment>` oldest first |
| `POST posts/:id/comments` | authenticated (creator \| brand_member) | `{ text, parentId?: uuid, asPageId?: uuid }` | `201 Comment` |
| `DELETE comments/:id` | comment author \| post owner | — | `{ deleted: true }` |
| `GET mentions/suggest?q(1-60)&limit(1-10, def 6)` | authenticated | — | `{ data: MentionSuggestion[] }` creators by handle/name prefix, pages by slug/name prefix |

Web: Posts tab on `/p/?slug=` and `/c/?handle=`; post detail `/posts/?id=`; composer for creators (creator area) and brand pages (brand page manage). Flutter: same tabs + `/posts/:id` detail + composer sheet.

## 24. Matching, smart search, alerts & two-way trust (2026-11-28)
Module `backend/src/modules/discovery`, schema `discovery.prisma` (`SavedSearch`, `SavedSearchHit`, `CreatorRate`, `CreatorAudience`, `ShowcaseOptOut`). All routes under /v1. Money in paise.

### 24.1 Match score (deterministic, 0–100)
Weights: category 30 (exact 30, none required 20, else 0) · city 15 (any-location or no list 15, listed city 15, same state 8, else 0) · followers 20 (≥ minFollowers and tier allowed 20; within 70% of min 10; else 0; no min 20) · engagement 15 (≥ minEngagement 15, ≥ 70% 8; no min: min(15, ER·3)) · rating 10 (avg/5·10, no reviews 6) · completion 10 (completed/(shortlisted+content_submitted+live+completed) ·10, no history 6). Result `Match { score, label: 'great'|'good'|'fair'|'low' (≥85/≥70/≥50/else), reasons: [{ key, label, points, max, ok }] }`.
| Route | Auth | Returns |
|---|---|---|
| `POST match/campaigns` `{ campaignIds: uuid[≤50] }` | creator | `{ data: { [campaignId]: Match } }` |
| `GET match/feed?limit` | creator | `{ data: (FeedItem & { match: Match })[] }` live campaigns sorted by score desc |
| `GET match/campaigns/:id` | creator | `Match` (why-this-match sheet) |
| `GET brand/campaigns/:id/matches` | brand_member `application.read` | `{ data: { [applicationId]: Match & { creatorId } } }` |

### 24.2 Smart creator search (extends `GET search`)
`type=creators` makes `q` optional. New optional query params: `category, city, minFollowers, maxFollowers, minEngagement, tier (csv), verified=true, minPrice, maxPrice (paise, from CreatorRate min/Creator.ratePaise), gender=female|male (audience majority ≥55%), age=13-17|18-24|25-34|35-44|45+ (top band), language, sort=relevance|followers|engagement|price_low|price_high|trust`. Creator rows gain `engagementRate, verified, priceFromPaise|null, trustScore|null, languages: string[]`. Brand/admin only (unchanged).

### 24.3 Saved searches & alerts
`SavedSearch { id, kind: 'campaigns'|'creators', name, filters: object, alerts: boolean, newCount, lastNotifiedAt|null, createdAt }`. Creators may only save `campaigns`, brands only `creators`.
`GET saved-searches` · `POST saved-searches { kind, name(1..60), filters, alerts? }` (max 20 → 409 `LIMIT_REACHED`) · `PATCH saved-searches/:id { name?, alerts? }` · `DELETE saved-searches/:id` · `GET saved-searches/:id/results` → `{ data: FeedItem[] | CreatorRow[] }` (marks seen, newCount=0).
Worker job `discovery:saved-search-alerts` every 30 min: for alerts=true, new matches since last run that were not yet notified (`SavedSearchHit`) produce one in-app notification per search (`new_campaign` for creators, `system` for brands, `data: { savedSearchId }`) plus the push channel. Campaign filters: `category, type, contentType, city, minBudget, q`.

### 24.4 Rate card + suggestions
`GET creator/rate-card` → `{ data: CreatorRate[] }`; `PUT creator/rate-card { items: [{ deliverable: 'reel'|'post'|'story'|'video'|'ugc'|'live', minPaise, maxPaise? }] }` (replaces). `GET creator/rate-card/suggestions` → `{ band, engagementRate, category, sample, items: [{ deliverable, lowPaise, midPaise, highPaise, basis }] }`. Basis: per-slot budget (budgetPaise/slots) of campaigns in the same category, scaled by follower band and engagement multiplier (ER/3 clamped 0.7–1.4); falls back to a tier baseline table when <3 samples. Content type multipliers reel 1, post 0.6, story 0.35, video 1.6, ugc 0.8, live 1.2.

### 24.5 Unified trust score
`GET trust/creators/:id` (public) and `GET trust/brands/:id` · `GET trust/pages/:slug` (public) → `TrustSummary { score: 0–100|null, band: 'excellent'|'good'|'fair'|'new', rating: { average|null, count }, breakdown: [{ key, label, value: 0–5 | pct, weight }], completedCollabs }`. Creator: quality/timeliness/professionalism (from brand→creator reviews) 60% + completion rate 25% + verification 15%. Brand: paymentTimeliness/briefClarity/communication (creator→brand reviews, existing `POST creator/applications/:id/review`) 60% + paid-on-time rate (payouts settled) 25% + verification 15%. `null` score with <1 review → band `new`. Reuses `ReviewsService` aggregates; no new review table.

### 24.6 Collab showcase
`GET showcase/creators/:id` · `GET showcase/pages/:slug` (public) → `{ data: [{ applicationId, campaignTitle, brandName, creatorName, creatorHandle, coverUrl, completedAt, reach, engagement, posts }] }` completed applications, excluding opt-outs and hidden/test data. Reach/engagement = latest PostMetricSnapshot sums. `GET showcase/mine` (creator or brand) lists own completed collabs with `hidden`; `PUT showcase/:applicationId { hidden: boolean }` per side (either side hiding removes it everywhere).

### 24.7 UI
Web: feed cards + campaign detail show `NN% match` chip, sort "Best match", why-this-match sheet; brand applicants show chip + sort by match; `/creators/search` (brand) filter panel + save search; `/saved-searches` both sides; creator `/creator/rate-card` editor with suggestions; trust card + showcase on page and creator profile; showcase manage toggles. Flutter parity: same screens/routes `/saved-searches`, `/rate-card`, `/creator-search`.

## 25. Creator tools: media kit, calendar, earnings, link-in-bio, profile flair (2026-11-28)
All routes under /v1. Creator routes are `@Kinds('creator')`. Schema: `backend/prisma/schema/creator_tools.prisma` (no FKs into other areas; ids only). Module: `backend/src/modules/creatortools`. Zero comments.

### 25.1 Media kit
| Method + path | Auth | Response |
|---|---|---|
| `GET creator-tools/media-kit` | creator | `MediaKit` |
| `POST creator-tools/media-kit/regenerate` (200) | creator | `MediaKit` (renders the PDF via the money `PdfRendererService`, template `media-kit.html`; 503 `PDF_UNAVAILABLE` if the renderer is down, the web version still works) |
| `GET creator-tools/public/media-kit/:token` | none · 60/min/IP | `MediaKitData` (web version) |

`MediaKit { token, shareUrl /* WEB_BASE_URL/mk/?t=<token> */, pdfUrl: string|null /* presigned 15 min */, generatedAt: string|null, data: MediaKitData }`
`MediaKitData { creator: { name, handle, avatarUrl, coverUrl, bio, category, city, tier, verified }, stats: { followers, engagementRate, avgViews, collabs, rating, ratingCount }, audience: { platforms: [{ platform, followers }], languages: string[] }, rateCard: [{ label, pricePaise }], portfolio: PortfolioItem[] /* top 6 */, pastCollabs: [{ campaignTitle, brandName, completedAt }], flair: Flair, contactUrl /* WEB_BASE_URL/c/?handle=<handle> — contact via platform only */ }`. Never contains email/phone.

### 25.2 Content calendar
| Method + path | Auth | Response |
|---|---|---|
| `GET creator-tools/calendar?from&to` (ISO dates, max 120 days) | creator | `{ items: CalendarItem[] }` |
| `POST creator-tools/calendar` `{ title, notes?, kind: planned_post\|reminder, platform?, startsAt, allDay?, remindMinutesBefore? }` (201) | creator | `CalendarItem` |
| `PATCH creator-tools/calendar/:id` (same fields optional + `done?`) | creator | `CalendarItem` |
| `DELETE creator-tools/calendar/:id` (204) | creator | — |
| `GET creator-tools/calendar/feed` | creator | `{ url, token }` (`url` = `<PUBLIC_API_URL>/v1/creator-tools/ics/<token>.ics`) |
| `POST creator-tools/calendar/feed/rotate` (200) | creator | `{ url, token }` |
| `GET creator-tools/ics/:token.ics` | none | `text/calendar` |

`CalendarItem { id, source: deliverable|planned_post|reminder, title, notes: string|null, platform: string|null, startsAt, allDay, done, remindAt: string|null, applicationId: string|null, campaignId: string|null, brandName: string|null }`. Deliverables come from applications in `shortlisted|content_submitted|live` (due = campaign `deadline`, id `app:<applicationId>`, read-only). Worker `notify/creator-calendar-reminders` (every 15 min) sends `reminder` notifications for due `remindAt` entries and deliverables due in 48h/24h (deduped).

### 25.3 Earnings
| Method + path | Auth | Response |
|---|---|---|
| `GET creator-tools/earnings?fy=2026-27` | creator | `Earnings` |
| `GET creator-tools/earnings/export?fy&format=csv\|pdf` | creator | file download (`text/csv` or `application/pdf`) |

`Earnings { fy, fys: string[], totals: { grossPaise, commissionPaise, tdsPaise, netPaise, paidPaise, pendingPaise }, monthly: [{ month: 'YYYY-MM', grossPaise, netPaise, paidPaise, pendingPaise }], byBrand: [{ brandName, count, grossPaise, netPaise }], tax: { tdsPaise, tdsBySection: [{ section, paise }], gstInvoicedPaise, invoicedPaise, invoiceCount }, payouts: [{ id, campaignTitle, brandName, status, grossPaise, tdsPaise, netPaise, paidAt, expectedAt }] }`. Computed from `payouts` + creator `invoices` only (no new ledger). Pending = `queued|processing|on_hold|...` (anything not `paid` and not `failed/cancelled`).

### 25.4 Link-in-bio
| Method + path | Auth | Response |
|---|---|---|
| `GET creator-tools/bio` | creator | `{ theme, themesAllowed: boolean, themes: string[], links: BioLink[] }` |
| `POST creator-tools/bio/links` `{ title, url }` (201, max 30) | creator | `BioLink` |
| `PATCH creator-tools/bio/links/:id` `{ title?, url?, active? }` | creator | `BioLink` |
| `DELETE creator-tools/bio/links/:id` (204) | creator | — |
| `PUT creator-tools/bio/links/order` `{ ids: string[] }` | creator | `{ links: BioLink[] }` |
| `PUT creator-tools/bio/theme` `{ theme }` | creator | `{ theme }` · 402 `ENTITLEMENT_REQUIRED` for non-`velvet` themes without `profileThemes` |
| `GET creator-tools/bio/analytics?days=30` | creator | `{ total, days: [{ day, clicks }], links: [{ id, title, clicks }] }` |
| `GET creator-tools/public/bio/:handle` | none · 60/min | `{ theme, links: [{ id, title, url }], flair: Flair }` |
| `POST creator-tools/public/bio/links/:id/click` (204) | none · 60/min | — |

`BioLink { id, title, url, position, active, clicks }`. Themes: `velvet` (free), `noir`, `rose_gold`, `aurora`, `pearl`. URLs must be http(s). Web `/c/?handle=` renders links + theme; clicks go through the click endpoint then open the URL.

### 25.5 Profile flair
| Method + path | Auth | Response |
|---|---|---|
| `GET creator-tools/flair?ids=<creatorId,...>` (max 100) | any authenticated | `{ items: { [creatorId]: Flair } }` |

`Flair { pro: boolean /* active paid creator subscription (creator_plus/creator_pro) */, streak: number /* current streak, shown when ≥3 */, achievements: [{ key, title }] /* completed */ }`. Shown on public profile, link-in-bio, campaign applicant lists and creator cards.

## 28. Platform quality: deep links, i18n, offline, a11y, perf, monitoring (2026-11-28)

Backend module `backend/src/modules/platform` (schema `platform.prisma`).
- `GET /.well-known/apple-app-site-association` and `GET /.well-known/assetlinks.json` (public, version-neutral, JSON). appID `KMB8X25NUH.com.velvetpitch.app`; Android package `com.velvetpitch.app`, SHA-256 fingerprints from env `ANDROID_CERT_SHA256` (comma list). Paths: `/c/*`, `/p/*`, `/posts/*`, `/campaigns/*`, `/creator/campaigns/*`, `/messages/*`, `/creator/messages/*`.
- `PATCH /v1/me/locale` body `{ locale: 'en'|'hi'|'mr'|'ta'|'te'|'bn' }` → `{ locale }`; persists `User.locale` (existing column). `GET /v1/me/locale` → `{ locale }`.
- `POST /v1/telemetry/errors` (public, optional auth, throttled 30/min/IP) body `{ platform: 'flutter'|'web', message, stack?, url?, release?, context? }` (message ≤2000, stack ≤16000). Server scrubs emails, phone numbers, bearer tokens, JWTs, long digit runs before storing `ClientError` (fingerprint = hash(platform+message head)). → `202 { ok: true }`.
- `GET /v1/admin/system/errors?platform&q&cursor&limit` (admin, `audit.read`) → `{ items: ClientError[], nextCursor }`; admin web page System → Errors at `/admin/system/errors/`.
- Deep link URL → app route map: `/c/?handle=X` → creator public profile; `/p/?slug=X` → page; `/posts/?id=X` → post; `/campaigns/?id=X` / `/creator/campaigns/?id=X` → campaign detail; `/messages/?thread=X` → messages. Domain to set: `APP_LINK_DOMAIN` (default `velvetpitch.app`) in iOS `Runner.entitlements` and Android manifest.
- i18n: locales en, hi, mr, ta, te, bn. Flutter ARB under `lib/l10n`; web dictionary provider in `apps/brand/src/i18n`. English fallback for missing keys.
- Flutter offline: JSON cache in shared_preferences for feed, profile, applications, messages; offline banner; outbox queue for likes/comments/messages flushed on reconnect.

## 29. Trust: audience quality, payment protection, fast verification (2026-11-28)
Schema: backend/prisma/schema/trust_safety.prisma. Module: backend/src/modules/trustsafety. Seed: backend/prisma/seed/trustsafety.seed.ts.

### 29.1 Audience quality (heuristic, no external calls)
Model `AudienceQuality` (creatorId PK, score 0–100, band high|medium|low, flags[], signals Json, reviewStatus none|pending|cleared|confirmed, reviewNote, computedAt).
Inputs (all local): `FollowerDaily` (growth spikes > 4 robust z / > 8% day, drops > 3%/day), `ProfileSnapshot` (avg likes/comments, ER), `TierBenchmark` (platform+tier ER median/p10; fallback constants), `TrackedPost`+`PostMetricSnapshot` (views ≫ followers, likes ≫ views, zero comments with high likes), `Creator.followers/engagementRate/tier`.
Flags: `growth_spike`, `sudden_drop`, `low_engagement`, `abnormally_high_engagement`, `low_comment_ratio`, `suspicious_post_metrics`, `insufficient_data`. Score = 100 − Σ penalties (clamped). Band: ≥75 high, ≥50 medium, else low. Low score → reviewStatus `pending` (admin queue).
Real data: when Meta/YouTube insights ingest via intel module, FollowerDaily/ProfileSnapshot/PostMetricSnapshot fill automatically; adding a provider = writing those rows (or `signals.external` audience-authenticity % from a vendor) — the scorer reads only those tables.
Worker: `trustsafety.audience` daily 03:15 IST recomputes all active creators.
- `GET brand/creators/:creatorId/audience-quality` (brand_member) → `AudienceQualityDto { creatorId, score, band, flags:[{key,label,severity}], signals, computedAt }`
- `GET creator/audience-quality` (creator, own)
- `GET admin/trust/audience?status=pending|cleared|confirmed|all&page` (admin `creator.read`) → `{data: (AudienceQualityDto & {creatorName, handle, reviewStatus})[], meta}`
- `POST admin/trust/audience/:creatorId/review` {decision: cleared|confirmed, note?} (admin `creator.update`); `POST admin/trust/audience/:creatorId/recompute`

### 29.2 Payment protection (escrow on existing PaymentOrder / Payout)
Model `EscrowHold` (applicationId unique, campaignId, brandId, creatorId, amountPaise, releasedPaise, refundedPaise, status awaiting_funding|funded|disputed|released|refunded|split|cancelled, paymentOrderId → `PaymentOrder` kind `escrow` (no invoice; not auto-allocated to invoices), payoutId → `Payout` created on release with `applicationId` set so the later completion payout is not duplicated, autoReleaseAt = fundedAt + `ESCROW_AUTO_RELEASE_DAYS` (default 7) after draft approval), `EscrowEvent` timeline, `EscrowDispute`.
Release triggers: brand draft approval (§23) detected by worker / on read → release; or autoReleaseAt passed without open dispute. Release creates the creator payout via the existing payout breakdown (commission, TDS) and the existing batch/payout cycle pays it. Refund uses the gateway refund of the escrow order. All money mutations run in `$transaction` with row lock on the hold, idempotency key per action, and audit entries `escrow.*`.
- brand `POST brand/applications/:id/escrow/fund` {amountPaise?, idempotencyKey} → `{escrow: EscrowDto, checkout: CheckoutPayload}`; `POST brand/escrow/:id/verify` {orderId, paymentId?, signature?} → EscrowDto; `GET brand/escrow?campaignId` → `{data: EscrowDto[]}`; `GET brand/escrow/:id`; `POST brand/escrow/:id/release`; `POST brand/escrow/:id/dispute` {reason, details?}
- creator `GET creator/escrow` ; `GET creator/escrow/:id` ; `POST creator/escrow/:id/dispute`
- `GET brand/campaigns/:id/protection` / public flag: `{protected:boolean, funded:number, total:number}` → "Payment protected" badge
- admin (`application.decide`): `GET admin/escrow?status`, `GET admin/escrow/:id`, `POST admin/escrow/:id/resolve` {resolution: refund|release|split, creatorSharePaise?, note}
`EscrowDto { id, applicationId, campaignId, campaignTitle, creatorName, brandName, amountPaise, releasedPaise, refundedPaise, status, fundedAt, autoReleaseAt, releasedAt, payoutId, dispute?: {id, raisedBy, reason, details, status, resolution, creatorSharePaise, note, createdAt, resolvedAt}, timeline: [{kind, label, actorType, note, amountPaise, at}] }`
Worker: `trustsafety.escrow` every 15 min: sync funding, approval → release, auto-release.

### 29.3 Fast brand verification
Model `BrandVerificationRequest` (brandId, gstin, cin?, documents [{type: gst_certificate|cin|trade, key, name}], checks Json, status pending|auto_approved|approved|rejected, provider result, reason). Upload purpose `brand_document` (private; pdf/images; brand_member).
Checks: GSTIN regex `^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$` + mod-36 checksum + valid state code; CIN regex `^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$`; optional provider via existing `kyc_gstin` route (Cashfree secure-id against the local emulator) — legal name match. All pass + provider active → `auto_approved`: Brand.verified/gstin/legalName set (feeds §18.5 `kycOrGstVerified`). Else admin queue.
- brand `GET brand/trust-verification` → `{latest: BrandVerificationDto|null, verified}`; `POST brand/trust-verification` {gstin, cin?, legalName?, documents[]}; `POST brand/trust-verification/check-gstin` {gstin} → `{valid, checksumOk, stateCode, reason?}`
- admin (`brand.verify`): `GET admin/trust/verifications?status`, `POST admin/trust/verifications/:id/{approve|reject}` {reason?}, `GET admin/trust/verifications/:id/documents/:index` → `{url}`
UI: web brand `/trust/verify`, `/payments/protection` (escrow list), `/payments/protection/detail?id=`; creator `/creator/payments/protection`, `/creator/payments/protection/detail?id=`; Audience quality card on applicant and creator profile views. Admin `/trust/audience`, `/trust/escrow`, `/trust/verifications`. Flutter: `/trust/verify`, `/escrow`, `/escrow/:id`, audience card widget.

## 26. Brand tools: templates, ROI analytics, agencies (2026-11-28)
All routes under /v1, `@Kinds('brand_member')`, `@BrandScoped()` (active brand = JWT `bid`, switched via existing `POST auth/switch-brand`; nothing new resolves the brand). Schema: `backend/prisma/schema/brand_tools.prisma`. Module: `backend/src/modules/brandtools`. Zero comments.

### 26.1 Templates & duplicate
| Method + path | Perm | Response |
|---|---|---|
| `GET brand/templates?scope=mine\|starter&category=` | campaign.read | `{ items: CampaignTemplate[], categories: string[] }` |
| `POST brand/templates` `{ campaignId, name, description? }` (201) | campaign.create | `CampaignTemplate` |
| `DELETE brand/templates/:id` (204, own only) | campaign.create | — |
| `POST brand/templates/:id/use` `{ title?, deadline? }` (201) | campaign.create | `{ campaignId }` (draft) |
| `POST brand/campaigns/:id/duplicate` (201) | campaign.create | `{ campaignId }` (draft "<title> (copy)") |

`CampaignTemplate { id, name, description, categoryKey|null, starter: boolean, usageCount, createdAt, brief: { title, type, contentType, guidelines, budgetPaise|null, productValuePaise|null, slots, deliverables: [{label, contentType|null, quantity|null}], criteria: { categoryKey|null, minFollowers|null, minEngagement|null, anyLocation, tiers[], languages[], locations[] } } }`. Copies brief, deliverables, budget, criteria; never applicants/posts/payments. Starter gallery = templates with `brandId null` (seeded per category). Draft deadline defaults to today+30d.

### 26.2 ROI analytics
| Method + path | Perm | Response |
|---|---|---|
| `GET brand/roi?range=30d\|90d\|12m` | report.read | `BrandRoi` |
| `GET brand/roi/campaigns/:id` | report.read | `CampaignRoi` |
| `POST brand/roi/export` `{ format: csv\|pdf, campaignId?, range? }` | report.read + entitlement (`bodyFormat` → exportCsv/exportPdf, 402 paywall) | file download |

`RoiTotals { spendPaise, reach, impressions, engagement, posts, creators, cpePaise|null, cpmReachPaise|null /* per 1k reach */, engagementRate }`.
`BrandRoi { range, totals: RoiTotals, timeline: [{date, spendPaise, reach, impressions, engagement}], campaigns: [{id, title, status, totals: RoiTotals}], topCreators: [{creatorId, name, handle, avatarUrl, posts, reach, engagement, spendPaise, cpePaise}], topContent: [{trackedPostId, url, platform, creatorName, reach, impressions, engagement, engagementRate}], benchmark: Benchmark }`.
`CampaignRoi { campaign: {id, title, status, categoryKey}, totals, timeline, topCreators, topContent, benchmark }`.
`Benchmark { categoryKey, sampleBrands, available: boolean /* false when < 3 other brands */, engagementRate|null, cpePaise|null, cpmReachPaise|null, delta: { engagementRate|null, cpePaise|null, cpmReachPaise|null } }` — anonymized medians over other brands in the same category; never ids/names.
Sources: `campaign_metrics_daily` (views→impressions, reach, engagement, spend), latest `post_metric_snapshots` per `tracked_posts`, `payouts.grossPaise` (spend fallback when daily spend is 0).

### 26.3 Agencies & multi-brand
Model `BrandAgencyGrant { brandId, email, userId?, agencyName, permissions: PermissionKey[], invitedById, revokedAt }` (unique brandId+email). An agency member is a normal `BrandMember` (via existing team invites); effective permissions for that brand = role permissions ∩ grant permissions (applied in `JwtAuthGuard` via `AbilityFactory.scopeToBrand`). Grant links to the user lazily by email on first request.
| Method + path | Perm | Response |
|---|---|---|
| `GET brand/agency/brands` | brand.read | `{ items: [{ brandId, name, logoUrl, categoryKey, role, active, agency: {agencyName, permissions}|null, stats: {activeCampaigns, spend30dPaise, reach30d} }] }` (all brands of the caller) |
| `GET brand/agency/grants` | team.manage | `{ items: AgencyGrant[], permissionOptions: PermissionKey[] }` |
| `POST brand/agency/invites` `{ email, agencyName, role: campaign_manager\|analyst, permissions[] }` (201) | team.manage | `AgencyGrant` (sends the existing team invite) |
| `PATCH brand/agency/grants/:id` `{ permissions[] }` | team.manage | `AgencyGrant` |
| `DELETE brand/agency/grants/:id` (204, revokes grant + removes member) | team.manage | — |
`AgencyGrant { id, email, agencyName, permissions, userId|null, name|null, joined: boolean, createdAt }`.
UI: web header `BrandSwitcher` (all brands, uses switch-brand), `/campaigns/templates`, `/roi`, `/roi/campaign?id=`, `/team/agency`, `/agency` (portfolio). Flutter: switcher sheet in brand shell, `/brand/templates`, `/brand/roi`, `/brand/roi/:id`, `/brand/agency`, `/brand/agency/access`.
Seed: `agency@velvetpitch.dev` (password as other demo users) managing 3 demo brands.

## 27. Push notifications, sponsored placements & seasonal growth (2026-11-28)
Schema: backend/prisma/schema/growth_push.prisma. Module: backend/src/modules/growthpush. Seed: backend/prisma/seed/growthpush.seed.ts. Admin reads `billing.read`, writes `fee_rule.manage`.

### 27.1 Push
- Providers behind `PushProvider { name: 'apns'|'fcm'|'webpush'|'log'; configured(): boolean; send(device, msg) → 'ok'|'invalid'|'error' }`.
  - `apns`: HTTP/2 token auth (ES256). Env `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_PRIVATE_KEY` (p8, `\n` escaped or base64), `APNS_BUNDLE_ID` (default `com.velvetpitch.app`), `APNS_HOST` (default `https://api.push.apple.com`; sandbox `https://api.sandbox.push.apple.com`).
  - `fcm`: the existing FCM HTTP v1 sender (`FCM_PROJECT_ID`, `FCM_CREDENTIALS`).
  - `webpush`: RFC 8291 aes128gcm + VAPID (RFC 8292). Env `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (base64url raw P-256), `VAPID_SUBJECT` (default `mailto:support@velvetpitch.in`).
  - `log`: used for any device whose provider has no credentials (always in dev/test). It records the delivery with `status: 'logged'` and makes no external calls.
- Every `NotificationService.notify` that includes the `push` channel (the default) goes through the dispatcher. The dispatcher checks preferences, picks a provider per device, and writes a `PushDelivery` row.
- Category of a notification: `data.category` if set, otherwise by type:
  - applications: shortlisted, rejected, applicant, new_campaign
  - money: payout, credits, invoice, kyc
  - social: social (with `data.kind` `message`/`chat` → messages, `match` → matches)
  - system: report, reminder, system (always delivered; quiet hours still apply)
  - Push blasts use `data.category='marketing'`.
- Marketing is off when the legacy `UserSetting.data.marketingPush === false`.
- Quiet hours (local time in `timezone`, default `Asia/Kolkata`; windows may cross midnight): the push is delayed until the window ends (`status: 'deferred'`, then delivered). In-app notifications are never suppressed.
- Statuses: `PushDelivery.status ∈ sent|logged|suppressed|deferred|invalid|error|no_device`.
- `PushCategory = 'applications'|'messages'|'social'|'matches'|'money'|'marketing'`
- `PushPreferences { enabled: boolean, categories: Record<PushCategory, boolean>, quietHours: { enabled: boolean, start: 'HH:mm', end: 'HH:mm', timezone: string }, updatedAt }`. Defaults: enabled, every category true except marketing true, quiet hours off with 22:00–08:00.

| Method + path | Auth | Request | Response |
|---|---|---|---|
| `GET push/config` | public | — | `{ mode: 'live'\|'log', providers: { apns, fcm, webpush: boolean }, vapidPublicKey: string\|null }` |
| `POST push/devices` | any authenticated | `{ provider: 'apns'\|'fcm'\|'webpush', platform: 'ios'\|'android'\|'web', token?: string, subscription?: { endpoint, keys: { p256dh, auth } }, appVersion?, locale? }` (`token` is required unless provider is webpush; webpush requires `subscription`) | `201 PushDevice` (upsert on token/endpoint; reassigns the device to the caller) |
| `GET push/devices` | any | — | `{ data: PushDevice[] }` |
| `DELETE push/devices/:id` | owner | — | `{ removed: true }` |
| `GET push/preferences` | any | — | `PushPreferences` |
| `PUT push/preferences` | any | partial `PushPreferences` (no updatedAt) | `PushPreferences` |
| `POST push/test` | any (throttled 5/min) | — | `{ deliveries: [{ deviceId, provider, status }] }` |
| `GET push/deliveries?limit≤50` | any | — | `{ data: [{ id, notificationId, category, provider, status, title, createdAt }] }` |
| `GET admin/push/overview` | admin | — | `{ mode, providers, devices: [{ provider, platform, count }], deliveries7d: [{ status, count }], optOuts: Record<PushCategory, number> }` |
`PushDevice { id, provider, platform, label /* e.g. "iPhone · iOS" */, lastSeenAt, createdAt }` (the token is never returned).
The legacy `POST me/devices { token, platform }` keeps working and also upserts a `PushDevice` with provider `fcm`.
Clients:
- Flutter asks for permission after the first meaningful action (an application submitted, a follow, a message sent, a campaign saved), with a soft prompt first. It never asks on launch, and asks at most once per 30 days after a "Not now".
- Tapping a push opens `data.deepLink` through go_router.
- Web: service worker `/push-sw.js` and `Notification.requestPermission()` from the preference center.

### 27.2 Sponsored placements (extends §19.3 boosts; no new purchase flow)
- `campaign_boost` = creator feed slot; `page_boost` = search plus suggested pages.
- Inventory: `SponsoredInventory { kind, slotsPerDay, impressionsPerSlotPerDay, perViewerDailyCap, active }`.
  - `POST boosts` returns 409 `SOLD_OUT` with `details: { date }` when the number of active or scheduled boosts of that kind that overlap any day of the requested range is ≥ `slotsPerDay`.
  - Serving skips a boost once its impressions today reach `impressionsPerSlotPerDay`, and applies `perViewerDailyCap` (which replaces the constant 3 when a row exists).
- Placement tracking per day and placement (`feed|search|suggested`) is stored in `SponsoredDaily`.
- Sponsored items always carry `label: 'Sponsored'`.

| Method + path | Auth | Request | Response |
|---|---|---|---|
| `GET sponsored/inventory?kind=campaign_boost\|page_boost&days=1..30(def 14)` | any authenticated | — | `{ kind, slotsPerDay, impressionsPerSlotPerDay, perViewerDailyCap, days: [{ date, booked, remaining }] }` |
| `GET sponsored/search?q&category&limit=1..5(def 2)` | public, optional auth | — | `{ campaigns: [{ boostId, label: 'Sponsored', campaign: { id, title, coverUrl, category, brand: { name, logoUrl } } }], pages: [{ boostId, label, page: { id, slug, name, logoUrl, category } }] }` (impressions logged as placement `search`, frequency capped) |
| `POST sponsored/:boostId/events` | public, optional auth, rate limited | `{ type: 'click'\|'conversion', placement: 'feed'\|'search'\|'suggested' }` | `{ recorded }` (also goes through §19.3 tracking) |
| `GET sponsored/results?range=7d\|30d\|90d` | owner (brand member: active brand; creator: own) | — | `{ totals: { impressions, clicks, conversions, ctr, cvr, gemsSpent }, byPlacement: [{ placement, impressions, clicks }], boosts: [{ id, kind, targetName, status, impressions, clicks, conversions, ctr, gemsSpent, startsAt, endsAt }], daily: [{ date, impressions, clicks }] }` |
| `GET admin/sponsored/inventory` / `PUT admin/sponsored/inventory/:kind` | admin | `{ slotsPerDay, impressionsPerSlotPerDay, perViewerDailyCap, active }` | `SponsoredInventory[]` / `SponsoredInventory` |
- Pricing stays in `PUT admin/store/boost-products/:kind`.

### 27.3 Seasonal campaigns
- `FestiveCampaign { id, key, name, theme: 'diwali'|'holi'|'eoss'|'custom', audience: 'creator'|'brand'|'all', startsAt, endsAt, banner: { title, body, imageUrl?, ctaLabel?, ctaLink? }, accent: '#RRGGBB', accentSecondary: '#RRGGBB', emoji?, offerKey? /* existing Offer.key */, priority, active }`
- `GET festive/active` (public, optional auth; audience from the caller, all for anonymous) → `{ campaign: (FestiveCampaign & { offer: Offer | null, endsInSeconds }) | null }`. The highest priority active one wins.
- Admin:
  - `GET admin/festive` → `{ data: FestiveCampaign[] }`
  - `POST admin/festive`
  - `PATCH admin/festive/:id`
  - `DELETE admin/festive/:id`
  - Validation: endsAt > startsAt, hex colours, offerKey exists.
- Clients:
  - Show a dismissible banner (dismissal stored locally per campaign key) on the brand dashboard, creator feed and Flutter home, tinted with accent → accentSecondary.
  - The CTA goes to `ctaLink`, or to the store with the offer.

### 27.4 Referral leaderboard
- Monthly (IST). Score = referrals the user made that were created in the month and are `rewarded`, excluding flagged ones. Ties are broken by the earliest last reward.
- `ReferralPrize { month 'YYYY-MM', rank, gems }`. Months without rows use the default `[1:1000, 2:500, 3:250, 4-10:100]`.
- `GET referrals/leaderboard?month=YYYY-MM(def current)&limit≤50(def 20)` (public, optional auth) → `{ month, endsAt, awarded: boolean, prizes: [{ rank, gems }], entries: [{ rank, user: { id, name, avatarUrl, kind }, referrals, prizeGems }], me: { rank: number|null, referrals } | null }`. Only display names are shown, never contact info.
- Award: worker job `growthpush.referral-awards` runs at 00:30 IST on the 1st and awards the previous month. Admin `POST admin/referral-prizes/:month/award` does the same on demand. Each winner gets promo gems via the ledger (`promo_referral_prize`, idempotency key `ref-prize:<month>:<rank>`) and a notification. The award is idempotent and recorded in `ReferralAward`.
- Admin: `GET admin/referral-prizes?month` → `{ month, prizes, awards: [{ rank, userId, name, gems, awardedAt }] }`, and `PUT admin/referral-prizes/:month { prizes: [{ rank, gems }] }`.

### 27.5 UI
- Web brand: `/settings/notifications` (preference center plus devices, test push, web push enable), `/sponsored` (results page), `/referrals/leaderboard`, and a festive banner on the dashboard. Creator: `/creator/settings/notifications`, `/creator/referrals/leaderboard`, a festive banner on the feed, and sponsored results on search.
- Admin: `/growth/push`, `/growth/sponsored`, `/growth/festive`, `/growth/referrals`.
- Flutter:
  - `/settings/notifications`, `/sponsored`, `/referrals/leaderboard`
  - Festive banner on home
  - Sponsored cards in search
  - The push permission soft prompt

## Site info (public landing + admin)

`GET /v1/public/site-info` — public, throttled 120/min, `Cache-Control: public, max-age=60`, server-cached ~60s.

```json
{ "about": { "name": "string", "tagline": "string", "description": "string" },
  "apps": { "iosUrl": "string|null", "androidUrl": "string|null", "webUrl": "string|null" },
  "legal": { "privacyUrl": "string|null", "termsUrl": "string|null", "licenseUrl": "string|null", "agreementUrl": "string|null", "refundUrl": "string|null", "cookiesUrl": "string|null" },
  "socials": { "facebook": "string|null", "instagram": "string|null", "linkedin": "string|null", "x": "string|null", "youtube": "string|null", "threads": "string|null", "whatsapp": "string|null", "telegram": "string|null", "discord": "string|null", "github": "string|null" },
  "contact": { "email": "string|null", "phone": "string|null", "address": "string|null", "supportUrl": "string|null" },
  "maker": { "name": "string|null", "role": "string|null", "portfolioUrl": "string|null", "note": "string|null" },
  "stats": { "creators": 0, "brands": 0, "campaigns": 0, "paidOutInr": 0 } }
```

`stats` are live aggregates (cached 60s): creators/brands with `deletedAt = null`, campaigns with `deletedAt = null` and status ≠ `draft`, `paidOutInr` = sum of `net_paise` of `paid` payouts ÷ 100 (floored).

`GET /v1/admin/site-info` / `PUT /v1/admin/site-info` — `@Kinds('admin')` + `integration.manage`. Same shape minus `stats`. PUT accepts partial updates (any subset of groups and fields; unknown top-level keys rejected) and returns the full merged object. URL fields accept `http(s)://…` or site-relative paths starting with `/` (max 500); `contact.email` must be an email; `about.name` 1–80, `tagline` ≤160, `description` ≤2000; `null` clears a nullable field. Audit-logged as `site_info.update` (entity `site_info`/`default`). Stored in table `site_info` (single row, key `default`); defaults are created on first read (name "Velvet Pitch", privacy `/legal/privacy`, terms `/legal/terms`, others null).
