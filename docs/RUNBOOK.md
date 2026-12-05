# Velvet Pitch — Operations Runbook

Scope: production and staging on the single cloud chosen at setup (`vars.CLOUD_PROVIDER`).
Targets: RPO ≤ 1 h, RTO ≤ 4 h. Primary and DR regions are both in India: AWS ap-south-1 → ap-south-2, Azure Central India → South India, GCP asia-south1 → asia-south2.

Common variables used below:

```bash
ENV=prod
CLOUD=$(jq -r .cloud .velvet/config.json)
STACK=infra/$CLOUD/stack
tofu -chdir=$STACK init -backend-config=../envs/$ENV/backend.hcl
tofu -chdir=$STACK output -json > /tmp/out.json
```

---

## 1. Deploy

| Env | Trigger | Approval |
|---|---|---|
| staging | push to `main` | none |
| prod | push tag `v*` (e.g. `git tag v1.4.0 && git push --tags`) | required reviewer on GitHub environment `prod` |
| either | Actions → Deploy → Run workflow | as above |

The pipeline is `deploy.yml`; `pnpm velvet deploy <env>` runs the same steps locally:
1. `tofu apply -target=module.registry`
2. Build and push `api` and `worker` (plus `kyc-scanner` on GCP), tagged with the git SHA, then cosign sign and provenance.
3. `tofu apply -target=module.migrate -var image_tag=<sha>`, then run the migrate job. **A non-zero exit stops the deploy**, and the running services keep the old image.
4. Full `tofu apply -var image_tag=<sha>`, then wait until the services are stable.
5. Smoke test: `GET <api_url>/v1/health`, `web_url` and `admin_url` (all served by the api).
6. Purge the CDN.

Before a prod deploy:
- Staging is green on the same SHA.
- Migrations are backward compatible (expand → migrate → contract). The previous image must keep working on the new schema, so that rollback works.
- `pnpm velvet doctor --env prod` reports no problems.

## 2. Rollback

Application rollback means redeploying the previous image tag. Images are immutable and stay in the registry under the lifecycle policy, which keeps at least the 30 most recent.

```bash
PREV=<previous good sha>
tofu -chdir=$STACK apply -var-file=../envs/$ENV/terraform.tfvars -var image_tag=$PREV
```

You can also re-run the Deploy workflow on the previous tag: Actions → Deploy → Run workflow on `v1.3.2`. Migrations are forward-only, and the migrate job on an older image is a no-op.

Faster platform-native rollback when tofu is unavailable:

| Cloud | Command |
|---|---|
| AWS | `aws ecs update-service --cluster <platform.cluster> --service api --task-definition <previous revision ARN>`, repeated for `worker`. ECS circuit breakers also roll back automatically when a deployment fails |
| Azure | `az containerapp revision list -n ca-velvet-$ENV-api -g rg-velvet-$ENV -o table`, then `az containerapp ingress traffic set -n ca-velvet-$ENV-api -g rg-velvet-$ENV --revision-weight <prev-revision>=100` (multiple-revision mode), or `az containerapp update --image <registry>/api:$PREV` |
| GCP | `gcloud run services update-traffic <project>-$ENV-api --region asia-south1 --to-revisions <prev-revision>=100`, and `gcloud beta run worker-pools update <worker_pool> --image <registry>/worker:$PREV` |

After a platform-native rollback, run `tofu apply -var image_tag=$PREV` so that state matches reality.

Rolling back the database (the last resort, because it loses data written after the restore point):
- AWS: RDS point-in-time restore to a new instance, then swap the `DATABASE_URL` and `DIRECT_DATABASE_URL` secrets.
- Azure: PG Flexible PITR to a new server.
- GCP: Cloud SQL PITR clone.

Then restart the services (§4) and record the incident (§6).

## 3. DR failover (regional outage)

Declare DR when the primary region has been unavailable for more than 60 minutes, or when the cloud provider confirms a prolonged regional incident. The Incident Commander decides. Freeze deploys.

### AWS (ap-south-1 → ap-south-2)
1. **Data**:
   - RDS: AWS Backup copies daily snapshots into the ap-south-2 vault. Restore the latest recovery point there with `aws backup start-restore-job --region ap-south-2 …`, or from the console under Backup → Vaults → DR vault.
   - If you have a cross-region read replica, promote it instead.
   - S3 media and KYC buckets already replicate to ap-south-2 (CRR). KYC uses the multi-Region key replica.
   - KMS keys are multi-Region, and Secrets Manager secrets have ap-south-2 replicas.
2. **Compute**:
   - Copy `infra/aws/envs/prod` to `infra/aws/envs/prod-dr`.
   - Set `region = "ap-south-2"` and `dr_region = "ap-south-1"`, and point the backend at a new state key.
   - Apply with `image_tag=<last good sha>`. ECR replicates images to ap-south-2 in prod.
   - Update `DATABASE_URL` and `DIRECT_DATABASE_URL` to the restored instance.
