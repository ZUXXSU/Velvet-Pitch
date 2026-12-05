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
  default = "ap-south-1"
}

variable "dr_region" {
  type    = string
  default = "ap-south-2"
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
  description = "Root domain for this environment, e.g. velvetpitch.in or staging.velvetpitch.in."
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
  description = "Image tag (git SHA) deployed to every service and job."
  type        = string
  default     = "bootstrap"
}

variable "email_provider" {
  type    = string
  default = "ses"
  validation {
    condition     = contains(["ses", "resend", "postmark", "smtp"], var.email_provider)
    error_message = "email_provider on AWS must be ses, resend, postmark or smtp."
  }
}

variable "email_from" {
  description = "Sender address; empty = no-reply@<email_sender_domain>."
  type        = string
  default     = ""
}

variable "email_sender_domain" {
  description = "SES identity domain; empty = mail.<domain>."
  type        = string
  default     = ""
}

variable "github_repo" {
  description = "owner/name"
  type        = string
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
  type    = string
  default = ""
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
  description = "Deploy role ARN from the bootstrap (echoed as an output)."
  type        = string
  default     = ""
}

variable "route53_zone_id" {
  description = "Public hosted zone for var.domain. When set, the stack creates every DNS record itself."
  type        = string
  default     = ""
}

variable "otel_exporter_otlp_endpoint" {
  type    = string
  default = "http://localhost:4317"
}

variable "vpc_cidr" {
  type    = string
  default = "10.40.0.0/16"
}
