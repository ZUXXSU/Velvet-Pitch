variable "name_prefix" {
  description = "Secret path prefix, e.g. velvet/prod (secrets are <prefix>/<KEY>)."
  type        = string
}

variable "keys" {
  description = "Operator-provided secret keys (infra/contract/outputs.md §5)."
  type        = list(string)
}

variable "kms_key_arn" {
  type = string
}

variable "dr_region" {
  type = string
}

variable "dr_kms_key_arn" {
  type = string
}

variable "recovery_window_in_days" {
  type    = number
  default = 30
}

variable "tags" {
  type    = map(string)
  default = {}
}
