output "instance_name" {
  value = google_sql_database_instance.this.name
}

output "connection_name" {
  value = google_sql_database_instance.this.connection_name
}

output "private_ip" {
  value = google_sql_database_instance.this.private_ip_address
}

output "database_url" {
  description = "Runtime URL (node-postgres): TLS without CA verification (private CA, private network)."
  value       = "postgresql://${google_sql_user.app.name}:${urlencode(random_password.db.result)}@${google_sql_database_instance.this.private_ip_address}:5432/${google_sql_database.this.name}?sslmode=no-verify"
  sensitive   = true
}

output "direct_database_url" {
  description = "Prisma schema-engine URL (migrate deploy)."
  value       = "postgresql://${google_sql_user.app.name}:${urlencode(random_password.db.result)}@${google_sql_database_instance.this.private_ip_address}:5432/${google_sql_database.this.name}?sslmode=require"
  sensitive   = true
}
