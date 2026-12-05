variable "cloud_provider" {
  description = "aws | azure | gcp | local"
  type        = string
  validation {
    condition     = contains(["aws", "azure", "gcp", "local"], var.cloud_provider)
    error_message = "cloud_provider must be one of aws, azure, gcp, local."
  }
}

variable "app_env" {
  description = "staging | prod | local"
  type        = string
  validation {
    condition     = contains(["staging", "prod", "local"], var.app_env)
    error_message = "app_env must be staging, prod or local."
  }
}

variable "log_level" {
  type    = string
  default = "info"
  validation {
    condition     = contains(["fatal", "error", "warn", "info", "debug", "trace"], var.log_level)
    error_message = "log_level must be a pino level."
  }
}

variable "public_api_url" {
  type = string
}

variable "public_web_url" {
  type = string
}

variable "public_admin_url" {
  type = string
}

variable "cdn_url" {
  type = string
}

variable "redis_tls" {
  type    = bool
  default = true
}

variable "redis_cluster" {
  type    = bool
  default = false
}

variable "storage_bucket_public" {
  type = string
}

variable "storage_bucket_private" {
  type = string
}

variable "storage_signed_url_ttl" {
  description = "Seconds; KYC view URLs must be <= 300."
  type        = number
  default     = 300
  validation {
    condition     = var.storage_signed_url_ttl > 0 && var.storage_signed_url_ttl <= 900
    error_message = "storage_signed_url_ttl must be within 1..900 seconds."
  }
}

variable "kms_key_id" {
  type = string
}

variable "email_provider" {
  type = string
  validation {
    condition     = contains(["ses", "acs", "resend", "postmark", "smtp"], var.email_provider)
    error_message = "email_provider must be ses, acs, resend, postmark or smtp."
  }
}

variable "email_from" {
  type = string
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

variable "otp_provider" {
  type    = string
  default = "msg91"
  validation {
    condition     = contains(["msg91", "gupshup"], var.otp_provider)
    error_message = "otp_provider must be msg91 or gupshup."
  }
}

variable "kyc_provider" {
  type    = string
  default = "cashfree"
  validation {
    condition     = contains(["cashfree", "signzy", "idfy"], var.kyc_provider)
    error_message = "kyc_provider must be cashfree, signzy or idfy."
  }
}

variable "cashfree_env" {
  type    = string
  default = "production"
  validation {
    condition     = contains(["sandbox", "production"], var.cashfree_env)
    error_message = "cashfree_env must be sandbox or production."
  }
}

variable "admin_hosts" {
  description = "Hostnames allowed to serve /admin. Empty list allows every host."
  type        = list(string)
  default     = []
}

variable "admin_allowed_cidrs" {
  description = "CIDRs allowed to reach /admin. Empty list allows every source."
  type        = list(string)
  default     = []
}

variable "fcm_project_id" {
  type    = string
  default = ""
}

variable "otel_exporter_otlp_endpoint" {
  description = "OTLP endpoint (collector sidecar or managed endpoint)."
  type        = string
  default     = "http://localhost:4317"
}

variable "cloud_env" {
  description = "Per-cloud non-secret keys (AWS_REGION | AZURE_* | GCP_* | S3_ENDPOINT/SMTP_HOST)."
  type        = map(string)
  default     = {}
}

variable "secret_refs" {
  description = "Secret env key -> platform secret reference (ARN / Key Vault URL / Secret Manager id)."
  type        = map(string)
}

variable "extra_env" {
  description = "Additional non-secret keys merged last (e.g. REDIS_TLS_CA on GCP)."
  type        = map(string)
  default     = {}
}
