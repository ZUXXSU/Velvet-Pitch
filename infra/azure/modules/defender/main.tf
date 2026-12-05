resource "azurerm_security_center_subscription_pricing" "storage" {
  count         = var.enabled && var.manage_subscription_plan ? 1 : 0
  tier          = "Standard"
  resource_type = "StorageAccounts"
  subplan       = "DefenderForStorageV2"

  extension {
    name                            = "OnUploadMalwareScanning"
    additional_extension_properties = {
      CapGBPerMonthPerStorageAccount = tostring(var.malware_scan_cap_gb_per_month)
    }
  }

  extension {
    name = "SensitiveDataDiscovery"
  }
}

resource "azurerm_security_center_storage_defender" "this" {
  count                                       = var.enabled ? 1 : 0
  storage_account_id                          = var.storage_account_id
  override_subscription_settings_enabled      = true
  malware_scanning_on_upload_enabled          = true
  malware_scanning_on_upload_cap_gb_per_month = var.malware_scan_cap_gb_per_month
  sensitive_data_discovery_enabled            = true

  depends_on = [azurerm_security_center_subscription_pricing.storage]
}
