variable "name_prefix" {
  type = string
}

variable "resource_group_name" {
  type = string
}

variable "sender_domain" {
  description = "Customer-managed sending domain, e.g. mail.velvetpitch.in"
  type        = string
}

variable "sender_username" {
  description = "Local part of EMAIL_FROM."
  type        = string
  default     = "no-reply"
}

variable "app_principal_id" {
  type = string
}

variable "tags" {
  type    = map(string)
  default = {}
}
