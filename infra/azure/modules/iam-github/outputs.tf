output "client_id" {
  value = azurerm_user_assigned_identity.deploy.client_id
}

output "principal_id" {
  value = azurerm_user_assigned_identity.deploy.principal_id
}

output "id" {
  value = azurerm_user_assigned_identity.deploy.id
}

output "federated_subjects" {
  value = values(local.subjects)
}
