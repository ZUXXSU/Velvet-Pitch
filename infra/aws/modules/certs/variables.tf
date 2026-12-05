variable "api_fqdn" {
  type = string
}

variable "web_fqdn" {
  type = string
}

variable "admin_fqdns" {
  type    = list(string)
  default = []
}

variable "cdn_fqdn" {
  type = string
}

variable "origin_fqdn" {
  type = string
}

variable "tags" {
  type    = map(string)
  default = {}
}
