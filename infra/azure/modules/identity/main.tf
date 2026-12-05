resource "azurerm_user_assigned_identity" "app" {
  name                = "id-${var.name_prefix}-app"
  resource_group_name = var.resource_group_name
  location            = var.location
  tags                = var.tags
}

resource "azurerm_user_assigned_identity" "storage" {
  name                = "id-${var.name_prefix}-storage"
  resource_group_name = var.resource_group_name
  location            = var.location
  tags                = var.tags
}
