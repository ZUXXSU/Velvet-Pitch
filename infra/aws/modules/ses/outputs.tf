output "identity_arn" {
  value = aws_sesv2_email_identity.this.arn
}

output "configuration_set_name" {
  value = aws_sesv2_configuration_set.this.configuration_set_name
}

output "configuration_set_arn" {
  value = aws_sesv2_configuration_set.this.arn
}

output "events_topic_arn" {
  value = aws_sns_topic.events.arn
}

output "dns_records" {
  value = local.dns_records
}

output "dns_records_map" {
  description = "Static key -> record (for Route 53 for_each)."
  value       = local.dns_records_map
}
