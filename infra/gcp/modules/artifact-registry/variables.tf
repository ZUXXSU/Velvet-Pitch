variable "project_id" {
  type = string
}

variable "region" {
  type = string
}

variable "repository_id" {
  type    = string
  default = "velvet"
}

variable "keep_recent" {
  type    = number
  default = 30
}

variable "readers" {
  description = "Members granted roles/artifactregistry.reader."
  type        = list(string)
  default     = []
}
