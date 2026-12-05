output "enabled" {
  description = "Enabled API names (use as a dependency anchor)."
  value       = [for s in google_project_service.this : s.service]
}
