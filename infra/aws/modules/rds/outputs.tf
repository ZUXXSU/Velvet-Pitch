output "instance_id" {
  value = aws_db_instance.this.identifier
}

output "instance_arn" {
  value = aws_db_instance.this.arn
}

output "address" {
  value = aws_db_instance.this.address
}

output "security_group_id" {
  value = aws_security_group.this.id
}

output "secret_arns" {
  description = "DATABASE_URL / DIRECT_DATABASE_URL -> secret ARN."
  value       = { for k, s in aws_secretsmanager_secret.url : k => s.arn }
}
