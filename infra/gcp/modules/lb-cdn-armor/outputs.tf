output "url_map" {
  value = google_compute_url_map.https.name
}

output "security_policy" {
  value = google_compute_security_policy.this.name
}
