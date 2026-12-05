variable "role_name" {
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

variable "env" {
  type = string
}

variable "oidc_provider_arn" {
  type = string
}

variable "allow_main_branch" {
  description = "Also trust ref:refs/heads/main (staging plans from main)."
  type        = bool
  default     = false
}

variable "allow_pull_requests" {
  description = "Also trust pull_request subjects (plan-only use)."
  type        = bool
  default     = false
}

variable "allowed_regions" {
  type    = list(string)
  default = ["ap-south-1", "ap-south-2", "us-east-1"]
}

variable "max_session_duration" {
  type    = number
  default = 7200
}

variable "tags" {
  type    = map(string)
  default = {}
}
