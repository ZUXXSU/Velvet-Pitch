output "pii_key_id" {
  value = google_kms_crypto_key.pii.id
}

output "kyc_gcs_key_id" {
  value = google_kms_crypto_key.kyc_gcs.id
}

output "sql_key_id" {
  value = google_kms_crypto_key.sql.id
}

output "kyc_gcs_dr_key_id" {
  value = google_kms_crypto_key.kyc_gcs_dr.id
}
