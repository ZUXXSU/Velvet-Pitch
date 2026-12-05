variable "name_prefix" {
  type = string
}

variable "jobs" {
  description = "app-contract scheduled_jobs map (aws_expression used)."
  type = map(object({
    description     = string
    cron_ist        = string
    cron_utc        = string
    aws_expression  = string
    timeout_seconds = number
  }))
}

variable "cluster_arn" {
  type = string
}

variable "task_definition_arn" {
  description = "Worker job task definition (revisioned ARN)."
  type        = string
}

variable "task_definition_family_arn" {
  description = "Task definition ARN without revision (IAM scope)."
  type        = string
}

variable "container_name" {
  type = string
}

variable "task_role_arn" {
  type = string
}

variable "execution_role_arn" {
  type = string
}

variable "subnet_ids" {
  type = list(string)
}

variable "security_group_ids" {
  type = list(string)
}

variable "enabled" {
  type    = bool
  default = true
}

variable "tags" {
  type    = map(string)
  default = {}
}
