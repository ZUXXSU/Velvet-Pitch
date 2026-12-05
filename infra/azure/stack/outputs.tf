output "app_env" {
  value = module.contract.env
}

output "app_secret_refs" {
  value = module.contract.secret_refs
}

output "image_registry" {
  value = module.registry.login_server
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
  value = module.migrate.name
}

output "deploy_identity" {
  value = var.deploy_identity
}

output "platform" {
  value = {
    cloud               = "azure"
    region              = var.region
    resource_group      = azurerm_resource_group.main.name
    frontdoor_profile   = module.certs.profile_name
    frontdoor_endpoints = join(",", module.frontdoor.endpoint_names)
    container_apps      = join(",", [module.api.name, module.worker.name])
    key_vault           = module.secrets.name
  }
}

output "dns_records" {
  value = concat(
    module.certs.validation_records,
    [
      for k, host in local.hostnames : {
        name    = host
        type    = "CNAME"
        value   = k == "cdn" ? module.frontdoor.cdn_endpoint_host : module.frontdoor.web_endpoint_host
        purpose = "frontdoor-${k}"
      }
    ],
    module.email.dns_records,
  )
}

output "dns_validation_records" {
  value = module.certs.validation_records
}
