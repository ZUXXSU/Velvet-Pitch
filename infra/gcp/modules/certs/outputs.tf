output "ip_address" {
  value = google_compute_global_address.lb.address
}

output "ip_self_link" {
  value = google_compute_global_address.lb.self_link
}

output "certificate_id" {
  value = google_compute_managed_ssl_certificate.this.id
}

output "validation_records" {
  description = "Managed certs validate via A records to the LB IP."

  value = [
    for role, fqdn in var.domains : {
      name    = fqdn
      type    = "A"
      value   = google_compute_global_address.lb.address
      purpose = "${role} -> global load balancer (also validates the Google-managed certificate)"
    }
  ]
}
