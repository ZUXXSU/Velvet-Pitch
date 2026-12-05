output "id" {
  value = azurerm_storage_account.this.id
}

output "name" {
  value = azurerm_storage_account.this.name
}

output "blob_host" {
  value = azurerm_storage_account.this.primary_blob_host
}

output "public_container" {
  value = azurerm_storage_container.public.name
}

output "private_container" {
  value = azurerm_storage_container.private.name
}
