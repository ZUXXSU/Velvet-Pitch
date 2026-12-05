output "name" {
  value = google_cloud_run_v2_job.this.name
}

output "id" {
  description = "projects/<p>/locations/<r>/jobs/<name>"
  value       = google_cloud_run_v2_job.this.id
}
