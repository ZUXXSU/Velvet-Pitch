data "azurerm_client_config" "current" {}

resource "azurerm_key_vault" "this" {
  name                          = var.name
  resource_group_name           = var.resource_group_name
  location                      = var.location
  tenant_id                     = var.tenant_id
  sku_name                      = "premium"
  rbac_authorization_enabled    = true
  purge_protection_enabled      = true
  soft_delete_retention_days    = 90
  public_network_access_enabled = true
  tags                          = var.tags

  network_acls {
    default_action = "Allow"
    bypass         = "AzureServices"
  }
}

resource "azurerm_role_assignment" "operator" {
  scope                = azurerm_key_vault.this.id
  role_definition_name = "Key Vault Administrator"
  principal_id         = data.azurerm_client_config.current.object_id

  lifecycle {
    ignore_changes = [principal_id, principal_type]
  }
}

resource "azurerm_role_assignment" "app_secrets" {
  scope                = azurerm_key_vault.this.id
  role_definition_name = "Key Vault Secrets User"
  principal_id         = var.app_principal_id
  principal_type       = "ServicePrincipal"
}

resource "azurerm_role_assignment" "app_crypto" {
  scope                = azurerm_key_vault.this.id
  role_definition_name = "Key Vault Crypto User"
  principal_id         = var.app_principal_id
  principal_type       = "ServicePrincipal"
}

resource "azurerm_role_assignment" "storage_cmk" {
  scope                = azurerm_key_vault.this.id
  role_definition_name = "Key Vault Crypto Service Encryption User"
  principal_id         = var.storage_principal_id
  principal_type       = "ServicePrincipal"
}

resource "time_sleep" "rbac" {
  create_duration = "90s"

  depends_on = [
    azurerm_role_assignment.operator,
    azurerm_role_assignment.app_secrets,
    azurerm_role_assignment.app_crypto,
    azurerm_role_assignment.storage_cmk,
  ]
}

resource "azurerm_key_vault_key" "pii" {
  name         = "kek-pii"
  key_vault_id = azurerm_key_vault.this.id
  key_type     = "RSA-HSM"
  key_size     = 3072
  key_opts     = ["wrapKey", "unwrapKey", "encrypt", "decrypt"]

  rotation_policy {
    automatic {
      time_before_expiry = "P30D"
    }
    expire_after         = "P2Y"
    notify_before_expiry = "P29D"
  }

  depends_on = [time_sleep.rbac]
}

resource "azurerm_key_vault_key" "storage" {
  name         = "kek-storage"
  key_vault_id = azurerm_key_vault.this.id
  key_type     = "RSA-HSM"
  key_size     = 3072
  key_opts     = ["wrapKey", "unwrapKey"]

  rotation_policy {
    automatic {
      time_before_expiry = "P30D"
    }
    expire_after         = "P2Y"
    notify_before_expiry = "P29D"
  }

  depends_on = [time_sleep.rbac]
}

locals {
  secret_names = { for k in var.operator_secret_keys : k => lower(replace(k, "_", "-")) }
}

resource "azurerm_key_vault_secret" "operator" {
  for_each     = local.secret_names
  name         = each.value
  value        = "__SET_ME__"
  key_vault_id = azurerm_key_vault.this.id
  content_type = "text/plain"
  tags         = merge(var.tags, { env_key = each.key, managed_by = "velvet-cli" })

  lifecycle {
    ignore_changes = [value, content_type, tags, expiration_date]
  }

  depends_on = [time_sleep.rbac]
}

resource "azurerm_monitor_diagnostic_setting" "kv" {
  count                      = var.log_analytics_workspace_id == "" ? 0 : 1
  name                       = "diag-to-law"
  target_resource_id         = azurerm_key_vault.this.id
  log_analytics_workspace_id = var.log_analytics_workspace_id

  enabled_log {
    category_group = "audit"
  }

  enabled_metric {
    category = "AllMetrics"
  }
}
