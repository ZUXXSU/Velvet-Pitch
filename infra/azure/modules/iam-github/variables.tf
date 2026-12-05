variable "name" {
  description = "UAMI name, e.g. id-velvet-deploy-staging"
  type        = string
}

variable "resource_group_name" {
  type = string
}

variable "location" {
  type = string
}

variable "subscription_id" {
  type = string
}

variable "github_repo" {
  description = "owner/name"
  type        = string
  validation {
    condition     = can(regex("^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$", var.github_repo))
    error_message = "github_repo must be owner/name."
  }
}

variable "environment" {
  description = "GitHub environment name (staging | prod)."
  type        = string
}

variable "trust_main_branch" {
  description = "Also trust pushes to main and pull requests (plans). Staging only."
  type        = bool
  default     = false
}

variable "state_storage_account_id" {
  type = string
}

variable "tags" {
  type    = map(string)
  default = {}
}
