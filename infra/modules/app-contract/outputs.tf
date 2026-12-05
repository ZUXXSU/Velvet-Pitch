output "env" {
  description = "Non-secret env for api/worker (the stack's app_env output)."
  value       = local.backend_env

  precondition {
    condition     = length(local.missing_cloud_keys) == 0
    error_message = "cloud_env is missing required keys for ${var.cloud_provider}: ${join(", ", local.missing_cloud_keys)}"
  }
}

output "secret_refs" {
  description = "Secret env key -> platform reference (the stack's app_secret_refs output)."
  value       = { for k in local.backend_secret_keys : k => var.secret_refs[k] if contains(keys(var.secret_refs), k) }

  precondition {
    condition     = length(local.missing_secret_refs) == 0
    error_message = "secret_refs is missing: ${join(", ", local.missing_secret_refs)}"
  }
}

output "service_env" {
  description = "Per-deployable non-secret env: api, worker, migrate."
  value       = local.service_env
}

output "service_secret_refs" {
  description = "Per-deployable secret refs: api, worker, migrate."
  value       = local.service_secret_refs
}

output "operator_secret_keys" {
  description = "Secrets whose value is set by the operator (velvet setup / velvet secrets set)."
  value       = local.operator_secret_keys
}

output "infra_secret_keys" {
  description = "Secrets whose value is written by the stack."
  value       = ["DATABASE_URL", "DIRECT_DATABASE_URL", "REDIS_URL"]
}

output "edge_cache_paths" {
  description = "Paths cached long at the edge. Everything else (html, /v1, /docs) is not cached."
  value       = ["/_next/static/*", "/images/*", "/admin/_next/static/*", "/admin/images/*"]
}

output "webhook_paths" {
  description = "Provider webhook paths exempt from edge rate limiting."
  value       = ["/v1/webhooks/razorpay", "/v1/webhooks/razorpayx", "/v1/webhooks/cashfree", "/v1/webhooks/cashfree-payouts"]
}

output "scheduled_jobs" {
  description = "JOB_NAME -> schedule definition (IST/UTC/AWS forms)."
  value       = local.scheduled_jobs
}

output "migrate_command" {
  description = "Command for the one-off migrate job (api image)."
  value       = ["pnpm", "--filter", "@velvet/backend", "prisma", "migrate", "deploy"]
}

output "deployables" {
  description = "Image names and ports."
  value = {
    api    = { image = "api", port = 8080, health_path = "/v1/health" }
    worker = { image = "worker", port = 0, health_path = "" }
  }
}