3. **Traffic**: point the CloudFront origins (via `origin.<domain>`) at the DR ALB, or repoint the `app.`, `api.`, `admin.` and `cdn.` CNAMEs to the DR distributions. Valkey starts empty; jobs are re-derivable from Postgres.
4. **Verify**: run `/v1/health`, log in, and browse campaigns. Hold payouts (`payout-cycle`) until reconciliation is complete.

### Azure (Central India → South India)
1. **Data**:
   - PG Flexible: geo-restore from geo-redundant backups with `az postgres flexible-server geo-restore --source-server <id> --location southindia -n psql-velvet-prod-dr -g <rg-dr>`.
   - Storage is GZRS in prod: start an account failover with `az storage account failover -n <account>`.
   - Key Vault content is replicated within the geography.
2. **Compute**: apply the stack with `region = "southindia"` into a new resource group, using a copied env folder. South India has no availability zones, so set `size_preset` to `ha` but expect a zone-redundancy warning. Azure Managed Redis is recreated empty.
3. **Traffic**: Front Door is global. Repoint the origin groups to the DR Container Apps FQDNs: apply the DR stack with the existing profile, or edit the origins in the portal for speed.
4. **Verify**: as for AWS.

### GCP (asia-south1 → asia-south2)
1. **Data**:
   - Cloud SQL backups are stored in asia-south2. Restore the latest backup into a new instance there with `gcloud sql backups restore <id> --restore-instance=<new> --backup-instance=<old>`.
   - If you have a cross-region replica, promote it with `gcloud sql instances promote-replica`.
   - The GCS media and KYC buckets copy daily to the `-media-dr` and `-kyc-dr` buckets (Storage Transfer). Media RPO is ≤ 24 h, so tell creators that any uploads lost in that window must be re-uploaded.
2. **Compute**: apply the stack with `region = "asia-south2"` and `dr_region = "asia-south1"` using a copied env folder. Artifact Registry is regional, so either push the images again (re-run the deploy) or copy them with `gcrane cp`.
3. **Traffic**: the global load balancer stays. Repoint the serverless NEGs to the asia-south2 Cloud Run services (the DR apply does this) and the backend bucket to `-media-dr`.
4. **Verify**: as for AWS.

### Failback
Once the primary region is healthy:
1. Replicate the DR data back: run a fresh backup and restore into the primary.
2. Schedule a 30-minute write freeze and do the final sync.
3. Point traffic back to the primary.
4. Destroy the DR compute.

Hold a game-day test every 6 months and record the actual RPO and RTO.

## 4. Secrets rotation

| Secret | Cadence | How |
|---|---|---|
| `JWT_PRIVATE_KEY` | 90 days | `pnpm velvet secrets set --env $ENV --key JWT_PRIVATE_KEY` (choose "generate"). The backend publishes old and new `kid` via JWKS during the access-token TTL (15 min). Restart api and worker when prompted |
| DB password (`DATABASE_URL`, `DIRECT_DATABASE_URL`) | 90 days | `tofu apply -replace=random_password.<db>` (module-specific; see the cloud README), then apply. The stack rewrites both URL secrets. Then restart api and worker |
| Valkey/Redis auth (`REDIS_URL`) | 180 days | AWS: replace the auth token through `-replace`. Azure: `az redisenterprise database regenerate-key`, then apply. GCP: no auth (private network + TLS) |
| Razorpay / RazorpayX | on staff change, or yearly | regenerate in the dashboard, `velvet secrets set` for each key, then update the webhook secret in the dashboard **after** setting it in Velvet Pitch |
| Cashfree PG / Payouts | on staff change, or yearly | regenerate the keys, `velvet secrets set` for the `CASHFREE_*` keys, then rotate the webhook secrets the same way. Payouts uses IP allow-listing plus the public key: update `CASHFREE_PAYOUT_PUBLIC_KEY` |
| `META_APP_SECRET`, `YOUTUBE_API_KEY`, `OTP_API_KEY`, `KYC_API_KEY`, `EMAIL_API_KEY`, `FCM_CREDENTIALS` | yearly, or on suspected leak | regenerate at the provider, then `velvet secrets set` |
| KMS / Key Vault / Cloud KMS keys | automatic (yearly on AWS/Azure; 90 days on GCP) | no action; envelope ciphertexts carry the key id/version |
| GitHub OIDC trust | no static credentials | review the deploy role's trust subjects quarterly |

`velvet secrets set` writes a new version to the secret store and, unless `--no-restart`, forces new tasks, revisions or instances:
- AWS: ECS force-new-deployment.
- Azure: revision restart.
- GCP: a new revision with an updated label.

After rotating, check with `pnpm velvet doctor --env $ENV`.

If a secret is exposed in git, rotate it at the provider **first**, then purge the history, then confirm that gitleaks is clean.

## 5. Routine operations

- **Alarms** go to `alarm_email`:
  - api 5xx and unhealthy targets
  - DB CPU and storage
  - Redis memory
  - scheduler DLQ / job failures
  - WAF block spikes
  - Triage alarms within 15 minutes during business hours.
