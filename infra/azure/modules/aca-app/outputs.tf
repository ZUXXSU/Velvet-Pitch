output "id" {
  value = azurerm_container_app.this.id
}

output "name" {
  value = azurerm_container_app.this.name
}

output "fqdn" {
  description = "Ingress FQDN (empty for worker)."
  value       = local.has_ingress ? azurerm_container_app.this.ingress[0].fqdn : ""
}
