output "communication_service_id" {
  value = azurerm_communication_service.this.id
}

output "endpoint" {
  description = "AZURE_COMMUNICATION_ENDPOINT"
  value       = "https://${azurerm_communication_service.this.hostname}"
}

output "sender_address" {
  value = "${azurerm_email_communication_service_domain_sender_username.this.name}@${var.sender_domain}"
}

output "dns_records" {
  value = local.dns_records
}
