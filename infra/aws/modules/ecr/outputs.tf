output "registry_url" {
  description = "Image prefix: <registry_url>/<name>:<tag>."
  value       = "${data.aws_caller_identity.current.account_id}.dkr.ecr.${data.aws_region.current.region}.amazonaws.com/${var.repository_prefix}"
}

output "registry_host" {
  value = "${data.aws_caller_identity.current.account_id}.dkr.ecr.${data.aws_region.current.region}.amazonaws.com"
}

output "repository_arns" {
  value = { for k, r in aws_ecr_repository.this : k => r.arn }
}
