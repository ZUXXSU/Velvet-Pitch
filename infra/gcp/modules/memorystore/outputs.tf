output "host" {
  value = local.host
}

output "port" {
  value = local.port
}

output "redis_url" {
  value     = "rediss://${local.host}:${local.port}"
  sensitive = true
}

output "ca_pem" {
  description = "PEM bundle of the managed server CA (REDIS_TLS_CA)."
  value       = local.ca_pem
}

output "instance_id" {
  value = google_memorystore_instance.this.instance_id
}
