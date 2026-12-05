output "network_id" {
  value = google_compute_network.this.id
}

output "network_name" {
  value = google_compute_network.this.name
}

output "run_subnet_id" {
  value = google_compute_subnetwork.run.id
}

output "psc_subnet_id" {
  value = google_compute_subnetwork.psc.id
}

output "psa_connection" {
  description = "Dependency anchor for Cloud SQL private IP."
  value       = google_service_networking_connection.psa.id
}

output "memorystore_policy" {
  description = "Dependency anchor for Memorystore PSC."
  value       = google_network_connectivity_service_connection_policy.memorystore.id
}
