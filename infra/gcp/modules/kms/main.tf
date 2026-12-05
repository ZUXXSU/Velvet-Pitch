resource "google_kms_key_ring" "primary" {
  project  = var.project_id
  name     = var.keyring_name
  location = var.region
}

resource "google_kms_key_ring" "dr" {
  project  = var.project_id
  name     = "${var.keyring_name}-dr"
  location = var.dr_region
}

resource "google_kms_crypto_key" "pii" {
  name            = "pii"
  key_ring        = google_kms_key_ring.primary.id
  purpose         = "ENCRYPT_DECRYPT"
  rotation_period = var.rotation_period

  version_template {
    algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"
    protection_level = var.pii_protection_level
  }
}

resource "google_kms_crypto_key" "kyc_gcs" {
  name            = "kyc-gcs"
  key_ring        = google_kms_key_ring.primary.id
  purpose         = "ENCRYPT_DECRYPT"
  rotation_period = var.rotation_period

  version_template {
    algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"
    protection_level = "SOFTWARE"
  }
}

resource "google_kms_crypto_key" "sql" {
  name            = "sql"
  key_ring        = google_kms_key_ring.primary.id
  purpose         = "ENCRYPT_DECRYPT"
  rotation_period = var.rotation_period

  version_template {
    algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"
    protection_level = "SOFTWARE"
  }
}

resource "google_kms_crypto_key" "kyc_gcs_dr" {
  name            = "kyc-gcs-dr"
  key_ring        = google_kms_key_ring.dr.id
  purpose         = "ENCRYPT_DECRYPT"
  rotation_period = var.rotation_period

  version_template {
    algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"
    protection_level = "SOFTWARE"
  }
}
