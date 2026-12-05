> Historical note (written before the Velvet Pitch rename/test phase) — see [../STATUS.md](../STATUS.md).

# Phase 0 codebase findings (compact)
- Flutter UI-only, 69 dart files, MockRepo.I singleton (lib/shared/data/mock_repo.dart) 23 read methods, no writes, used directly by 21 screens. No DI, no router (46 Navigator.push), no http, no secure storage, no env config.
- Creator: 28 files, tabs Discover/Applied/Tools/Dashboard/Profile. ~45 endpoints (OTP auth, KYC, campaigns, apply w/ credits, submissions, metrics, payouts, invoices, rate card, portfolio PDF, hashtags, credits+Razorpay, notifications, settings).
- Brand: 19 files, tabs Campaigns/Applicants/Reports/Brand. Signup(GSTIN)+OTP+team invites, 6-step campaign wizard, approve/reject/bulk/delegate+auto-approve rules (minEng, minFollowers, minTrust), reports, exports xlsx/csv/pdf, team roles Owner/CampaignManager/Analyst/Finance, billing.
- No admin UI exists -> must build admin web panel (RBAC: brand onboarding, creator onboarding, campaign support, creator support, creator approval, execution).
- Data model: ~40 tables proposed (users, sessions, refresh_tokens, otp, roles/perms, brands, brand_members/invites, creators, social_accounts, portfolio, campaigns+criteria, applications+events, post_metrics_snapshots, credit wallets/ledger, payment_orders, payout_accounts/batches/payouts, agency_fee_rules, invoices, kyc_documents, discrepancies/penalties, notifications, audit_log). Money in paise. PII encrypt + blind index.
- Theme: 10 themes x light/dark, 6 font variants, tokens in lib/shared/theme/theme_catalog.dart -> port to CSS vars.
- Platform: android applicationId com.velvetpitch.app, release signed with debug key; no ios/ folder; macos bundle id mismatch; web manifest stock.
- APKs = competitor reference apps (JoinBrands com.joinbrands.creator, Billo app.billo), not Velvet Pitch builds. Both Flutter + Firebase + Intercom.
