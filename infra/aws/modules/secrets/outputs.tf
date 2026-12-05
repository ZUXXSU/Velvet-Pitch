output "secret_arns" {
  description = "KEY -> secret ARN (used as ECS secrets[].valueFrom)."
  value       = { for k, s in aws_secretsmanager_secret.this : k => s.arn }
}
