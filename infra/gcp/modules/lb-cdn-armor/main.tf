locals {
  waf_rules = {
    "sqli-v33-stable"              = 100
    "xss-v33-stable"               = 101
    "lfi-v33-stable"               = 102
    "rce-v33-stable"               = 103
    "rfi-v33-stable"               = 104
    "methodenforcement-v33-stable" = 105
    "scannerdetection-v33-stable"  = 106
    "protocolattack-v33-stable"    = 107
  }

  admin_ip_expr = join(" || ", [for c in var.admin_allowed_cidrs : "inIpRange(origin.ip, '${c}')"])

  admin_deny_rules = length(var.admin_allowed_cidrs) == 0 ? {} : merge(
    {
      path = {
        priority   = 500
        expression = "request.path.startsWith('/admin') && !(${local.admin_ip_expr})"
      }
    },
    var.admin_host == "" ? {} : {
      host = {
        priority   = 501
        expression = "request.headers['host'].lower() == '${lower(var.admin_host)}' && !(${local.admin_ip_expr})"
      }
    },
  )

  webhook_expr = join(" || ", [for p in var.webhook_paths : "request.path == '${p}'"])

  uncached_paths = ["/v1", "/v1/*", "/docs", "/docs/*"]
}

resource "google_compute_security_policy" "this" {
  project     = var.project_id
  name        = "${var.name}-armor"
  description = "Velvet Pitch edge WAF: OWASP CRS, admin allow-list, webhook pass-through, auth rate limiting"
  type        = "CLOUD_ARMOR"

  adaptive_protection_config {
    layer_7_ddos_defense_config {
      enable          = true
      rule_visibility = "STANDARD"
    }
  }

  advanced_options_config {
    json_parsing = "STANDARD"
    log_level    = "NORMAL"
  }

  dynamic "rule" {
    for_each = local.waf_rules
    content {
      priority    = rule.value
      action      = "deny(403)"
      description = "OWASP CRS ${rule.key}"
      match {
        expr {
          expression = "evaluatePreconfiguredWaf('${rule.key}', {'sensitivity': 1})"
        }
      }
    }
  }

  dynamic "rule" {
    for_each = local.admin_deny_rules
    content {
      priority    = rule.value.priority
      action      = "deny(403)"
      description = "Admin ${rule.key} restricted to allow-listed CIDRs"
      match {
        expr {
          expression = rule.value.expression
        }
      }
    }
  }

  rule {
    priority    = 800
    action      = "allow"
    description = "Provider webhooks bypass rate limiting"
    match {
      expr {
        expression = local.webhook_expr
      }
    }
  }

  rule {
    priority    = 900
    action      = "rate_based_ban"
    description = "Throttle and ban abusive clients on /v1/auth"
    match {
      expr {
        expression = "request.path.startsWith('/v1/auth')"
      }
    }
    rate_limit_options {
      conform_action   = "allow"
      exceed_action    = "deny(429)"
      enforce_on_key   = "IP"
      ban_duration_sec = 600
      rate_limit_threshold {
        count        = var.auth_rate_limit_per_minute
        interval_sec = 60
      }
      ban_threshold {
        count        = var.auth_rate_limit_per_minute * 3
        interval_sec = 300
      }
    }
  }

  rule {
    priority    = 2147483647
    action      = "allow"
    description = "Default allow"
    match {
      versioned_expr = "SRC_IPS_V1"
      config {
        src_ip_ranges = ["*"]
      }
    }
  }
}

resource "google_compute_region_network_endpoint_group" "api" {
  project               = var.project_id
  name                  = "${var.name}-api-neg"
  region                = var.region
  network_endpoint_type = "SERVERLESS"

  cloud_run {
    service = var.api_service
  }
}

resource "google_compute_backend_service" "api" {
  project               = var.project_id
  name                  = "${var.name}-api-be"
  protocol              = "HTTPS"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  security_policy       = google_compute_security_policy.this.id
  enable_cdn            = false
  compression_mode      = "DISABLED"

  backend {
    group = google_compute_region_network_endpoint_group.api.id
  }

  log_config {
    enable      = true
    sample_rate = var.log_sample_rate
  }
}

