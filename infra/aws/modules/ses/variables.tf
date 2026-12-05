variable "name_prefix" {
  type = string
}

variable "sender_domain" {
  description = "Sending domain, e.g. mail.velvetpitch.in."
  type        = string
}

variable "dmarc_rua" {
  description = "DMARC aggregate report mailbox (mailto: URI)."
  type        = string
}

variable "sns_kms_key_arn" {
  type = string
}

variable "tags" {
  type    = map(string)
  default = {}
}
