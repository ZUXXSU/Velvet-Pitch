variable "project_id" {
  type = string
}

variable "region" {
  type = string
}

variable "name" {
  type = string
}

variable "image" {
  type = string
}

variable "service_account" {
  type = string
}

variable "port" {
  type = number
}

variable "health_path" {
  description = "HTTP path for startup/liveness probes; empty = TCP startup probe only."
  type        = string
  default     = ""
}

variable "env" {
  type    = map(string)
  default = {}
}

variable "secret_env" {
  description = "ENV_KEY -> Secret Manager secret id (projects/<p>/secrets/<id>); version latest."
  type        = map(string)
  default     = {}
}

variable "cpu" {
  type    = string
  default = "1"
}

variable "memory" {
  type    = string
  default = "512Mi"
}

variable "min_instances" {
  type    = number
  default = 0
}

variable "max_instances" {
  type    = number
  default = 5
}

variable "concurrency" {
  type    = number
  default = 80
}

variable "cpu_idle" {
  description = "true = request-based billing (CPU throttled between requests)."
  type        = bool
  default     = true
}

variable "ingress" {
  type    = string
  default = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"
}

variable "network_id" {
  type = string
}

variable "subnet_id" {
  type = string
}

variable "timeout_seconds" {
  type    = number
  default = 300
}

variable "startup_failure_threshold" {
  type    = number
  default = 12
}

variable "deletion_protection" {
  type    = bool
  default = false
}

variable "invokers" {
  description = "Members granted roles/run.invoker (when IAM invoker check is enabled)."
  type        = list(string)
  default     = []
}

variable "invoker_iam_disabled" {
  description = "true for services reachable only through the load balancer (ingress restricts access)."
  type        = bool
  default     = true
}

variable "secrets_ready" {
  description = "Dependency anchor so secret versions exist before revisions start."
  type        = list(string)
  default     = []
}
