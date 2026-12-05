variable "project_id" {
  type = string
}

variable "env" {
  type = string
}

variable "keys" {
  description = "Env keys (e.g. JWT_PRIVATE_KEY). Secret id = velvet-<env>-<KEY>."
  type        = list(string)
}

variable "values" {
  description = "Managed values (infra-derived secrets). Keys not present here get the __SET_ME__ placeholder."
  type        = map(string)
  default     = {}
  sensitive   = true
}

variable "managed_keys" {
  description = "Subset of keys whose value comes from var.values (non-sensitive list so for_each works)."
  type        = list(string)
  default     = []
}

variable "replica_locations" {
  type    = list(string)
  default = ["asia-south1", "asia-south2"]
}

variable "replica_kms_keys" {
  description = "Optional location -> CMEK key for user-managed replicas (Secret Manager service agent must have encrypterDecrypter)."
  type        = map(string)
  default     = {}
}

variable "accessors" {
  description = "Members granted roles/secretmanager.secretAccessor on every secret."
  type        = list(string)
  default     = []
}

variable "key_accessors" {
  description = "Per-key extra accessors: KEY -> [members]."
  type        = map(list(string))
  default     = {}
}
