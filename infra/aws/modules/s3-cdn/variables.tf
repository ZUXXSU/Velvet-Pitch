variable "name_prefix" {
  type = string
}

variable "kyc_kms_key_arn" {
  type = string
}

variable "dr_kyc_kms_key_arn" {
  type = string
}

variable "cors_allowed_origins" {
  description = "Browser origins allowed to PUT presigned uploads (web + admin URLs)."
  type        = list(string)
}

variable "edge_certificate_arn" {
  description = "Validated us-east-1 ACM certificate covering api/app/admin/cdn."
  type        = string
}

variable "app_aliases" {
  type = list(string)
}

variable "edge_cache_paths" {
  type = list(string)
}

variable "cdn_fqdn" {
  type = string
}

variable "origin_fqdn" {
  description = "ALB hostname used as CloudFront custom origin (CNAME -> ALB)."
  type        = string
}

variable "origin_verify_secret" {
  description = "Value of X-Origin-Verify sent by CloudFront; the ALB rejects requests without it."
  type        = string
  sensitive   = true
}

variable "web_acl_arn" {
  description = "CLOUDFRONT-scope WAF ACL for api/app/cdn."
  type        = string
}

variable "log_retention_days" {
  description = "Access-log retention in the logs bucket (CERT-In 180 d / DPDP 1 y)."
  type        = number
  default     = 400
}

variable "kyc_noncurrent_expiration_days" {
  type    = number
  default = 90
}

variable "price_class" {
  description = "PriceClass_200 includes India edge locations."
  type        = string
  default     = "PriceClass_200"
}

variable "tags" {
  type    = map(string)
  default = {}
}
