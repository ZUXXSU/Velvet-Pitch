resource "google_compute_global_address" "lb" {
  project      = var.project_id
  name         = "${var.name}-lb-ip"
  ip_version   = "IPV4"
  address_type = "EXTERNAL"
}

resource "google_compute_managed_ssl_certificate" "this" {
  project = var.project_id
  name    = "${var.name}-cert-${substr(sha1(join(",", sort(values(var.domains)))), 0, 8)}"

  managed {
    domains = sort(values(var.domains))
  }

  lifecycle {
    create_before_destroy = true
  }
}
