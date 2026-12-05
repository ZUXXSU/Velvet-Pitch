output "edge_certificate_arn" {
  value = aws_acm_certificate.edge.arn
}

output "regional_certificate_arn" {
  value = aws_acm_certificate.regional.arn
}

output "validation_records" {
  value = local.validation_records
}

output "validation_records_by_domain" {
  value = local.validation_by_domain
}
