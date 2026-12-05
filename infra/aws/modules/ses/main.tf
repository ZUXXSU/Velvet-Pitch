data "aws_region" "current" {}
data "aws_caller_identity" "current" {}

resource "aws_sesv2_configuration_set" "this" {
  configuration_set_name = "${var.name_prefix}-default"

  delivery_options {
    tls_policy = "REQUIRE"
  }

  reputation_options {
    reputation_metrics_enabled = true
  }

  sending_options {
    sending_enabled = true
  }

  suppression_options {
    suppressed_reasons = ["BOUNCE", "COMPLAINT"]
  }

  tags = var.tags
}

resource "aws_sesv2_email_identity" "this" {
  email_identity         = var.sender_domain
  configuration_set_name = aws_sesv2_configuration_set.this.configuration_set_name

  dkim_signing_attributes {
    next_signing_key_length = "RSA_2048_BIT"
  }

  tags = var.tags
}

resource "aws_sesv2_email_identity_mail_from_attributes" "this" {
  email_identity         = aws_sesv2_email_identity.this.email_identity
  mail_from_domain       = "bounce.${var.sender_domain}"
  behavior_on_mx_failure = "USE_DEFAULT_VALUE"
}

resource "aws_sns_topic" "events" {
  name              = "${var.name_prefix}-ses-events"
  kms_master_key_id = var.sns_kms_key_arn
  tags              = var.tags
}

data "aws_iam_policy_document" "events" {
  statement {
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.events.arn]
    principals {
      type        = "Service"
      identifiers = ["ses.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.current.account_id]
    }
  }
}

resource "aws_sns_topic_policy" "events" {
  arn    = aws_sns_topic.events.arn
  policy = data.aws_iam_policy_document.events.json
}

resource "aws_sesv2_configuration_set_event_destination" "sns" {
  configuration_set_name = aws_sesv2_configuration_set.this.configuration_set_name
  event_destination_name = "sns"

  event_destination {
    enabled              = true
    matching_event_types = ["BOUNCE", "COMPLAINT", "REJECT", "DELIVERY_DELAY", "RENDERING_FAILURE"]

    sns_destination {
      topic_arn = aws_sns_topic.events.arn
    }
  }

  depends_on = [aws_sns_topic_policy.events]
}

locals {
  tokens = aws_sesv2_email_identity.this.dkim_signing_attributes[0].tokens

  dns_records_map = {
    dkim-0 = { name = "${local.tokens[0]}._domainkey.${var.sender_domain}", type = "CNAME", value = "${local.tokens[0]}.dkim.amazonses.com", purpose = "SES Easy DKIM" }
    dkim-1 = { name = "${local.tokens[1]}._domainkey.${var.sender_domain}", type = "CNAME", value = "${local.tokens[1]}.dkim.amazonses.com", purpose = "SES Easy DKIM" }
    dkim-2 = { name = "${local.tokens[2]}._domainkey.${var.sender_domain}", type = "CNAME", value = "${local.tokens[2]}.dkim.amazonses.com", purpose = "SES Easy DKIM" }
    mail-from-mx = {
      name    = "bounce.${var.sender_domain}"
      type    = "MX"
      value   = "10 feedback-smtp.${data.aws_region.current.region}.amazonses.com"
      purpose = "SES custom MAIL FROM"
    }
    mail-from-spf = {
      name    = "bounce.${var.sender_domain}"
      type    = "TXT"
      value   = "v=spf1 include:amazonses.com -all"
      purpose = "SPF for MAIL FROM domain"
    }
    spf = {
      name    = var.sender_domain
      type    = "TXT"
      value   = "v=spf1 include:amazonses.com -all"
      purpose = "SPF for sender domain"
    }
    dmarc = {
      name    = "_dmarc.${var.sender_domain}"
      type    = "TXT"
      value   = "v=DMARC1; p=quarantine; adkim=s; aspf=r; rua=${var.dmarc_rua}"
      purpose = "DMARC"
    }
  }

  dns_records = [for k in sort(keys(local.dns_records_map)) : local.dns_records_map[k]]
}
