variable "project_id" {
  type = string
}

variable "name" {
  type = string
}

variable "region" {
  type = string
}

variable "alarm_email" {
  type = string
}

variable "api_host" {
  description = "Public API hostname for the uptime check."
  type        = string
}

variable "log_retention_days" {
  description = "Regional app log bucket retention (CERT-In >= 180 d, DPDP >= 365 d for prod)."
  type        = number
}

variable "cloudsql_instance" {
  type = string
}

variable "valkey_instance" {
  type = string
}
