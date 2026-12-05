# Helm chart: velvet (phase 2, optional)

Bring-your-own-Kubernetes deployment of Velvet Pitch. The primary targets remain the managed stacks in
`infra/{aws,azure,gcp}`; this chart mirrors the same contract (`infra/contract/outputs.md`).

| Workload | Kind | Image | Notes |
|---|---|---|---|
| api | Deployment + Service + HPA + PDB | `api` | port 8080, probes on `/v1/health`; also serves the brand web at `/` and the admin web at `/admin` (CONTRACT §7) |
| worker | Deployment | `worker` | BullMQ consumer, no port |
| migrate | Job (hook `pre-install,pre-upgrade`) | `api` | `pnpm --filter @velvet/backend prisma migrate deploy`; upgrade fails if it fails |
| 7 scheduled jobs | CronJob (`timeZone: Asia/Kolkata`, `concurrencyPolicy: Forbid`) | `worker` | env `JOB_NAME` |

Requirements: Kubernetes >= 1.27 (CronJob `timeZone`), an ingress controller, managed Postgres 17 + Valkey/Redis,
and a Secret named `secretEnv.existingSecret` with the required keys `DATABASE_URL DIRECT_DATABASE_URL REDIS_URL JWT_PRIVATE_KEY
META_APP_SECRET YOUTUBE_API_KEY OTP_API_KEY KYC_API_KEY FCM_CREDENTIALS`. These keys are optional: `RAZORPAY_KEY_SECRET RAZORPAY_WEBHOOK_SECRET
RAZORPAYX_KEY_ID RAZORPAYX_KEY_SECRET RAZORPAYX_WEBHOOK_SECRET CASHFREE_APP_ID CASHFREE_SECRET_KEY CASHFREE_WEBHOOK_SECRET
CASHFREE_PAYOUT_CLIENT_ID CASHFREE_PAYOUT_CLIENT_SECRET CASHFREE_PAYOUT_PUBLIC_KEY EMAIL_API_KEY REDIS_TLS_CA`. A payment provider is enabled
only when its keys are present. Prefer External Secrets Operator backed by your cloud secret store.

Ingress: `hosts.api`, `hosts.web` and `hosts.admin` all route to the api Service. Set `ingress.adminIngress.enabled=true` to split
`/admin` on the web host and the whole admin host into a separate Ingress that carries the IP allow-list annotation
(`env.ADMIN_ALLOWED_CIDRS`). The api also enforces `ADMIN_HOSTS` / `ADMIN_ALLOWED_CIDRS` itself. Register the payment webhooks
`/v1/webhooks/{razorpay,razorpayx,cashfree,cashfree-payouts}` on the api host, and exempt them from any ingress rate limiting.
The chart never deploys anything from `plugin/`.

```bash
helm upgrade --install velvet infra/helm/velvet \
  --namespace velvet --create-namespace \
  --set global.image.registry=<registry> \
  --set global.image.tag=<git-sha> \
  -f my-values.yaml
```

Pods run as non-root (uid 10001) with a read-only root filesystem; writable `emptyDir` mounts are listed per
component in `writablePaths`. Workload identity is configured through `serviceAccount.annotations` (+ `podLabels`
for Azure). Set `networkPolicy.enabled=true` for default-deny ingress.
