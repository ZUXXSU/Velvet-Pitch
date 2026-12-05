> Historical note (written before the Velvet Pitch rename/test phase) — see [STATUS.md](STATUS.md).

# NOTES — web (brand app + shared frontend packages)

This note is for the admin-app agent. It follows CONTRACT §6, §7, §9 and §12. Both apps are static exports, client-only, with no comments in code.

## Wiring an app (admin)

- `next.config.ts`: `output: 'export'`, `trailingSlash: true`, `images: { unoptimized: true }`, `basePath: '/admin'`, `env: { NEXT_PUBLIC_BASE_PATH: '/admin' }`, and `transpilePackages: ['@velvet/ui','@velvet/theme','@velvet/api-client','@velvet/web-auth','@velvet/i18n']`. In dev only, add `skipTrailingSlashRedirect: true` and the rewrite `/v1/:path*` → `http://localhost:8080/v1/:path*`. Copy this from `frontend/apps/brand/next.config.ts`.
- `globals.css`:
  ```css
  @import "tailwindcss";
  @import "@velvet/config/tailwind/preset.css";
  @source "../../../../packages/ui/src";
  @source "../";
  ```
- Root layout: `next/font/google` Figtree with `variable: '--font-figtree'` on `<html>`, and `className="bg-blush"` on `<body>`.
- Providers: copy `frontend/apps/brand/src/components/providers.tsx`, then use `<AuthProvider allowedKinds={['admin']} loginPath="/admin/login/">`. This `loginPath` is used with `window.location`, so it **includes the basePath**. `RequireAuth loginPath="/login/"` uses the Next router, so it **excludes the basePath**.
- Images: `import { images } from '@velvet/ui/images'`. `ImageWithFallback`, `EmptyState` and `VelvetLogo` prefix `/images/...` with `NEXT_PUBLIC_BASE_PATH`. Plain `<img>` tags do not, so use `withBasePath(src)` there.
- `@velvet/theme` also exports `tokens.ts` (`blush.light/dark`, `radii`, `sizes`, `typography`, `cssVar`, `canvasBackground(mode)`).

## Tailwind tokens (`@velvet/theme/blush.css`)

- **Colors**: `surface`, `surface-solid`, `surface-muted`, `chip`, `on-surface`, `on-surface-variant`, `outline`, `primary`, `on-primary`, `accent`, `accent-soft`, `secondary`, `live`, `danger`, `success`, `warning`, `info`, `barter`, `neutral`, `nav`, `nav-item`, `nav-icon`, `nav-active`, `nav-active-icon`, `badge`, `on-badge`, `chart-1..5`. Soft tints use the `*-soft` suffix (`success-soft`, `danger-soft`, and so on).
- **Radii**: `rounded-card-xl` (32), `rounded-card` (28), `rounded-media` (24), `rounded-input` (28), `rounded-pill`.
- **Effects**: `shadow-soft`.
- **Text**: `text-display`, `text-h1`, `text-h2`, `text-title`, `text-body`, `text-label`, `text-caption`.
- **Sizes**: `size-icon-btn` (52), `h-cta` (60), `size-cta-chip` (48), `h-nav` (76), `size-nav-item` (56).
- **Utilities**: `bg-blush` (canvas + glow), `glass`, `glass-muted`, `text-gradient-blush`, `tabular`, `scrollbar-none`, `animate-shimmer`, `animate-pulse-dot`.
- **Dark mode**: `.dark` on `<html>` (next-themes, storageKey `velvet-theme`).
- `cn()` from `@velvet/ui` is tailwind-merge aware of these custom scales.

## `@velvet/ui` components

