output "app_id" {
  value = azurerm_user_assigned_identity.app.id
}

output "app_client_id" {
  value = azurerm_user_assigned_identity.app.client_id
}

output "app_principal_id" {
  value = azurerm_user_assigned_identity.app.principal_id
}

output "storage_id" {
  value = azurerm_user_assigned_identity.storage.id
}

output "storage_principal_id" {
  value = azurerm_user_assigned_identity.storage.principal_id
}
