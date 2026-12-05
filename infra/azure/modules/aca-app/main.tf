locals {
  secret_names = { for k, _ in var.secret_refs : k => lower(replace(k, "_", "-")) }
  has_ingress  = var.port > 0
  has_probes   = local.has_ingress && var.health_path != ""
}

resource "azurerm_container_app" "this" {
  name                         = var.name
  resource_group_name          = var.resource_group_name
  container_app_environment_id = var.environment_id
  revision_mode                = "Single"
  workload_profile_name        = "Consumption"
  tags                         = var.tags

  identity {
    type         = "UserAssigned"
    identity_ids = [var.identity_id]
  }

  registry {
    server   = var.registry_server
    identity = var.identity_id
  }

  dynamic "secret" {
    for_each = var.secret_refs
    content {
      name                = local.secret_names[secret.key]
      key_vault_secret_id = secret.value
      identity            = var.identity_id
    }
  }

  dynamic "ingress" {
    for_each = local.has_ingress ? [1] : []
    content {
      external_enabled           = true
      target_port                = var.port
      transport                  = "auto"
      allow_insecure_connections = false

      traffic_weight {
        latest_revision = true
        percentage      = 100
      }
    }
  }

  template {
    min_replicas = var.min_replicas
    max_replicas = var.max_replicas

    container {
      name    = "app"
      image   = var.image
      cpu     = var.cpu
      memory  = var.memory
      command = length(var.command) > 0 ? var.command : null

      dynamic "env" {
        for_each = var.env
        content {
          name  = env.key
          value = env.value
        }
      }

      dynamic "env" {
        for_each = var.secret_refs
        content {
          name        = env.key
          secret_name = local.secret_names[env.key]
        }
      }

      dynamic "startup_probe" {
        for_each = local.has_probes ? [1] : []
        content {
          transport               = "HTTP"
          port                    = var.port
          path                    = var.health_path
          interval_seconds        = 5
          timeout                 = 3
          failure_count_threshold = 24
        }
      }

      dynamic "liveness_probe" {
        for_each = local.has_probes ? [1] : []
        content {
          transport               = "HTTP"
          port                    = var.port
          path                    = var.health_path
          interval_seconds        = 15
          timeout                 = 5
          failure_count_threshold = 3
        }
      }

      dynamic "readiness_probe" {
        for_each = local.has_probes ? [1] : []
        content {
          transport               = "HTTP"
          port                    = var.port
          path                    = var.health_path
          interval_seconds        = 10
          timeout                 = 5
          failure_count_threshold = 3
          success_count_threshold = 1
        }
      }
    }

    dynamic "http_scale_rule" {
      for_each = local.has_ingress ? [1] : []
      content {
        name                = "http-concurrency"
        concurrent_requests = tostring(var.concurrent_requests)
      }
    }
  }
}
