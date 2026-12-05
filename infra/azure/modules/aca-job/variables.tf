variable "name" {
  description = "Job name (<= 32 chars)."
  type        = string
}

variable "resource_group_name" {
  type = string
}

variable "location" {
  type = string
}

variable "environment_id" {
  type = string
}

variable "image" {
  type = string
}

variable "registry_server" {
  type = string
}

variable "identity_id" {
  type = string
}

variable "cpu" {
  type    = number
  default = 0.5
}

variable "memory" {
  type    = string
  default = "1Gi"
}

variable "trigger_type" {
  description = "Manual | Schedule"
  type        = string
  validation {
    condition     = contains(["Manual", "Schedule"], var.trigger_type)
    error_message = "trigger_type must be Manual or Schedule."
  }
}

variable "cron_expression" {
  description = "5-field cron in UTC (Schedule only)."
  type        = string
  default     = ""
}

variable "replica_timeout_seconds" {
  type    = number
  default = 1800
}

variable "replica_retry_limit" {
  type    = number
  default = 0
}

variable "env" {
  type    = map(string)
  default = {}
}

variable "secret_refs" {
  type    = map(string)
  default = {}
}

variable "command" {
  type    = list(string)
  default = []
}

variable "tags" {
  type    = map(string)
  default = {}
}
