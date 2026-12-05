output "id" {
  value = azurerm_key_vault.this.id
}

output "name" {
  value = azurerm_key_vault.this.name
}

output "vault_uri" {
  value = azurerm_key_vault.this.vault_uri
}

output "pii_key_versionless_id" {
  description = "KMS_KEY_ID on Azure."
  value       = azurerm_key_vault_key.pii.versionless_id
}

output "storage_key_versionless_id" {
  value = azurerm_key_vault_key.storage.versionless_id
}

output "secret_refs" {
  description = "Env key -> versionless Key Vault secret URL."
  value       = { for k, s in azurerm_key_vault_secret.operator : k => s.versionless_id }
}

output "rbac_ready" {
  description = "Dependency handle: data-plane RBAC has propagated."
  value       = time_sleep.rbac.id
}
