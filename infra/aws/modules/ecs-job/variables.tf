variable "family" {
  description = "Task-definition family, e.g. velvet-prod-migrate."
  type        = string
}

variable "container_name" {
  type = string
}

variable "image" {
  type = string
}

variable "command" {
  type    = list(string)
  default = null
}

variable "cpu" {
  type    = number
  default = 1024
}

variable "memory" {
  type    = number
  default = 2048
}

variable "environment" {
  type    = map(string)
  default = {}
}

variable "secrets" {
  type    = map(string)
  default = {}
}

variable "task_role_arn" {
  type = string
}

variable "execution_role_arn" {
  type = string
}

variable "log_group_name" {
  type = string
}

variable "ephemeral_storage_gib" {
  type    = number
  default = 21
}

variable "tags" {
  type    = map(string)
  default = {}
}
