variable "name" {
  description = "Globally unique, alphanumeric, 5-50 chars."
  type        = string
}

variable "resource_group_name" {
  type = string
}

variable "location" {
  type = string
}

variable "sku" {
  description = "Standard | Premium (Premium enables geo-replication + zone redundancy)."
  type        = string
  default     = "Standard"
  validation {
    condition     = contains(["Standard", "Premium"], var.sku)
    error_message = "sku must be Standard or Premium."
  }
}

variable "georeplication_location" {
  description = "DR region for Premium geo-replication; empty disables."
  type        = string
  default     = ""
}

variable "pull_principal_ids" {
  description = "Principals granted AcrPull (app identity)."
  type        = map(string)
  default     = {}
}

variable "tags" {
  type    = map(string)
  default = {}
}