| Component | Key props |
|---|---|
| `GradientShell` | `decorated?` |
| `GlassCard` | `as`, `padding: none\|sm\|md\|lg`, `radius: card\|xl\|media`, `interactive`, `solid`, `title`, `description`, `actions` |
| `CircleIconButton` / `circleIconButtonClass(variant,size)` | `label` (required), `icon`, `variant: muted\|ink\|solid\|ghost\|accent\|danger`, `size: lg(52)\|md\|sm`, `badge` |
| `PillButton` / `pillButtonClass({...})` | `variant: ink\|secondary\|ghost\|danger\|accent`, `size: lg\|md\|sm`, `trailingIcon` (null = no chip), `leadingIcon`, `loading`, `fullWidth` |
| `PillInput`, `PillTextarea`, `PillSelect`, `Field` | `label`, `hint`, `error`, `leadingIcon`, `trailing`, `prefix`; `PillSelect` takes `options[{value,label}]` and `placeholder` |
| `SegmentedPills<T>` | `options[{value,label,count?,icon?}]`, `value`, `onChange`, `size`, `fullWidth` |
| `FilterChips<T>` | `options`, `selected[]`, `onToggle`, `onAdd?` (trailing "+"), `removable`, `wrap`, `size` |
| `Switch`, `SwitchRow`, `Slider`, `Checkbox`, `CheckboxRow` | Base UI based. Switch and Checkbox use `checked` + `onCheckedChange`; Slider uses `value`, `onValueChange`, `min`, `max`, `step` |
| `CountBadge`, `LivePill`, `StatPill` | `count`/`tone`; `label`; `icon`, `value`, `variant: glass\|solid\|ink` |
| `FloatingPillNav` | `items[{key,href,label,icon,badge?,railOnly?}]`, `activeKey`, `railHeader`, `railFooter`, `linkComponent?`. Below lg it is the bottom pill (max 5 non-railOnly items); at lg and up it is the left rail |
| `Avatar`, `AvatarListTile` | `src`, `name`, `size`, `kind: creator\|brand`, `status`; `title`, `subtitle`, `time`, `count`, `trailing`, `onClick`, `leading` |
| `MediaCard` | `image`, `fallback`, `alt`, `aspect: video\|square\|portrait\|wide`, `views`, `live`, `stats[{icon,value,label}]`, `topLeft`, `title`, `subtitle`, `meta`, `onClick`, `selected` |
| `PageHeader`, `SectionTitle` | `title`, `subtitle`, `backHref`/`onBack`, `actions`, `align: center\|start` |
| `StatusChip`, `TypeBadge`, `statusTone`, `toneClass` | Status → tone map from Flutter `common.dart`, plus all contract enums |
| `TrustBadge`, `trustBandFromScore` | `score`, `band?` |
| `StatTile` | `icon`, `label`, `value`, `hint`, `delta{value,positive}`, `tone`, `loading` |
| `EmptyState`, `ErrorState` | `image` (contract empty id), `imageSrc`, `title`, `description`, `action`; `error`, `onRetry` |
| `ImageWithFallback` | `src`, `fallback`, `alt`, `fill`, `priority` |
| `DataTable<T>`, `Pagination` | `columns[{id,header,cell(row),sortable,sortKey,align,hideOnMobile}]`, `data`, `getRowId`, `loading`, `emptyState`, `sort` (`field` or `-field`), `onSortChange`, `page`, `pageSize`, `total`, `onPageChange`, `selectable`, `selectedIds`, `onSelectedIdsChange`, `bulkActions(ids)`, `onRowClick`, `toolbar`. Server-driven: bind the state to nuqs |
| `Sheet`, `Dialog`, `ConfirmDialog` | `open`, `onOpenChange`, `title`, `description`, `footer`, `side: auto\|bottom\|center`, `size`; `ConfirmDialog` adds `onConfirm`, `destructive`, `loading` |
| `Toaster`, `toast` | `toast(msg)`, `toast.success/error/warning/info(msg,{description,action})`. `toast.error` accepts an Error |
| `Skeleton`, `SkeletonCard`, `SkeletonList`, `SkeletonGrid` | |
| `ThemeToggle` | `variant: segmented\|icon` |
| `BlushBarChart`, `BlushAreaChart` | `data`, `xKey`, `series[{key,label,color?}]`, `height`, `formatValue`, `showYAxis` |
| `Banner` | `tone: info\|warning\|danger\|success\|locked`, `title`, `action` |
| `ActionMenu` | `items[{key,label,icon,onSelect,destructive,disabled}]`, `icon`, `variant` |
| `VelvetLogo`, `Spinner` | `size`, `showText`, `suffix` (e.g. `"Admin"`) |
| Helpers | `formatInr`, `formatPaise`, `formatCount`, `formatPercent`, `rupeesToPaise`, `paiseToRupees`, `formatDate`, `formatDateTime`, `formatRelative`, `daysUntil`, `todayIst`, `initials`, `titleCase`, `categoryCover(category)`, `defaultImages`, `emptyImage(key)`, `withBasePath` |

## `@velvet/api-client`