resource "google_compute_backend_service" "site" {
  project               = var.project_id
  name                  = "${var.name}-site-be"
  protocol              = "HTTPS"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  security_policy       = google_compute_security_policy.this.id
  enable_cdn            = true
  compression_mode      = "AUTOMATIC"

  cdn_policy {
    cache_mode        = "USE_ORIGIN_HEADERS"
    negative_caching  = false
    serve_while_stale = 0

    cache_key_policy {
      include_host         = true
      include_protocol     = true
      include_query_string = true
    }
  }

  backend {
    group = google_compute_region_network_endpoint_group.api.id
  }

  log_config {
    enable      = true
    sample_rate = var.log_sample_rate
  }
}

resource "google_compute_backend_bucket" "cdn" {
  project          = var.project_id
  name             = "${var.name}-cdn-bucket"
  bucket_name      = var.media_bucket
  enable_cdn       = true
  compression_mode = "AUTOMATIC"

  cdn_policy {
    cache_mode         = "CACHE_ALL_STATIC"
    default_ttl        = 3600
    client_ttl         = 3600
    max_ttl            = 86400
    negative_caching   = true
    serve_while_stale  = 86400
    request_coalescing = true
  }
}

resource "google_compute_url_map" "https" {
  project         = var.project_id
  name            = "${var.name}-urlmap"
  default_service = google_compute_backend_service.site.id

  host_rule {
    hosts        = var.api_hosts
    path_matcher = "app"
  }

  dynamic "host_rule" {
    for_each = var.admin_host == "" ? [] : [var.admin_host]
    content {
      hosts        = [host_rule.value]
      path_matcher = "admin"
    }
  }

  host_rule {
    hosts        = [var.cdn_host]
    path_matcher = "cdn"
  }

  path_matcher {
    name            = "app"
    default_service = google_compute_backend_service.site.id

    path_rule {
      paths   = local.uncached_paths
      service = google_compute_backend_service.api.id
    }
  }

  dynamic "path_matcher" {
    for_each = var.admin_host == "" ? [] : [var.admin_host]
    content {
      name            = "admin"
      default_service = google_compute_backend_service.site.id

      path_rule {
        paths = ["/"]
        url_redirect {
          path_redirect          = "/admin/"
          redirect_response_code = "FOUND"
          https_redirect         = false
          strip_query            = false
        }
      }

      path_rule {
        paths   = local.uncached_paths
        service = google_compute_backend_service.api.id
      }
    }
  }

  path_matcher {
    name            = "cdn"
    default_service = google_compute_backend_bucket.cdn.id
  }
}

resource "google_compute_ssl_policy" "this" {
  project         = var.project_id
  name            = "${var.name}-tls"
  profile         = "MODERN"
  min_tls_version = "TLS_1_2"
}

resource "google_compute_target_https_proxy" "this" {
  project          = var.project_id
  name             = "${var.name}-https-proxy"
  url_map          = google_compute_url_map.https.id
  ssl_certificates = [var.certificate_id]
  ssl_policy       = google_compute_ssl_policy.this.id
}

resource "google_compute_global_forwarding_rule" "https" {
  project               = var.project_id
  name                  = "${var.name}-https"
  ip_protocol           = "TCP"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  port_range            = "443"
  target                = google_compute_target_https_proxy.this.id
  ip_address            = var.ip_address
}

resource "google_compute_url_map" "redirect" {
  project = var.project_id
  name    = "${var.name}-http-redirect"

  default_url_redirect {
    https_redirect         = true
    redirect_response_code = "MOVED_PERMANENTLY_DEFAULT"
    strip_query            = false
  }
}

resource "google_compute_target_http_proxy" "redirect" {
  project = var.project_id
  name    = "${var.name}-http-proxy"
  url_map = google_compute_url_map.redirect.id
}

resource "google_compute_global_forwarding_rule" "http" {
  project               = var.project_id
  name                  = "${var.name}-http"
  ip_protocol           = "TCP"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  port_range            = "80"
  target                = google_compute_target_http_proxy.redirect.id
  ip_address            = var.ip_address
}
