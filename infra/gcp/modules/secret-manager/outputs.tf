output "refs" {
  description = "KEY -> projects/<p>/secrets/<id>"
  value       = { for k, s in google_secret_manager_secret.this : k => s.id }
}

output "secret_ids" {
  description = "KEY -> short secret id"
  value       = { for k, s in google_secret_manager_secret.this : k => s.secret_id }
}

output "versions_ready" {
  description = "Dependency anchor: all versions created."

  value = concat(
    [for v in google_secret_manager_secret_version.placeholder : v.id],
    [for v in google_secret_manager_secret_version.managed : v.id],
  )
}
