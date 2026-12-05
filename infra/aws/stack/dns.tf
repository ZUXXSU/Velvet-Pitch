locals {
  manage_dns = var.route53_zone_id != ""

  edge_records_map = merge(
    { for h in local.edge_aliases : h => "app" },
    { (local.cdn_fqdn) = "cdn" },
  )
}

resource "aws_route53_record" "validation" {
  for_each = local.manage_dns ? module.certs.validation_records_by_domain : {}

  zone_id         = var.route53_zone_id
  name            = each.value.name
  type            = each.value.type
  ttl             = 300
  records         = [each.value.value]
  allow_overwrite = true
}

resource "aws_acm_certificate_validation" "edge" {
  provider = aws.us_east_1

  certificate_arn         = module.certs.edge_certificate_arn
  validation_record_fqdns = local.manage_dns ? [for r in aws_route53_record.validation : r.fqdn] : null

  timeouts {
    create = "4h"
  }
}

resource "aws_acm_certificate_validation" "regional" {
  certificate_arn         = module.certs.regional_certificate_arn
  validation_record_fqdns = local.manage_dns ? [for r in aws_route53_record.validation : r.fqdn] : null

  timeouts {
    create = "4h"
  }
}

resource "aws_route53_record" "edge" {
  for_each = local.manage_dns ? {
    for pair in setproduct(keys(local.edge_records_map), ["A", "AAAA"]) : "${pair[0]}-${pair[1]}" => {
      fqdn         = pair[0]
      distribution = local.edge_records_map[pair[0]]
      type         = pair[1]
    }
  } : {}

  zone_id = var.route53_zone_id
  name    = each.value.fqdn
  type    = each.value.type

  alias {
    name                   = module.storage.distribution_domains[each.value.distribution]
    zone_id                = module.storage.cloudfront_zone_id
    evaluate_target_health = false
  }
}

resource "aws_route53_record" "origin" {
  count = local.manage_dns ? 1 : 0

  zone_id = var.route53_zone_id
  name    = local.origin_fqdn
  type    = "A"

  alias {
    name                   = aws_lb.this.dns_name
    zone_id                = aws_lb.this.zone_id
    evaluate_target_health = true
  }
}

resource "aws_route53_record" "ses" {
  for_each = local.manage_dns ? module.ses.dns_records_map : {}

  zone_id         = var.route53_zone_id
  name            = each.value.name
  type            = each.value.type
  ttl             = 3600
  records         = [each.value.value]
  allow_overwrite = true
}

locals {
  edge_records = [
    for h in sort(keys(local.edge_records_map)) : {
      name    = h
      type    = "CNAME"
      value   = module.storage.distribution_domains[local.edge_records_map[h]]
      purpose = "CloudFront ${local.edge_records_map[h]} distribution"
    }
  ]

  origin_record = {
    name    = local.origin_fqdn
    type    = "CNAME"
    value   = aws_lb.this.dns_name
    purpose = "CloudFront origin hostname for the api ALB"
  }

  caa_record = {
    name    = var.domain
    type    = "CAA"
    value   = "0 issue \"amazon.com\""
    purpose = "Allow ACM to issue certificates"
  }
}
