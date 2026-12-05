variable "storage_account_id" {
  type = string
}

variable "enabled" {
  description = "Enable Defender for Storage (malware scanning on upload) on the account."
  type        = bool
  default     = true
}

variable "manage_subscription_plan" {
  description = "Also manage the subscription-wide DefenderForStorageV2 plan. Set true in exactly one env per subscription."
  type        = bool
  default     = false
}

variable "malware_scan_cap_gb_per_month" {
  type    = number
  default = 5000
}
