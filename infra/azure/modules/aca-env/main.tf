resource "azurerm_container_app_environment" "this" {
  name                               = "cae-${var.name_prefix}"
  resource_group_name                = var.resource_group_name
  location                           = var.location
  infrastructure_subnet_id           = var.infrastructure_subnet_id
  infrastructure_resource_group_name = "rg-${var.name_prefix}-aca-infra"
  internal_load_balancer_enabled     = false
  zone_redundancy_enabled            = var.zone_redundant
  logs_destination                   = "log-analytics"
  log_analytics_workspace_id         = var.log_analytics_workspace_id
  tags                               = var.tags

  workload_profile {
    name                  = "Consumption"
    workload_profile_type = "Consumption"
  }
}
