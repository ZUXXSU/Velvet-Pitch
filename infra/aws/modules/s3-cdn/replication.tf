resource "aws_s3_bucket" "dr" {
  for_each = local.data_buckets
  provider = aws.dr

  bucket = "${each.value}-dr"
  tags   = merge(var.tags, { Name = "${each.value}-dr", DataClass = each.key == "kyc" ? "restricted-pii" : "public-media", Role = "dr-replica" })
}

resource "aws_s3_bucket_ownership_controls" "dr" {
  for_each = aws_s3_bucket.dr
  provider = aws.dr

  bucket = each.value.id
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_public_access_block" "dr" {
  for_each = aws_s3_bucket.dr
  provider = aws.dr

  bucket                  = each.value.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "dr" {
  for_each = aws_s3_bucket.dr
  provider = aws.dr

  bucket = each.value.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "dr" {
  for_each = aws_s3_bucket.dr
  provider = aws.dr

  bucket = each.value.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm     = each.key == "kyc" ? "aws:kms" : "AES256"
      kms_master_key_id = each.key == "kyc" ? var.dr_kyc_kms_key_arn : null
    }
    bucket_key_enabled = each.key == "kyc"
  }
}

resource "aws_s3_bucket_policy" "dr" {
  for_each = aws_s3_bucket.dr
  provider = aws.dr

  bucket = each.value.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "DenyInsecureTransport"
        Effect    = "Deny"
        Principal = "*"
        Action    = "s3:*"
        Resource  = [each.value.arn, "${each.value.arn}/*"]
        Condition = { Bool = { "aws:SecureTransport" = "false" } }
      },
    ]
  })

  depends_on = [aws_s3_bucket_public_access_block.dr]
}

data "aws_iam_policy_document" "replication_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["s3.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "replication" {
  name               = "${var.name_prefix}-s3-replication"
  assume_role_policy = data.aws_iam_policy_document.replication_assume.json
  tags               = var.tags
}

data "aws_iam_policy_document" "replication" {
  statement {
    actions   = ["s3:GetReplicationConfiguration", "s3:ListBucket"]
    resources = [for b in aws_s3_bucket.data : b.arn]
  }

  statement {
    actions = [
      "s3:GetObjectVersionForReplication",
      "s3:GetObjectVersionAcl",
      "s3:GetObjectVersionTagging",
    ]
    resources = [for b in aws_s3_bucket.data : "${b.arn}/*"]
  }

  statement {
    actions = [
      "s3:ReplicateObject",
      "s3:ReplicateDelete",
      "s3:ReplicateTags",
    ]
    resources = [for b in aws_s3_bucket.dr : "${b.arn}/*"]
  }

  statement {
    actions   = ["kms:Decrypt"]
    resources = [var.kyc_kms_key_arn]
    condition {
      test     = "StringLike"
      variable = "kms:ViaService"
      values   = ["s3.${data.aws_region.current.region}.amazonaws.com"]
    }
  }

  statement {
    actions   = ["kms:Encrypt", "kms:GenerateDataKey"]
    resources = [var.dr_kyc_kms_key_arn]
    condition {
      test     = "StringLike"
      variable = "kms:ViaService"
      values   = ["s3.${data.aws_region.dr.region}.amazonaws.com"]
    }
  }
}

resource "aws_iam_role_policy" "replication" {
  name   = "replication"
  role   = aws_iam_role.replication.id
  policy = data.aws_iam_policy_document.replication.json
}

resource "aws_s3_bucket_replication_configuration" "data" {
  for_each = aws_s3_bucket.data

  bucket = each.value.id
  role   = aws_iam_role.replication.arn

  rule {
    id       = "dr-${each.key}"
    status   = "Enabled"
    priority = 1

    filter {}

    delete_marker_replication {
      status = "Enabled"
    }

    dynamic "source_selection_criteria" {
      for_each = each.key == "kyc" ? [1] : []
      content {
        sse_kms_encrypted_objects {
          status = "Enabled"
        }
      }
    }

    destination {
      bucket        = aws_s3_bucket.dr[each.key].arn
      storage_class = "STANDARD_IA"

      dynamic "encryption_configuration" {
        for_each = each.key == "kyc" ? [1] : []
        content {
          replica_kms_key_id = var.dr_kyc_kms_key_arn
        }
      }

      metrics {
        status = "Enabled"
        event_threshold {
          minutes = 15
        }
      }

      replication_time {
        status = "Enabled"
        time {
          minutes = 15
        }
      }
    }
  }

  depends_on = [aws_s3_bucket_versioning.data, aws_s3_bucket_versioning.dr]
}
