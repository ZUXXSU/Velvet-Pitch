output "profile_id" {
  value = azurerm_cdn_frontdoor_profile.this.id
}

output "profile_name" {
  value = azurerm_cdn_frontdoor_profile.this.name
}

output "sku_name" {
  value = azurerm_cdn_frontdoor_profile.this.sku_name
}

output "custom_domain_ids" {
  value = { for k, d in azurerm_cdn_frontdoor_custom_domain.this : k => d.id }
}

output "validation_records" {
  value = [
    for k, d in azurerm_cdn_frontdoor_custom_domain.this : {
      name    = "_dnsauth.${d.host_name}"
      type    = "TXT"
      value   = d.validation_token
      purpose = "frontdoor-domain-validation-${k}"
    }
  ]
}
