variable "name_prefix" {
  description = "Resource name prefix, e.g. velvet-prod."
  type        = string
}

variable "vpc_cidr" {
  type    = string
  default = "10.40.0.0/16"
}

variable "az_count" {
  type    = number
  default = 3
  validation {
    condition     = var.az_count >= 2 && var.az_count <= 3
    error_message = "az_count must be 2 or 3."
  }
}

variable "nat_gateway_count" {
  description = "1 for small (shared NAT), az_count for ha (one per AZ)."
  type        = number
  default     = 1
}

variable "flow_log_retention_days" {
  type    = number
  default = 30
}

variable "logs_kms_key_arn" {
  description = "KMS key for the flow-log log group."
  type        = string
}

variable "tags" {
  type    = map(string)
  default = {}
}
