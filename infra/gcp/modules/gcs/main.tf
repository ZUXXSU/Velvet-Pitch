data "google_storage_project_service_account" "gcs" {
  project = var.project_id
}

data "google_storage_transfer_project_service_account" "sts" {
  project = var.project_id
}

locals {
  gcs_agent = "serviceAccount:${data.google_storage_project_service_account.gcs.email_address}"
  sts_agent = "serviceAccount:${data.google_storage_transfer_project_service_account.sts.email}"
}

resource "google_kms_crypto_key_iam_member" "gcs_kyc" {
  crypto_key_id = var.kyc_kms_key_id
  role          = "roles/cloudkms.cryptoKeyEncrypterDecrypter"
  member        = local.gcs_agent
}

resource "google_kms_crypto_key_iam_member" "gcs_kyc_dr" {
  crypto_key_id = var.kyc_dr_kms_key_id
  role          = "roles/cloudkms.cryptoKeyEncrypterDecrypter"
  member        = local.gcs_agent
}

resource "google_storage_bucket" "media" {
  project                     = var.project_id
  name                        = "${var.name}-media"
  location                    = upper(var.region)
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "inherited"
  force_destroy               = var.force_destroy

  versioning {
    enabled = true
  }

  soft_delete_policy {
    retention_duration_seconds = 604800
  }

  lifecycle_rule {
    condition {
      days_since_noncurrent_time = 30
      with_state                 = "ARCHIVED"
    }
    action {
      type = "Delete"
    }
  }

  lifecycle_rule {
    condition {
      age = 1
    }
    action {
      type = "AbortIncompleteMultipartUpload"
    }
  }

  cors {
    origin          = var.cors_origins
    method          = ["GET", "HEAD", "PUT"]
    response_header = ["Content-Type", "Content-MD5", "x-goog-meta-*", "x-goog-content-sha256"]
    max_age_seconds = 3600
  }
}

resource "google_storage_bucket_iam_member" "media_public" {
  bucket = google_storage_bucket.media.name
  role   = "roles/storage.objectViewer"
  member = "allUsers"
}

resource "google_storage_bucket" "kyc" {
  project                     = var.project_id
  name                        = "${var.name}-kyc"
  location                    = upper(var.region)
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = var.force_destroy

  encryption {
    default_kms_key_name = var.kyc_kms_key_id
  }

  versioning {
    enabled = true
  }

  soft_delete_policy {
    retention_duration_seconds = 604800
  }

  lifecycle_rule {
    condition {
      days_since_noncurrent_time = 30
      with_state                 = "ARCHIVED"
    }
    action {
      type = "Delete"
    }
  }

  cors {
    origin          = var.cors_origins
    method          = ["PUT"]
    response_header = ["Content-Type", "Content-MD5", "x-goog-meta-*", "x-goog-content-sha256"]
    max_age_seconds = 600
  }

  logging {
    log_bucket = google_storage_bucket.access_logs.name
  }

  depends_on = [google_kms_crypto_key_iam_member.gcs_kyc]
}

resource "google_storage_bucket" "access_logs" {
  project                     = var.project_id
  name                        = "${var.name}-access-logs"
  location                    = upper(var.region)
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = var.force_destroy

  lifecycle_rule {
    condition {
      age = 365
    }
    action {
      type = "Delete"
    }
  }
}

resource "google_storage_bucket_iam_member" "access_logs_writer" {
  bucket = google_storage_bucket.access_logs.name
  role   = "roles/storage.objectCreator"
  member = "group:cloud-storage-analytics@google.com"
}

resource "google_storage_bucket_iam_member" "media_admins" {
  for_each = toset(var.object_admins)

  bucket = google_storage_bucket.media.name
  role   = "roles/storage.objectAdmin"
  member = each.value
}

resource "google_storage_bucket_iam_member" "kyc_admins" {
  for_each = toset(var.object_admins)

  bucket = google_storage_bucket.kyc.name
  role   = "roles/storage.objectAdmin"
  member = each.value
}

resource "google_storage_bucket" "media_dr" {
  project                     = var.project_id
  name                        = "${var.name}-media-dr"
  location                    = upper(var.dr_region)
  storage_class               = "NEARLINE"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = var.force_destroy

  versioning {
    enabled = true
  }
}

resource "google_storage_bucket" "kyc_dr" {
  project                     = var.project_id
  name                        = "${var.name}-kyc-dr"
  location                    = upper(var.dr_region)
  storage_class               = "NEARLINE"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = var.force_destroy

  encryption {
    default_kms_key_name = var.kyc_dr_kms_key_id
  }

  versioning {
    enabled = true
  }

  depends_on = [google_kms_crypto_key_iam_member.gcs_kyc_dr]
}

resource "google_storage_bucket_iam_member" "sts_source" {
  for_each = {
    media-viewer = { bucket = google_storage_bucket.media.name, role = "roles/storage.objectViewer" }
    media-reader = { bucket = google_storage_bucket.media.name, role = "roles/storage.legacyBucketReader" }
    kyc-viewer   = { bucket = google_storage_bucket.kyc.name, role = "roles/storage.objectViewer" }
    kyc-reader   = { bucket = google_storage_bucket.kyc.name, role = "roles/storage.legacyBucketReader" }
  }

  bucket = each.value.bucket
  role   = each.value.role
  member = local.sts_agent
}

resource "google_storage_bucket_iam_member" "sts_sink" {
  for_each = {
    media-admin  = { bucket = google_storage_bucket.media_dr.name, role = "roles/storage.objectAdmin" }
    media-writer = { bucket = google_storage_bucket.media_dr.name, role = "roles/storage.legacyBucketWriter" }
    kyc-admin    = { bucket = google_storage_bucket.kyc_dr.name, role = "roles/storage.objectAdmin" }
    kyc-writer   = { bucket = google_storage_bucket.kyc_dr.name, role = "roles/storage.legacyBucketWriter" }
  }

  bucket = each.value.bucket
  role   = each.value.role
  member = local.sts_agent
}

resource "google_storage_transfer_job" "dr" {
  for_each = {
    media = { source = google_storage_bucket.media.name, sink = google_storage_bucket.media_dr.name }
    kyc   = { source = google_storage_bucket.kyc.name, sink = google_storage_bucket.kyc_dr.name }
  }

  project     = var.project_id
  description = "Daily DR copy ${each.key} -> ${var.dr_region}"

  transfer_spec {
    gcs_data_source {
      bucket_name = each.value.source
    }
    gcs_data_sink {
      bucket_name = each.value.sink
    }
    transfer_options {
      overwrite_objects_already_existing_in_sink = false
      delete_objects_unique_in_sink              = false
      delete_objects_from_source_after_transfer  = false
    }
  }

  schedule {
    schedule_start_date {
      year  = 2026
      month = 1
      day   = 1
    }
    start_time_of_day {
      hours   = 21
      minutes = 30
      seconds = 0
      nanos   = 0
    }
    repeat_interval = "86400s"
  }

  depends_on = [
    google_storage_bucket_iam_member.sts_source,
    google_storage_bucket_iam_member.sts_sink,
  ]
}
