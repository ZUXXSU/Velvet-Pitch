output "app_env" {
  value = module.contract.env
}

output "app_secret_refs" {
  value = module.contract.secret_refs
}

output "image_registry" {
  value = module.registry.registry_url
}

output "api_url" {
  value = local.api_url
}

output "web_url" {
  value = local.web_url
}

output "admin_url" {
  value = local.admin_url
}

output "cdn_url" {
  value = local.cdn_url
}

output "migrate_job_name" {
  value = module.migrate.family
}

output "deploy_identity" {
  value = var.deploy_identity
}

locals {
  cloudfront_ids = join(",", [for k in ["app", "cdn"] : module.storage.distribution_ids[k]])
}

output "platform" {
  value = {
    cloud           = "aws"
    region          = var.region
    cluster         = aws_ecs_cluster.this.name
    subnets         = join(",", module.network.app_subnet_ids)
    security_groups = aws_security_group.app.id
    services        = join(",", keys(local.services))
    cloudfront_ids  = local.cloudfront_ids
  }
}

output "dns_records" {
  value = concat(
    module.certs.validation_records,
    local.edge_records,
    [local.origin_record, local.caa_record],
    module.ses.dns_records,
  )
}

output "dns_validation_records" {
  value = module.certs.validation_records
}
