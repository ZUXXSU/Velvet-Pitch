output "app_env" {
  description = "Non-secret env for api/worker."
  value       = module.contract.env
}

output "app_secret_refs" {
  description = "Secret env key -> projects/<p>/secrets/<id>."
  value       = module.contract.secret_refs
}

output "image_registry" {
  value = module.registry.image_registry
}

output "api_url" {
  value = local.urls["api"]
}

output "web_url" {
  value = local.urls["web"]
}

output "admin_url" {
  value = local.urls["admin"]
}

output "cdn_url" {
  value = local.urls["cdn"]
}

output "migrate_job_name" {
  value = module.migrate.name
}

output "deploy_identity" {
  value = var.deploy_identity
}

output "platform" {
  value = {
    cloud       = "gcp"
    region      = var.region
    project     = var.project_id
    url_map     = module.edge.url_map
    services    = module.api.name
    worker_pool = module.worker.name
  }
}

output "dns_validation_records" {
  value = module.certs.validation_records
}

output "dns_records" {
  value = concat(
    module.certs.validation_records,
    [
      {
        name    = var.domain
        type    = "CAA"
        value   = "0 issue \"pki.goog\""
        purpose = "Allow Google Trust Services to issue the managed certificate (add alongside existing CAA records)"
      },
      {
        name    = "_dmarc.${var.email_sender_domain}"
        type    = "TXT"
        value   = "v=DMARC1; p=quarantine; adkim=s; aspf=s; rua=mailto:dmarc@${var.domain}"
        purpose = "DMARC for the sender domain"
      },
      {
        name    = var.email_sender_domain
        type    = "INFO"
        value   = "Add the SPF/DKIM/return-path records shown by ${var.email_provider} for ${var.email_sender_domain}"
        purpose = "Email provider domain verification (provider-issued values)"
      },
    ],
  )
}