- Base URL is `/v1`. Requests use `credentials: 'include'` and send `X-Client: web`, plus `X-CSRF: 1` on mutations. A 401 triggers one single-flight `POST /v1/auth/refresh` and one retry. If refresh fails, it calls `configureApiClient({onUnauthorized})`, which AuthProvider sets.
- `ApiError {status, code, message, details}`, `isApiError`, `fieldErrors(e)`. Lists come back as `ListResponse<T> {data, meta:{page,pageSize,total}}`.
- `qk` is the query-key factory. Invalidate by prefix (`['admin','creators']`).
- Admin hooks cover all CONTRACT §3 admin endpoints:
  - `useAdminOverview`, `useAdminCreators(q)`, `useAdminCreator(id)`, `useAdminCreatorTrust`, `useRevealContact` (never cached), `useOverrideTrust`
  - `useAdminBrands`, `useVerifyBrand`, `useAdminCampaigns`, `useCampaignRequests`, `useAdminApprovals`, `useAdminDecide`, `useAdminExecution`, `useUpdateStage`
  - `useKycQueue`, `useAdminKyc`, `useKycDocumentViewUrl`, `useKycDecide`
  - `useAdminPayouts`, `usePayoutBatches`, `useCreatePayoutBatch`, `useReleasePayoutBatch`, `useDiscrepancies`, `useResolveDiscrepancy`, `useFeeRules`, `useUpdateFeeRules`
  - **Integrations (§9)**: `useIntegrations`, `useUpdateIntegration({capability, body})`, `useTestIntegration(capability)`, and `usePaymentsConfig` (public)
  - `usePermissions`, `useRoles`, `useCreateRole`, `useUpdateRole`, `useDeleteRole`, `useStaff`, `useCreateStaff`, `useUpdateStaff`, `useAudit`, `useModeration`, `useResolveModeration`, `useDsr`, `useCompleteDsr`
- Raw functions are under `adminApi.*`. `AdminCreatorQuery` arrays are sent as `tier[]=…`.
- Common hooks: `useJob(jobId)` (polls every 1.5 s until done or failed), `waitForJob`, `useExport()` (create → poll → download), `useUpload(purpose)` (presign + PUT with progress, returns the key), `useLookups`, notifications hooks, `downloadUrl`, `downloadApiFile`.
- Brand checkout: `usePaymentCheckout(opts).mutate({invoiceId})` handles Razorpay or Cashfree, then verifies. A user cancel rejects with code `PAYMENT_CANCELLED`.
- **Provisional types.** These shapes are not in the contract; align them with the backend OpenAPI: `AdminOverview`, `AdminBrand`, `CampaignRequest`, `AdminRole`, `AdminStaff`, `AuditEntry`, `ModerationItem`, `DsrRequest`, `PayoutBatch`, `Discrepancy`, `FeeRule`, `KycQueueItem`, `BillingSummary`, `BrandSettings`, `Team` (`{members, invites}`), `CampaignPost`, `IntegrationTestResult`, and `CampaignInput.coverKey`.

## `@velvet/web-auth`

- `AuthProvider` (`allowedKinds`, `loginPath`) and `useAuth()`, which returns `{user, status, login, loginWithGoogle, verifyMfa, sendOtp, verifyOtp, signupBrand, logout, reload, hasPermission}`.
- `RequireAuth` (`loginPath`, `permission?`, `fallback`, `forbidden`) and `RedirectIfAuthenticated` (`to`). Both use `useSearchParams`, so render them inside `<Suspense>`.
- `pendingOtp`, `pendingMfa` (sessionStorage) and `safeNext`.

## `@velvet/i18n`

- `I18nProvider` wraps `NextIntlClientProvider`. `useLocale()` returns `{locale, setLocale}`.
- Exports `locales`, `localeLabels`, `readStoredLocale`, `storeLocale` and `getMessages`.
- Messages live in `messages/en.json`; `hi.json` is a partial stub that falls back to `en`. Admin can add its own namespace keys there.

## `@velvet/config`

`tsconfig/{base,nextjs,react-library}.json`, `eslint/next` (flat config, Next 16), `eslint/library`, and `tailwind/preset.css`.

## Assumptions for backend

- Brand auth uses cookies from `X-Client: web`, and `GET /v1/me` returns `Me`.
- Brand list filters: `brand/campaigns?status&q&page&pageSize`, `brand/applications?campaignId&status&tier&q&sort`, `brand/invoices?status&sort`, `brand/reports/campaigns?range&sort&page`, `notifications?unread&page&pageSize`.
- `POST brand/blocked-creators {creatorId}`, `PATCH brand/profile` accepts `logoKey`, and `POST brand/campaigns` accepts `coverKey`.
- `auth/password/reset {token, password}` and `auth/password/change {currentPassword, newPassword}`.
- Payments: `brand/payments/verify` gets `orderId` = the `orderId` from the pay response. For Razorpay, `paymentId` + `signature` are sent too.

