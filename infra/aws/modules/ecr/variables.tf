variable "repository_prefix" {
  description = "Repository namespace, e.g. velvet-prod (repos are <prefix>/<name>)."
  type        = string
}

variable "repositories" {
  type    = list(string)
  default = ["api", "worker"]
}

variable "replicate_to_region" {
  description = "Replicate images to this region (DR). Empty disables. Replication config is account-wide: enable it from one stack per account."
  type        = string
  default     = ""
}

variable "keep_tagged_images" {
  type    = number
  default = 100
}

variable "tags" {
  type    = map(string)
  default = {}
}
