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

variable "subscription_id" {
  type = string
}

variable "tenant_id" {
  type = string
}

variable "github_repo" {
  description = "owner/name"
  type        = string
}
