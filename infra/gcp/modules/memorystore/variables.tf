variable "project_id" {
  type = string
}

variable "name" {
  type = string
}

variable "region" {
  type = string
}

variable "network_id" {
  type = string
}

variable "service_connection_policy" {
  description = "Dependency anchor: PSC service connection policy id."
  type        = string
}

variable "node_type" {
  description = "SHARED_CORE_NANO | STANDARD_SMALL | HIGHMEM_MEDIUM ..."
  type        = string
}

variable "replica_count" {
  type = number
}

variable "multi_zone" {
  type = bool
}

variable "persistence" {
  type = bool
}

variable "deletion_protection" {
  type = bool
}
