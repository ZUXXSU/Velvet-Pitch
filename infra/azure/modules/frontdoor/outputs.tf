output "endpoint_names" {
  description = "Ordered: web, cdn."
  value       = [azurerm_cdn_frontdoor_endpoint.web.name, azurerm_cdn_frontdoor_endpoint.cdn.name]
}

output "web_endpoint_host" {
  value = azurerm_cdn_frontdoor_endpoint.web.host_name
}

output "cdn_endpoint_host" {
  value = azurerm_cdn_frontdoor_endpoint.cdn.host_name
}

output "firewall_policy_id" {
  value = azurerm_cdn_frontdoor_firewall_policy.this.id
}
