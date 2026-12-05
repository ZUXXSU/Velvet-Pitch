output "state_bucket" {
  value = google_storage_bucket.state.name
}

output "wif_provider" {
  value = module.github.wif_provider
}

output "deploy_service_account" {
  value = module.github.deploy_service_account
}
