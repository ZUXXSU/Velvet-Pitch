variable "name_prefix" {
  type = string
}

variable "resource_group_name" {
  type = string
}

variable "sku_name" {
  description = "Premium_AzureFrontDoor | Standard_AzureFrontDoor"
  type        = string
}

variable "hostnames" {
  description = "Site key (api, app, admin, cdn) -> FQDN."
  type        = map(string)
}

variable "tags" {
  type    = map(string)
  default = {}
}
