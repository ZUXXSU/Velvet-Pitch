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
  description = "<image_registry>/kyc-scanner:<tag> (built from infra/gcp/scanner)."
  type        = string
}

variable "kyc_bucket" {
  type = string
}

variable "kyc_kms_key_id" {
  description = "CMEK for the quarantine bucket."
  type        = string
}

variable "gcs_service_agent" {
  description = "GCS service agent email (publishes bucket notifications to Pub/Sub)."
  type        = string
}

variable "min_instances" {
  type    = number
  default = 0
}

variable "max_instances" {
  type    = number
  default = 5
}

variable "network_id" {
  type = string
}

variable "subnet_id" {
  type = string
}

variable "force_destroy" {
  type    = bool
  default = false
}

variable "deletion_protection" {
  type    = bool
  default = false
}
