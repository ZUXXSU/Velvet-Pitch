data "aws_region" "current" {}

locals {
  container = merge(
    {
      name      = var.container_name
      image     = var.image
      essential = true
      environment = [
        for k in sort(keys(var.environment)) : { name = k, value = var.environment[k] }
      ]
      secrets = [
        for k in sort(keys(var.secrets)) : { name = k, valueFrom = var.secrets[k] }
      ]
      linuxParameters = { initProcessEnabled = true }
      stopTimeout     = 120
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = var.log_group_name
          awslogs-region        = data.aws_region.current.region
          awslogs-stream-prefix = var.container_name
        }
      }
    },
    var.command == null ? {} : { command = var.command },
  )
}

resource "aws_ecs_task_definition" "this" {
  family                   = var.family
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = tostring(var.cpu)
  memory                   = tostring(var.memory)
  task_role_arn            = var.task_role_arn
  execution_role_arn       = var.execution_role_arn

  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "ARM64"
  }

  ephemeral_storage {
    size_in_gib = var.ephemeral_storage_gib
  }

  container_definitions = jsonencode([local.container])
  tags                  = var.tags
}
