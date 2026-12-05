variable "project_id" {
  type = string
}

variable "name" {
  description = "Name prefix, e.g. velvet-prod."
  type        = string
}

variable "region" {
  type = string
}

variable "run_subnet_cidr" {
  type    = string
  default = "10.10.0.0/20"
}

variable "psc_subnet_cidr" {
  type    = string
  default = "10.10.16.0/24"
}

variable "psa_prefix_length" {
  description = "Private Services Access range size for Cloud SQL."
  type        = number
  default     = 20
}
