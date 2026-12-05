output "id" {
  value = azurerm_container_registry.this.id
}

output "name" {
  value = azurerm_container_registry.this.name
}

output "login_server" {
  value = azurerm_container_registry.this.login_server
}

output "repositories" {
  description = "Repositories pushed by CI (created on first push)."
  value       = ["api", "worker"]
}
