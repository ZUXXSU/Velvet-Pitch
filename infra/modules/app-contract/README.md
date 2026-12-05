# app-contract (pure HCL)

Builds the runtime env contract from per-cloud values. Used by `infra/{aws,azure,gcp}/stack`.

Outputs: `env`, `secret_refs` (→ stack `app_env`, `app_secret_refs`), `service_env`, `service_secret_refs`,
`operator_secret_keys`, `infra_secret_keys`, `scheduled_jobs`, `migrate_command`, `deployables`.

Preconditions fail the plan when a cloud-specific key (e.g. `AWS_REGION`) or a secret reference is missing.
Contract: `infra/contract/env.schema.json`, `infra/contract/outputs.md`.
