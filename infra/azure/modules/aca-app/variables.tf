variable "name" {
  description = "Container App name (<= 32 chars, lowercase, hyphens)."
  type        = string
}

variable "resource_group_name" {
  type = string
}

variable "environment_id" {
  type = string
}

variable "image" {
  type = string
}

variable "registry_server" {
  type = string
}

variable "identity_id" {
  description = "User-assigned managed identity used for ACR pull and Key Vault references."
  type        = string
}

variable "cpu" {
  type = number
}

variable "memory" {
  description = "e.g. 1Gi (must pair with cpu: 0.25/0.5Gi, 0.5/1Gi, 1/2Gi, 2/4Gi)."
  type        = string
}

variable "min_replicas" {
  type = number
}

variable "max_replicas" {
  type = number
}

variable "port" {
  description = "Ingress target port; 0 = no ingress (worker)."
  type        = number
  default     = 0
}

variable "health_path" {
  description = "HTTP probe path; empty = no probes."
  type        = string
  default     = ""
}

variable "concurrent_requests" {
  description = "HTTP scale rule threshold per replica."
  type        = number
  default     = 50
}

variable "env" {
  type    = map(string)
  default = {}
}

variable "secret_refs" {
  description = "Env key -> Key Vault versionless secret id."
  type        = map(string)
  default     = {}
}

variable "command" {
  type    = list(string)
  default = []
}

variable "tags" {
  type    = map(string)
  default = {}
}