- **Scheduled jobs**: re-run any job by hand.
  - AWS: `aws ecs run-task` with the worker job task def and the override `JOB_NAME=<job>`.
  - Azure: `az containerapp job start -n velvet-$ENV-<job> -g rg-velvet-$ENV`.
  - GCP: `gcloud run jobs execute <project>-$ENV-<job> --region asia-south1 --wait`.
  - Jobs are idempotent.
- **Logs**: retention is 365 days in prod, stored in India regions. This meets the DPDP minimum of 1 year and CERT-In's 180 days.
- **Admin access**: `admin_allowed_cidrs` restricts `/admin/*` and the `admin.` host at the WAF. To change it, edit tfvars and redeploy.
- **Payment provider switch**: done in Admin → Integrations (runtime, audited). No deploy is needed if the secrets are already set.

## 6. Security incident response

There are two legal clocks, and both start at **detection** (when Velvet Pitch becomes aware):

| Clock | Deadline | To | Content |
|---|---|---|---|
| **CERT-In** (Directions 28 Apr 2022) | **6 hours** | incident@cert-in.org.in (form on cert-in.org.in) | incident type, time detected, affected systems, initial indicators, POC |
| **DPDP Board** (Rule 7) | initial intimation **without delay**; detailed report **within 72 hours** | Data Protection Board portal | nature, extent, timing, location, likely impact, mitigation, findings on cause, remedial measures, notifications made |
| **Affected Data Principals** (Rule 7) | **without delay** | email, in-app and WhatsApp template | what happened, likely consequences, mitigation, steps they can take, contact for queries (grievance officer) |

### Steps

**T+0: detect and declare**
- Open an incident in the admin console (`security_incidents`; this starts the timers) and a dedicated channel.
- Assign the roles:
  - Incident Commander
  - Tech Lead
  - Comms / Legal (DPO / grievance officer)
  - Scribe
- Preserve evidence. Do not delete logs, and snapshot affected resources:
  - AWS: RDS snapshot, EBS/S3 versions
  - Azure: PG backup, storage snapshots
  - GCP: Cloud SQL backup on demand

**T+0 to T+2h: contain**
- Revoke the compromised credentials: rotate secrets (§4), revoke sessions (admin "log out all devices", or bump the JWT key), and disable the affected staff accounts.
- Block the attack at the edge with a WAF IP or geo block rule:
  - AWS WAF IP set
  - Front Door custom rule
  - Cloud Armor rule
- If KYC or PII exposure is suspected, take KYC view URLs offline by restricting the `kyc.view_document` permission. Signed URLs expire within 5 minutes.
- Pause payouts (admin: disable the `payouts` capability) if financial fraud is suspected.

**Before T+6h: CERT-In report**
- Send the initial report even if facts are incomplete, and follow up as you learn more.
- Record `certin_6h_at`.

**T+0 to T+24h: scope**
- Use audit logs (hash-chained `audit_log`), cloud audit trails (CloudTrail / Activity Log / Cloud Audit Logs), WAF logs and application logs. All are retained in India.
- Work out which data categories were affected (contact, KYC, bank, payouts) and the number of principals.

**Without delay: DPDP Board initial intimation**
- Send it as soon as a personal-data breach is confirmed.
- Record `board_initial_at`.

**Without delay: notify affected principals**
- Use the bulk-notify job (email, in-app and WhatsApp), with the message approved by DPO/Legal.
- Record `users_notified_at`.

**Before T+72h: DPDP Board detailed report**
- Include the root cause, the remediation, and evidence of the notifications.
- If facts are still emerging, request an extension in writing.
- Record `board_72h_at`.

**Recover**
- Restore from clean backups if integrity was affected (§2).
- Redeploy from a known-good SHA.
- Rotate all secrets that touched the affected systems.

**Post-incident (≤ 10 days)**
- Blameless review, with action items tracked to closure.
- Update this runbook and the WAF rules.
- Add a regression test (BOLA / contact-leak suites).

### Contacts (fill in at go-live)

| Role | Name | Phone | Email |
|---|---|---|---|
| Incident Commander (primary) | | | |
| CERT-In point of contact | | | |
| DPO / Grievance Officer | | | |
| Cloud provider support (Enterprise/Business) | | | |
| Payment providers (Razorpay / Cashfree) risk desk | | | |

## 7. Useful commands

```bash
pnpm velvet doctor --env prod --dns
pnpm velvet secrets set --env prod --key CASHFREE_SECRET_KEY
pnpm velvet deploy staging --allow-dirty
tofu -chdir=infra/$CLOUD/stack output -json | jq '.platform.value'
pnpm velvet destroy staging
```

`velvet destroy` asks you to type a confirmation; for prod you must also type the domain. It destroys the stack only, and the bootstrap state backend is kept. RDS and Cloud SQL deletion protection and Key Vault purge protection must be lifted deliberately before a prod destroy.
