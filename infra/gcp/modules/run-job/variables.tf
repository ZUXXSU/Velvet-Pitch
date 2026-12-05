variable "project_id" {
  type = string
}

variable "region" {
  type = string
}

variable "name" {
  type = string
}

variable "image" {
  type = string
}

variable "command" {
  description = "Overrides the image entrypoint; empty = image default."
  type        = list(string)
  default     = []
}

variable "args" {
  type    = list(string)
  default = []
}

variable "service_account" {
  type = string
}

variable "env" {
  type    = map(string)
  default = {}
}

variable "secret_env" {
  type    = map(string)
  default = {}
}

variable "cpu" {
  type    = string
  default = "1"
}

variable "memory" {
  type    = string
  default = "1Gi"
}

variable "timeout_seconds" {
  type    = number
  default = 1800
}

variable "max_retries" {
  type    = number
  default = 0
}

variable "network_id" {
  type = string
}

variable "subnet_id" {
  type = string
}

variable "deletion_protection" {
  type    = bool
  default = false
}

variable "invokers" {
  description = "Members granted roles/run.invoker on the job (e.g. Cloud Scheduler SA)."
  type        = list(string)
  default     = []
}

variable "secrets_ready" {
  type    = list(string)
  default = []
}
