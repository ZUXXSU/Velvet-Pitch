output "edge_web_acl_arn" {
  value = aws_wafv2_web_acl.edge.arn
}

output "regional_web_acl_arn" {
  value = aws_wafv2_web_acl.regional.arn
}

output "web_acl_names" {
  value = {
    edge     = aws_wafv2_web_acl.edge.name
    regional = aws_wafv2_web_acl.regional.name
  }
}
