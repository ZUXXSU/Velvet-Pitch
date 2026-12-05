variable "project_id" {
  type = string
}

variable "services" {
  description = "APIs to enable."
  type        = list(string)
}
