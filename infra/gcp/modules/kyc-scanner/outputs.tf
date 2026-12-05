output "service_name" {
  value = google_cloud_run_v2_service.scanner.name
}

output "quarantine_bucket" {
  value = google_storage_bucket.quarantine.name
}

output "service_account" {
  value = google_service_account.scanner.email
}
