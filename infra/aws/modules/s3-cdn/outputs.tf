output "media_bucket" {
  value = aws_s3_bucket.data["media"].id
}

output "media_bucket_arn" {
  value = aws_s3_bucket.data["media"].arn
}

output "kyc_bucket" {
  value = aws_s3_bucket.data["kyc"].id
}

output "kyc_bucket_arn" {
  value = aws_s3_bucket.data["kyc"].arn
}

output "logs_bucket" {
  value = aws_s3_bucket.logs.id
}

output "distribution_ids" {
  value = {
    app = aws_cloudfront_distribution.app.id
    cdn = aws_cloudfront_distribution.cdn.id
  }
}

output "distribution_domains" {
  value = {
    app = aws_cloudfront_distribution.app.domain_name
    cdn = aws_cloudfront_distribution.cdn.domain_name
  }
}

output "cloudfront_zone_id" {
  value = aws_cloudfront_distribution.cdn.hosted_zone_id
}
