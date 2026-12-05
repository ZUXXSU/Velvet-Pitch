variable "project" {
  description = "Resource name prefix."
  type        = string
  default     = "velvet"
}

variable "env" {
  type = string
  validation {
    condition     = contains(["staging", "prod"], var.env)
    error_message = "env must be staging or prod."
  }
}

variable "project_id" {
  description = "GCP project id for this environment."
  type        = string
}

variable "region" {
  type    = string
  default = "asia-south1"
}

variable "dr_region" {
  type    = string
  default = "asia-south2"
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
  description = "Root domain, e.g. velvetpitch.in"
  type        = string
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
  description = "Git SHA set by CI."
  type        = string
  default     = "bootstrap"
}

variable "email_provider" {
  description = "resend | postmark | ses (cross-cloud) | smtp"
  type        = string
  default     = "resend"
  validation {
    condition     = contains(["resend", "postmark", "ses", "smtp"], var.email_provider)
    error_message = "On GCP email_provider must be resend, postmark, ses or smtp."
  }
}

variable "email_from" {
  type = string
}

variable "email_sender_domain" {
  type = string
}

variable "github_repo" {
  description = "owner/name"
  type        = string
}

variable "admin_allowed_cidrs" {
  description = "[] = no IP restriction (SSO+MFA still enforced). Max 4 on GCP."
  type        = list(string)
  default     = []
}

variable "admin_host_enabled" {
  description = "true: admin.<domain> is an extra host routed to the api service (ADMIN_HOSTS)."
  type        = bool
  default     = true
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
  description = "Deploy service-account email (bootstrap output deploy_service_account)."
  type        = string
  default     = ""
}

variable "keyring_name" {
  description = "KMS key ring name; key rings cannot be deleted, so set a new name when re-creating an env. Default velvet-<env>."
  type        = string
  default     = ""
}
