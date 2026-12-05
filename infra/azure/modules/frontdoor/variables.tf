variable "name_prefix" {
  type = string
}

variable "resource_group_name" {
  type = string
}

variable "profile_id" {
  type = string
}

variable "sku_name" {
  type = string
}

variable "custom_domain_ids" {
  description = "Site key (api, app, optional admin, cdn) -> custom domain id from module.certs."
  type        = map(string)
}

variable "admin_host" {
  description = "admin.<domain> when the admin host is enabled, otherwise empty."
  type        = string
  default     = ""
}

variable "api_origin_host" {
  description = "Ingress FQDN of the api Container App (serves /v1, /docs, brand web and /admin)."
  type        = string
}

variable "media_blob_host" {
  description = "<account>.blob.core.windows.net"
  type        = string
}

variable "media_container" {
  type = string
}

variable "edge_cache_paths" {
  description = "Front Door path patterns cached long at the edge."
  type        = list(string)
}

variable "webhook_paths" {
  description = "Provider webhook paths exempt from rate limiting."
  type        = list(string)
}

variable "admin_allowed_cidrs" {
  type    = list(string)
  default = []
}

variable "auth_rate_limit_per_minute" {
  type    = number
  default = 100
}

variable "global_rate_limit_per_minute" {
  type    = number
  default = 2000
}

variable "log_analytics_workspace_id" {
  type    = string
  default = ""
}

variable "tags" {
  type    = map(string)
  default = {}
}
