variable "project_id" {
  type = string
}

variable "region" {
  type = string
}

variable "dr_region" {
  type = string
}

variable "keyring_name" {
  description = "Key rings cannot be deleted; change the name when re-creating an environment."
  type        = string
}

variable "pii_protection_level" {
  description = "SOFTWARE | HSM for the PII field-encryption KEK."
  type        = string
  default     = "SOFTWARE"
  validation {
    condition     = contains(["SOFTWARE", "HSM"], var.pii_protection_level)
    error_message = "pii_protection_level must be SOFTWARE or HSM."
  }
}

variable "rotation_period" {
  type    = string
  default = "7776000s"
}