## Admin additions (web-admin, batch 2)

Added to `@velvet/api-client` (append-only; existing exports unchanged):

- `src/webauthn.ts`: `isPasskeySupported`, `getPasskeyAssertion`, `createPasskeyCredential`, `base64UrlToBuffer`, `bufferToBase64Url` (+ JSON option/credential types).
- `src/endpoints/admin-extra.ts` → `adminExtraApi`, `authExtraApi` and types `CreatorAdminDetail`, `RevealReasonCode`, `RevealedContact`, `AdminBrandDetail`, `AdminBrandMember`, `AdminBrandOnboardInput`, `AuditVerifyResult`, `SecurityIncident`, `IncidentInput`, `IncidentPatchInput`, `IncidentSeverity`, `IncidentStatus`, `MfaDevice`, `StepUpResult`.
- `src/hooks/admin-extra.ts`: `useAdminCreatorDetail`, `useRevealContactWithNote`, `useAdminBrandDetail`, `useOnboardBrand` (body `{…, owner:{name?, email}}` matching the backend schema; the older `useCreateAdminBrand` sends `ownerEmail`), `useAdminApplication`, `useUpdateStageWithLink`, `useResolveModerationWithNote`, `useUpdateStaffFull`, `useAuditVerify`, `useIncidents`, `useCreateIncident`, `useUpdateIncident`, `useStepUp`, `useMfaPasskeyLogin`, `useMfaDevices`, `useTotpSetup`, `useTotpConfirm`, `useRegisterPasskey`, `useRemoveMfaDevice`, and `qkAdminExtra`.

Endpoints the admin app assumes (not in CONTRACT §3; backend please implement or tell web-admin the real paths):

- Step-up: `POST /v1/auth/step-up {code}` → `{stepUpUntil?}`; `POST /v1/auth/step-up/passkey/options` → WebAuthn request options JSON (base64url); `POST /v1/auth/step-up/passkey/verify {credential}` → `{stepUpUntil?}`. Guarded routes must reply **403** with `error.code = "STEP_UP_REQUIRED"` (not 401, which triggers refresh and logout).
- MFA login with a passkey: `POST /v1/auth/mfa/passkey/options {mfaToken}`, `POST /v1/auth/mfa/passkey/verify {mfaToken, credential}` → `AuthTokens` (cookies when `X-Client: web`).
- MFA devices: `GET /v1/auth/mfa/devices` → `MfaDevice[]`, `POST /v1/auth/mfa/totp/setup` → `{secret, otpauthUrl}`, `POST /v1/auth/mfa/totp/confirm {code}`, `POST /v1/auth/mfa/passkeys/options`, `POST /v1/auth/mfa/passkeys {credential, name?}`, `DELETE /v1/auth/mfa/devices/:id`.
- `GET /v1/admin/audit/verify?fromId&limit` (it already exists in the admin module).
- Incidents: `GET|POST /v1/admin/incidents`, `PATCH /v1/admin/incidents/:id` (privacy schemas `incidentCreateSchema` / `incidentPatchSchema`; optional `certInDueAt` / `boardDueAt` in responses, otherwise the UI uses detectedAt + 6h / 72h). Permission: `dsr.manage`.
- `GET /v1/admin/creators/:id` may include `applications: Application[]` and `contactAccessLog` for the detail page. `GET /v1/admin/payouts` rows may include `creatorName` and `creatorId`. `GET /v1/admin/discrepancies` rows may include `creatorName`, `campaignTitle`, `campaignId` and `penaltyPaise`.
- Exports: `POST /v1/exports` with `scope: admin_creators|admin_campaigns|admin_payouts`, `format: xlsx|csv`, `filters` (+ `filters.ids` for a selection). Contact fields `email` / `whatsapp` are only offered with `creator.read_contact`, and the request runs inside a step-up.
- Execution "Add note" sends `PATCH admin/applications/:id/stage` with the current status and a `note`, so the stage patch has to accept a same-status note.
- `GET /v1/admin/overview` is read in both the backend shape (`counts`, `payoutsDuePaise`) and the provisional `kpis` / `queues` shape.
