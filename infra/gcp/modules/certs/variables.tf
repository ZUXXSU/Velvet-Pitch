variable "project_id" {
  type = string
}

variable "name" {
  type = string
}

variable "domains" {
  description = "role -> FQDN (api, web, admin, cdn)."
  type        = map(string)
}
