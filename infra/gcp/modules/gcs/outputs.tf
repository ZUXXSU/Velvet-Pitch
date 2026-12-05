output "media_bucket" {
  value = google_storage_bucket.media.name
}

output "kyc_bucket" {
  value = google_storage_bucket.kyc.name
}

output "media_dr_bucket" {
  value = google_storage_bucket.media_dr.name
}

output "kyc_dr_bucket" {
  value = google_storage_bucket.kyc_dr.name
}

output "gcs_service_agent" {
  value = data.google_storage_project_service_account.gcs.email_address
}
