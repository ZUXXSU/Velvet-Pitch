resource "aws_acm_certificate" "edge" {
  provider = aws.us_east_1

  domain_name               = var.web_fqdn
  subject_alternative_names = concat([var.api_fqdn, var.cdn_fqdn], var.admin_fqdns)
  validation_method         = "DNS"
  key_algorithm             = "RSA_2048"

  options {
    certificate_transparency_logging_preference = "ENABLED"
  }

  tags = merge(var.tags, { Name = "${var.web_fqdn}-edge" })

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_acm_certificate" "regional" {
  domain_name               = var.origin_fqdn
  subject_alternative_names = concat([var.web_fqdn, var.api_fqdn], var.admin_fqdns)
  validation_method         = "DNS"
  key_algorithm             = "RSA_2048"

  options {
    certificate_transparency_logging_preference = "ENABLED"
  }

  tags = merge(var.tags, { Name = "${var.origin_fqdn}-alb" })

  lifecycle {
    create_before_destroy = true
  }
}

locals {
  all_validation_options = concat(
    tolist(aws_acm_certificate.edge.domain_validation_options),
    tolist(aws_acm_certificate.regional.domain_validation_options),
  )

  validation_by_domain_grouped = {
    for o in local.all_validation_options : o.domain_name => {
      name  = o.resource_record_name
      type  = o.resource_record_type
      value = o.resource_record_value
    }...
  }

  validation_by_domain = { for d, recs in local.validation_by_domain_grouped : d => recs[0] }

  validation_records = [
    for d in sort(keys(local.validation_by_domain)) : {
      name    = local.validation_by_domain[d].name
      type    = local.validation_by_domain[d].type
      value   = local.validation_by_domain[d].value
      purpose = "ACM certificate DNS validation for ${d}"
    }
  ]
}
