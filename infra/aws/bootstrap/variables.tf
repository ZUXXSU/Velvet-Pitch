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

variable "github_repo" {
  description = "owner/name"
  type        = string
}

variable "create_github_oidc_provider" {
  description = "The GitHub OIDC provider is account-wide: create it from the first env only; set false when staging and prod share an account."
  type        = bool
  default     = true
}
