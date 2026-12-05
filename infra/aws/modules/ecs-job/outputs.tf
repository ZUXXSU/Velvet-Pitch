output "family" {
  value = aws_ecs_task_definition.this.family
}

output "task_definition_arn" {
  value = aws_ecs_task_definition.this.arn
}

output "task_definition_arn_without_revision" {
  value = aws_ecs_task_definition.this.arn_without_revision
}

output "container_name" {
  value = var.container_name
}
