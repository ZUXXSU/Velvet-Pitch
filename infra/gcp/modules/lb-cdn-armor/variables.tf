variable "project_id" {
  type = string
}

variable "name" {
  type = string
}

variable "region" {
  type = string
}

variable "ip_address" {
  description = "Reserved global IP (module.certs)."
  type        = string
}

variable "certificate_id" {
  type = string
}

variable "api_hosts" {
  description = "Hosts routed to the api service (api., app.)."
  type        = list(string)
}

variable "admin_host" {
  description = "Admin host routed to the api service; empty disables the admin host rule."
  type        = string
  default     = ""
}

variable "cdn_host" {
  type = string
}

variable "api_service" {
  description = "Cloud Run api service name."
  type        = string
}

variable "media_bucket" {
  type = string
}

variable "webhook_paths" {
  description = "Provider webhook paths exempt from rate limiting."
  type        = list(string)
}

variable "admin_allowed_cidrs" {
  description = "[] = no IP restriction on /admin and the admin host. Max 4 CIDRs (Cloud Armor allows 5 subexpressions per rule)."
  type        = list(string)
  default     = []
  validation {
    condition     = length(var.admin_allowed_cidrs) <= 4
    error_message = "admin_allowed_cidrs supports at most 4 CIDRs on GCP (use a VPN/ZTNA egress range)."
  }
}

variable "auth_rate_limit_per_minute" {
  description = "Per-IP requests/minute on /v1/auth before throttling."
  type        = number
  default     = 60
}

variable "log_sample_rate" {
  type    = number
  default = 1.0
}
