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
  default = "2Gi"
}

variable "instance_count" {
  type    = number
  default = 1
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

variable "secrets_ready" {
  type    = list(string)
  default = []
}
