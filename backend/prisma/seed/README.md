# Demo dataset

`pnpm --filter @velvet/backend db:seed` always seeds reference data, RBAC, the super admin, privacy and money defaults. The rich demo dataset is added on top of the existing mock-based demo data.

## Switches

| Variable | Behaviour |
|---|---|
| `SEED_DEMO` | `true` / `false`. Default is `true` when `APP_ENV` is `dev` or `test`, otherwise `false`. `APP_ENV=prod` never seeds demo data, whatever this is set to. |
| `SEED_DEMO_PASSWORD` | Password for every demo login. Optional in `dev` / `test` (defaults to `Velvet@12345`); required when `SEED_DEMO=true` in any other environment. |
| `SEED_DEMO_ANCHOR` | `YYYY-MM-DD`. Dates in the dataset are relative to this day. Default is today (UTC). |
| `SEED_ADMIN_TOTP_SECRET` | Optional, dev/test/staging only (refused when `APP_ENV=prod`). Base32 secret (A-Z, 2-7, 16 to 64 chars) that pre-enrols TOTP for the seeded super admin (`SEED_ADMIN_EMAIL`), so tests can sign in without the enrolment step: `POST /v1/auth/login` returns `mfaRequired` + `mfaToken`, then `POST /v1/auth/mfa/verify` with `otplib` `authenticator.generate(secret)`. Without it, the first login returns `enrollmentRequired: true` and the admin must call `mfa/totp/enroll` and `mfa/totp/enroll/verify`. There is no environment in which an admin gets a session without a second factor. Generate a secret with `node -e "console.log(require('otplib').authenticator.generateSecret(20))"`. |
| `SEED_MOCK_DIR` | Directory with the `velvet_pitch_app/assets/mock` JSON files. |

Everything is deterministic: a seeded PRNG plus UUID v5 ids derived from natural keys. Re-running the seed upserts the same rows. Bulk tables (media posts, snapshots, metrics) are replaced by id. Append-only tables (`credit_ledger`, `audit_log`) only ever get new rows.

## Demo logins

Password for every login below: `SEED_DEMO_PASSWORD` (default `Velvet@12345` in dev). Admin accounts must enrol TOTP or a passkey on first sign-in.

### Staff (admin portal)

| Role | Email |
|---|---|
| Super admin (seeded) | `admin@velvetpitch.com` (uses `SEED_ADMIN_PASSWORD`; when that is unset the demo password is applied) |
| super_admin | `staff.super_admin@velvet-demo.test` |
| brand_onboarding | `staff.brand_onboarding@velvet-demo.test` |
| creator_onboarding | `staff.creator_onboarding@velvet-demo.test` |
| campaign_support | `staff.campaign_support@velvet-demo.test` |
| creator_support | `staff.creator_support@velvet-demo.test` |
| creator_approval | `staff.creator_approval@velvet-demo.test` |
| execution | `staff.execution@velvet-demo.test` |
| finance | `staff.finance@velvet-demo.test` |
| compliance | `staff.compliance@velvet-demo.test` |

### Brand teams (owner, campaign manager, analyst, finance)

| Brand | Owner | Campaign manager | Analyst | Finance |
|---|---|---|---|---|
| Kaya Cosmetics | `ananya@kaya.com` | `rishi@kaya.com` | `meher@kaya.com` | `kabir@kaya.com` |
| Nomad Threads | `meera.kulkarni@nomadthreads.test` | `rohan.bhatt@nomadthreads.test` | `tanya.menon@nomadthreads.test` | `vikas.saxena@nomadthreads.test` |
| Boltride EV | `sneha.pillai@boltrideev.test` | `aman.chopra@boltrideev.test` | `ritu.desai@boltrideev.test` | `dhruv.nair@boltrideev.test` |
| Umami Bowls | `pooja.iyer@umamibowls.test` | `sameer.khan@umamibowls.test` | `nidhi.jain@umamibowls.test` | `karthik.reddy@umamibowls.test` |
| PulseFit | `alisha.gill@pulsefit.test` | `yash.thakur@pulsefit.test` | `mitali.dutta@pulsefit.test` | `gaurav.sethi@pulsefit.test` |
| Zephyr Tech | `preeti.varma@zephyrtech.test` | `imran.shah@zephyrtech.test` | `lavanya.hegde@zephyrtech.test` | `siddhi.patel@zephyrtech.test` |
| Wanderloom | `bhavesh.trivedi@wanderloom.test` | `anita.mishra@wanderloom.test` | `rajat.yadav@wanderloom.test` | `swati.sinha@wanderloom.test` |
| Little Sprout | `harini.fernandes@littlesprout.test` | `naveen.kapoor@littlesprout.test` | `jasleen.agarwal@littlesprout.test` | `tushar.banerjee@littlesprout.test` |

### Creators

Creators sign in with OTP (email or WhatsApp). Their contact data is stored encrypted, so it cannot be read from the database. The seed prints a table of all 52 creators (handle, email, phone) when it finishes.

- Email pattern: handle without `@` and without dots, plus `@velvet-demo.test`, for example `aaravshoots@velvet-demo.test`.
- Phone: a fake `+91 9xxxxxxxxx` number, listed in the seed output.
- The 12 creators from `creators.json` are `aaravshoots`, `ishitaeats`, `rohitplays`, `nehaglows`, `karthikbuilds`, `simranmoves`, `devanshwanders`, `meerawrites`, `yashfinance`, `anayamoms`, `vikramrides` and `priyareads`. `nehaglows` is the default session creator and has verified KYC.
- 40 more creators (`x_01` to `x_40`) are generated across all five tiers, all 12 categories, tier 1 to tier 3 cities in many states, and 13 languages. Two are `pending` onboarding, one is `suspended`.

## What is seeded

| Area | Contents |
|---|---|
| People | 9 staff, 8 brands with 4 team members each plus invites, 52 creators with encrypted contacts, languages, portfolio items, extra cities |
| Marketplace | 30 campaigns in every status with criteria and deliverables, delegation rules, about 200 applications in every status with timelines and submissions, credit wallets and ledgers, notifications, campaign requests, blocked lists, moderation items and violations |
| Money | KYC documents at every status (last 4 only), payout accounts, payouts in every status with commission and TDS, 3 payout batches, brand and creator invoices with GST split and lines, payment orders in every status, virtual accounts, discrepancies with penalties and credit notes, fee rules, webhook events |
| Intel | Instagram and YouTube accounts with OAuth tokens, 30 days of profile and follower snapshots, tracked posts with metric snapshots, `campaign_metrics_daily`, trust scores with components and an override, tier benchmarks, about 4,000 media posts with hashtags (enough volume for the hashtag lift and trending views), hashtag query infrastructure |
| Admin and privacy | 64 audit log rows on a valid hash chain, DSR requests, consent records, a legal hold, one security incident, admin notes, PII access logs, staff invites, retention logs |

The hashtag views are materialised, so refresh them after seeding: `pnpm --filter @velvet/backend db:sql` recreates `mv_post_perf`, `mv_creator_tag_lift`, `mv_cohort_tag_lift` and `mv_tag_trending` from the seeded posts.

- Agency (brand tools §26): `agency@velvetpitch.dev` (demo password) manages Kaya Cosmetics, Zephyr Tech, PulseFit. Standalone: `node --env-file-if-exists=../.env --import tsx prisma/seed/brandtools.run.ts`.
