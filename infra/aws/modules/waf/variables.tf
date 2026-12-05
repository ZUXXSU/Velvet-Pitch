variable "name_prefix" {
  type = string
}

variable "admin_allowed_cidrs" {
  description = "Admin IP allow-list (IPv4/IPv6 CIDRs). Empty = no IP restriction."
  type        = list(string)
  default     = []
}

variable "admin_hosts" {
  type    = list(string)
  default = []
}

variable "webhook_paths" {
  type = list(string)
  validation {
    condition     = length(var.webhook_paths) >= 2
    error_message = "webhook_paths must contain at least two paths."
  }
}

variable "auth_rate_limit" {
  description = "Max requests per IP per 5 minutes to /v1/auth*."
  type        = number
  default     = 300
}

variable "global_rate_limit" {
  description = "Max requests per IP per 5 minutes overall."
  type        = number
  default     = 6000
}

variable "alb_arn" {
  type = string
}

variable "log_retention_days" {
  type    = number
  default = 400
}

variable "tags" {
  type    = map(string)
  default = {}
}
