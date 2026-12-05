variable "name_prefix" {
  type = string
}

variable "resource_group_name" {
  type = string
}

variable "location" {
  type = string
}

variable "vnet_cidr" {
  description = "/16 recommended. Subnets: aca /23, postgres /24, private endpoints /24."
  type        = string
}

variable "zones" {
  description = "Availability zones for the NAT public IP."
  type        = list(string)
  default     = ["1", "2", "3"]
}

variable "tags" {
  type    = map(string)
  default = {}
}
