output "log_bucket" {
  value = google_logging_project_bucket_config.app.id
}

output "notification_channel" {
  value = google_monitoring_notification_channel.email.id
}
