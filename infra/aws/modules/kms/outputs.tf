output "pii_key_arn" {
  value = aws_kms_key.this["pii"].arn
}

output "kyc_key_arn" {
  value = aws_kms_key.this["kyc"].arn
}

output "rds_key_arn" {
  value = aws_kms_key.this["rds"].arn
}

output "logs_key_arn" {
  value = aws_kms_key.this["logs"].arn
}

output "dr_pii_key_arn" {
  value = aws_kms_replica_key.dr["pii"].arn
}

output "dr_kyc_key_arn" {
  value = aws_kms_replica_key.dr["kyc"].arn
}

output "dr_rds_key_arn" {
  value = aws_kms_replica_key.dr["rds"].arn
}

output "dr_logs_key_arn" {
  value = aws_kms_replica_key.dr["logs"].arn
}

output "key_arns" {
  value = { for k, v in aws_kms_key.this : k => v.arn }
}
