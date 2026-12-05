variable "name_prefix" {
  type = string
}

variable "resource_group_name" {
  type = string
}

variable "location" {
  type = string
}

variable "retention_days" {
  description = "Log Analytics retention (CERT-In: 180 d in India; DPDP: 1 y)."
  type        = number
}

variable "alarm_email" {
  type = string
}

variable "alerts_enabled" {
  description = "False during targeted applies before monitored resources exist."
  type        = bool
  default     = true
}

variable "api_container_app_id" {
  type    = string
  default = ""
}

variable "postgres_server_id" {
  type    = string
  default = ""
}

variable "redis_id" {
  type    = string
  default = ""
}

variable "frontdoor_profile_id" {
  type    = string
  default = ""
}

variable "tags" {
  type    = map(string)
  default = {}
}
