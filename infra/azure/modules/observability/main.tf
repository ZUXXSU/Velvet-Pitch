resource "azurerm_log_analytics_workspace" "this" {
  name                = "law-${var.name_prefix}"
  resource_group_name = var.resource_group_name
  location            = var.location
  sku                 = "PerGB2018"
  retention_in_days   = var.retention_days
  tags                = var.tags
}

resource "azurerm_application_insights" "this" {
  name                = "appi-${var.name_prefix}"
  resource_group_name = var.resource_group_name
  location            = var.location
  workspace_id        = azurerm_log_analytics_workspace.this.id
  application_type    = "Node.JS"
  retention_in_days   = var.retention_days
  sampling_percentage = 100
  tags                = var.tags
}

resource "azurerm_monitor_action_group" "this" {
  name                = "ag-${var.name_prefix}"
  resource_group_name = var.resource_group_name
  short_name          = substr(replace(var.name_prefix, "-", ""), 0, 12)
  tags                = var.tags

  email_receiver {
    name                    = "oncall"
    email_address           = var.alarm_email
    use_common_alert_schema = true
  }
}

locals {
  alerts = {
    api-5xx = {
      scope       = var.api_container_app_id
      namespace   = "Microsoft.App/containerApps"
      metric      = "Requests"
      aggregation = "Total"
      operator    = "GreaterThan"
      threshold   = 25
      severity    = 1
      description = "API 5xx responses > 25 in 5 min"
      dimension   = { name = "statusCodeCategory", values = ["5xx"] }
    }
    api-restarts = {
      scope       = var.api_container_app_id
      namespace   = "Microsoft.App/containerApps"
      metric      = "RestartCount"
      aggregation = "Total"
      operator    = "GreaterThan"
      threshold   = 3
      severity    = 2
      description = "API replica restarts > 3 in 5 min"
      dimension   = null
    }
    pg-cpu = {
      scope       = var.postgres_server_id
      namespace   = "Microsoft.DBforPostgreSQL/flexibleServers"
      metric      = "cpu_percent"
      aggregation = "Average"
      operator    = "GreaterThan"
      threshold   = 80
      severity    = 2
      description = "Postgres CPU > 80%"
      dimension   = null
    }
    pg-storage = {
      scope       = var.postgres_server_id
      namespace   = "Microsoft.DBforPostgreSQL/flexibleServers"
      metric      = "storage_percent"
      aggregation = "Average"
      operator    = "GreaterThan"
      threshold   = 85
      severity    = 1
      description = "Postgres storage > 85%"
      dimension   = null
    }
    redis-memory = {
      scope       = var.redis_id
      namespace   = "Microsoft.Cache/redisEnterprise"
      metric      = "usedmemorypercentage"
      aggregation = "Maximum"
      operator    = "GreaterThan"
      threshold   = 85
      severity    = 2
      description = "Managed Redis memory > 85% (BullMQ uses noeviction)"
      dimension   = null
    }
    frontdoor-5xx = {
      scope       = var.frontdoor_profile_id
      namespace   = "Microsoft.Cdn/profiles"
      metric      = "Percentage5XX"
      aggregation = "Average"
      operator    = "GreaterThan"
      threshold   = 5
      severity    = 1
      description = "Front Door 5xx > 5%"
      dimension   = null
    }
  }

  active_alerts = var.alerts_enabled ? local.alerts : {}
}

resource "azurerm_monitor_metric_alert" "this" {
  for_each            = local.active_alerts
  name                = "alert-${var.name_prefix}-${each.key}"
  resource_group_name = var.resource_group_name
  scopes              = [each.value.scope]
  description         = each.value.description
  severity            = each.value.severity
  frequency           = "PT1M"
  window_size         = "PT5M"
  auto_mitigate       = true
  tags                = var.tags

  criteria {
    metric_namespace = each.value.namespace
    metric_name      = each.value.metric
    aggregation      = each.value.aggregation
    operator         = each.value.operator
    threshold        = each.value.threshold

    dynamic "dimension" {
      for_each = each.value.dimension == null ? [] : [each.value.dimension]
      content {
        name     = dimension.value.name
        operator = "Include"
        values   = dimension.value.values
      }
    }
  }

  action {
    action_group_id = azurerm_monitor_action_group.this.id
  }
}
