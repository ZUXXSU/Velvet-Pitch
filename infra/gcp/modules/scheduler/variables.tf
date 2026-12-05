variable "project_id" {
  type = string
}

variable "region" {
  type = string
}

variable "name" {
  type = string
}

variable "job_id" {
  description = "Cloud Run job resource id projects/<p>/locations/<r>/jobs/<name>."
  type        = string
}

variable "schedule" {
  description = "5-field cron evaluated in time_zone."
  type        = string
}

variable "time_zone" {
  type    = string
  default = "Asia/Kolkata"
}

variable "description" {
  type    = string
  default = ""
}

variable "service_account_email" {
  description = "Scheduler identity (needs roles/run.invoker on the job)."
  type        = string
}

variable "paused" {
  type    = bool
  default = false
}
