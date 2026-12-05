variable "project" {
  type    = string
  default = "velvet"
}

variable "env" {
  type = string
  validation {
    condition     = contains(["staging", "prod"], var.env)
    error_message = "env must be staging or prod."
  }
}

variable "region" {
  type    = string
  default = "centralindia"
}

variable "dr_region" {
  type    = string
  default = "southindia"
}

variable "size_preset" {
  type    = string
  default = "small"
  validation {
    condition     = contains(["small", "ha"], var.size_preset)
    error_message = "size_preset must be small or ha."
  }
}

variable "domain" {
  type = string
}

variable "api_subdomain" {
  type    = string
  default = "api"
}

variable "web_subdomain" {
  type    = string
  default = "app"
}

variable "admin_subdomain" {
  type    = string
  default = "admin"
}

variable "cdn_subdomain" {
  type    = string
  default = "cdn"
}

variable "image_tag" {
  type    = string
  default = "bootstrap"
}

variable "email_provider" {
  type    = string
  default = "acs"
  validation {
    condition     = contains(["acs", "resend", "postmark", "smtp", "ses"], var.email_provider)
    error_message = "email_provider must be acs, resend, postmark, smtp or ses."
  }
}

variable "email_from" {
  type = string
}

variable "email_sender_domain" {
  type = string
}

variable "github_repo" {
  type = string
}

variable "admin_allowed_cidrs" {
  type    = list(string)
  default = []
}

variable "admin_host_enabled" {
  type    = bool
  default = true
}

variable "cashfree_env" {
  type    = string
  default = "production"
  validation {
    condition     = contains(["sandbox", "production"], var.cashfree_env)
    error_message = "cashfree_env must be sandbox or production."
  }
}

variable "alarm_email" {
  type = string
}

variable "log_level" {
  type    = string
  default = "info"
}

variable "razorpay_key_id" {
  type    = string
  default = ""
}

variable "razorpayx_account_no" {
  type    = string
  default = ""
}

variable "meta_app_id" {
  type    = string
  default = ""
}

variable "fcm_project_id" {
  type    = string
  default = ""
}

variable "otp_provider" {
  type    = string
  default = "msg91"
}

variable "kyc_provider" {
  type    = string
  default = "cashfree"
}

variable "deploy_identity" {
  description = "Deploy UAMI client id (bootstrap output deploy_client_id)."
  type        = string
  default     = ""
}

variable "subscription_id" {
  type = string
}

variable "tenant_id" {
  type = string
}

variable "frontdoor_sku" {
  description = "Premium adds managed WAF rules (DRS 2.1, Bot Manager) and Private Link (~$330/mo base). Standard ~$35/mo base, custom rules only."
  type        = string
  default     = "Premium_AzureFrontDoor"
  validation {
    condition     = contains(["Premium_AzureFrontDoor", "Standard_AzureFrontDoor"], var.frontdoor_sku)
    error_message = "frontdoor_sku must be Premium_AzureFrontDoor or Standard_AzureFrontDoor."
  }
}

variable "vnet_cidr" {
  type    = string
  default = "10.40.0.0/16"
}

variable "enable_defender" {
  description = "Defender for Storage malware scanning on the account."
  type        = bool
  default     = true
}

variable "defender_manage_subscription_plan" {
  description = "Manage the subscription-wide Defender for Storage plan (true in one env per subscription)."
  type        = bool
  default     = false
}

variable "otel_exporter_otlp_endpoint" {
  description = "Empty = OTLP export disabled; telemetry goes to App Insights via APPLICATIONINSIGHTS_CONNECTION_STRING."
  type        = string
  default     = ""
}
