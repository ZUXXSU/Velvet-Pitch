variable "name" {
  description = "Service and container name (api | worker)."
  type        = string
}

variable "name_prefix" {
  type = string
}

variable "cluster_arn" {
  type = string
}

variable "cluster_name" {
  type = string
}

variable "image" {
  type = string
}

variable "cpu" {
  type = number
}

variable "memory" {
  type = number
}

variable "container_port" {
  description = "0 = no port / no load balancer (worker)."
  type        = number
  default     = 0
}

variable "command" {
  type    = list(string)
  default = null
}

variable "environment" {
  type    = map(string)
  default = {}
}

variable "secrets" {
  description = "ENV_KEY -> Secrets Manager ARN."
  type        = map(string)
  default     = {}
}

variable "task_role_arn" {
  type = string
}

variable "execution_role_arn" {
  type = string
}

variable "log_group_name" {
  type = string
}

variable "subnet_ids" {
  type = list(string)
}

variable "security_group_ids" {
  type = list(string)
}

variable "target_group_arn" {
  type    = string
  default = ""
}

variable "min_count" {
  type    = number
  default = 1
}

variable "max_count" {
  type    = number
  default = 1
}

variable "cpu_target_percent" {
  type    = number
  default = 60
}

variable "health_check_grace_period_seconds" {
  type    = number
  default = 60
}

variable "stop_timeout" {
  description = "Seconds the container gets to drain after SIGTERM (max 120 on Fargate)."
  type        = number
  default     = 60
}

variable "enable_execute_command" {
  type    = bool
  default = true
}

variable "tags" {
  type    = map(string)
  default = {}
}
