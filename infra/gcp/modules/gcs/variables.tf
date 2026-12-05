variable "project_id" {
  type = string
}

variable "name" {
  description = "Bucket prefix, e.g. <project_id>-velvet-prod (globally unique)."
  type        = string
}

variable "region" {
  type = string
}

variable "dr_region" {
  type = string
}

variable "kyc_kms_key_id" {
  type = string
}

variable "kyc_dr_kms_key_id" {
  type = string
}

variable "cors_origins" {
  description = "Browser origins allowed to PUT presigned uploads."
  type        = list(string)
}

variable "force_destroy" {
  type    = bool
  default = false
}

variable "object_admins" {
  description = "Members granted roles/storage.objectAdmin on media + kyc buckets."
  type        = list(string)
  default     = []
}
