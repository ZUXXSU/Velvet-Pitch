locals {
  premium      = var.sku_name == "Premium_AzureFrontDoor"
  web_domains  = { for k, id in var.custom_domain_ids : k => id if k != "cdn" }
  web_ids      = values(local.web_domains)
  cache_prefix = [for p in var.edge_cache_paths : trimsuffix(p, "*")]
  admin_guard  = length(var.admin_allowed_cidrs) > 0
}

resource "azurerm_cdn_frontdoor_endpoint" "web" {
  name                     = "fde-${var.name_prefix}-web"
  cdn_frontdoor_profile_id = var.profile_id
  enabled                  = true
  tags                     = var.tags
}

resource "azurerm_cdn_frontdoor_endpoint" "cdn" {
  name                     = "fde-${var.name_prefix}-cdn"
  cdn_frontdoor_profile_id = var.profile_id
  enabled                  = true
  tags                     = var.tags
}

resource "azurerm_cdn_frontdoor_origin_group" "api" {
  name                     = "og-api"
  cdn_frontdoor_profile_id = var.profile_id
  session_affinity_enabled = false

  load_balancing {
    sample_size                        = 4
    successful_samples_required        = 3
    additional_latency_in_milliseconds = 50
  }

  health_probe {
    protocol            = "Https"
    path                = "/v1/health"
    request_type        = "GET"
    interval_in_seconds = 60
  }
}

resource "azurerm_cdn_frontdoor_origin_group" "cdn" {
  name                     = "og-cdn"
  cdn_frontdoor_profile_id = var.profile_id
  session_affinity_enabled = false

  load_balancing {
    sample_size                        = 4
    successful_samples_required        = 3
    additional_latency_in_milliseconds = 50
  }
}

resource "azurerm_cdn_frontdoor_origin" "api" {
  name                           = "origin-api"
  cdn_frontdoor_origin_group_id  = azurerm_cdn_frontdoor_origin_group.api.id
  enabled                        = true
  host_name                      = var.api_origin_host
  origin_host_header             = var.api_origin_host
  http_port                      = 80
  https_port                     = 443
  priority                       = 1
  weight                         = 1000
  certificate_name_check_enabled = true
}

resource "azurerm_cdn_frontdoor_origin" "cdn" {
  name                           = "origin-cdn"
  cdn_frontdoor_origin_group_id  = azurerm_cdn_frontdoor_origin_group.cdn.id
  enabled                        = true
  host_name                      = var.media_blob_host
  origin_host_header             = var.media_blob_host
  http_port                      = 80
  https_port                     = 443
  priority                       = 1
  weight                         = 1000
  certificate_name_check_enabled = true
}

resource "azurerm_cdn_frontdoor_rule_set" "security" {
  name                     = "security"
  cdn_frontdoor_profile_id = var.profile_id
}

resource "azurerm_cdn_frontdoor_rule" "hsts" {
  name                      = "hsts"
  cdn_frontdoor_rule_set_id = azurerm_cdn_frontdoor_rule_set.security.id
  order                     = 1
  behavior_on_match         = "Continue"

  actions {
    response_header_action {
      header_action = "Overwrite"
      header_name   = "Strict-Transport-Security"
      value         = "max-age=63072000; includeSubDomains; preload"
    }
    response_header_action {
      header_action = "Overwrite"
      header_name   = "X-Content-Type-Options"
      value         = "nosniff"
    }
  }
}

resource "azurerm_cdn_frontdoor_rule_set" "webcache" {
  name                     = "webcache"
  cdn_frontdoor_profile_id = var.profile_id
}

resource "azurerm_cdn_frontdoor_rule" "static_long_cache" {
  name                      = "staticlongcache"
  cdn_frontdoor_rule_set_id = azurerm_cdn_frontdoor_rule_set.webcache.id
  order                     = 1
  behavior_on_match         = "Continue"

  conditions {
    url_path_condition {
      operator     = "BeginsWith"
      match_values = local.cache_prefix
      transforms   = ["Lowercase"]
    }
  }

  actions {
    route_configuration_override_action {
      cache_behavior                = "OverrideAlways"
      cache_duration                = "365.00:00:00"
      query_string_caching_behavior = "UseQueryString"
      compression_enabled           = true
    }
    response_header_action {
      header_action = "Overwrite"
      header_name   = "Cache-Control"
      value         = "public, max-age=31536000, immutable"
    }
  }

  depends_on = [azurerm_cdn_frontdoor_origin.api]
}

resource "azurerm_cdn_frontdoor_rule" "no_cache" {
  name                      = "nocache"
  cdn_frontdoor_rule_set_id = azurerm_cdn_frontdoor_rule_set.webcache.id
  order                     = 2
  behavior_on_match         = "Continue"

  conditions {
    url_path_condition {
      operator         = "BeginsWith"
      negate_condition = true
      match_values     = local.cache_prefix
      transforms       = ["Lowercase"]
    }
  }

  actions {
    route_configuration_override_action {
      cache_behavior = "Disabled"
    }
  }

  depends_on = [azurerm_cdn_frontdoor_origin.api]
}

resource "azurerm_cdn_frontdoor_rule_set" "media" {
  name                     = "media"
  cdn_frontdoor_profile_id = var.profile_id
}

resource "azurerm_cdn_frontdoor_rule" "media_cache" {
  name                      = "mediacache"
  cdn_frontdoor_rule_set_id = azurerm_cdn_frontdoor_rule_set.media.id
  order                     = 1
  behavior_on_match         = "Continue"

  actions {
    route_configuration_override_action {
      cache_behavior                = "OverrideIfOriginMissing"
      cache_duration                = "7.00:00:00"
      query_string_caching_behavior = "IgnoreQueryString"
      compression_enabled           = true
    }
    response_header_action {
      header_action = "Overwrite"
      header_name   = "Content-Security-Policy"
      value         = "default-src 'none'; img-src 'self'; media-src 'self'; sandbox"
    }
  }

  depends_on = [azurerm_cdn_frontdoor_origin.cdn]
}

resource "azurerm_cdn_frontdoor_route" "web_static" {
  name                            = "route-web-static"
  cdn_frontdoor_endpoint_id       = azurerm_cdn_frontdoor_endpoint.web.id
  cdn_frontdoor_origin_group_id   = azurerm_cdn_frontdoor_origin_group.api.id
  cdn_frontdoor_origin_ids        = [azurerm_cdn_frontdoor_origin.api.id]
  cdn_frontdoor_rule_set_ids      = [azurerm_cdn_frontdoor_rule_set.security.id, azurerm_cdn_frontdoor_rule_set.webcache.id]
  cdn_frontdoor_custom_domain_ids = local.web_ids
  supported_protocols             = ["Http", "Https"]
  https_redirect_enabled          = true
  forwarding_protocol             = "HttpsOnly"
  patterns_to_match               = var.edge_cache_paths
  link_to_default_domain          = false
  enabled                         = true

  cache {
    query_string_caching_behavior = "UseQueryString"
    compression_enabled           = true
    content_types_to_compress     = ["text/css", "application/javascript", "text/javascript", "image/svg+xml", "application/json", "font/woff2"]
  }

  depends_on = [azurerm_cdn_frontdoor_rule.hsts, azurerm_cdn_frontdoor_rule.static_long_cache, azurerm_cdn_frontdoor_rule.no_cache]
}

resource "azurerm_cdn_frontdoor_route" "web_dynamic" {
  name                            = "route-web-dynamic"
  cdn_frontdoor_endpoint_id       = azurerm_cdn_frontdoor_endpoint.web.id
  cdn_frontdoor_origin_group_id   = azurerm_cdn_frontdoor_origin_group.api.id
  cdn_frontdoor_origin_ids        = [azurerm_cdn_frontdoor_origin.api.id]
  cdn_frontdoor_rule_set_ids      = [azurerm_cdn_frontdoor_rule_set.security.id, azurerm_cdn_frontdoor_rule_set.webcache.id]
  cdn_frontdoor_custom_domain_ids = local.web_ids
  supported_protocols             = ["Http", "Https"]
  https_redirect_enabled          = true
  forwarding_protocol             = "HttpsOnly"
  patterns_to_match               = ["/v1/*", "/docs", "/docs/*"]
  link_to_default_domain          = false
  enabled                         = true

  depends_on = [azurerm_cdn_frontdoor_rule.hsts, azurerm_cdn_frontdoor_rule.static_long_cache, azurerm_cdn_frontdoor_rule.no_cache]
}

resource "azurerm_cdn_frontdoor_route" "web_html" {
  name                            = "route-web-html"
  cdn_frontdoor_endpoint_id       = azurerm_cdn_frontdoor_endpoint.web.id
  cdn_frontdoor_origin_group_id   = azurerm_cdn_frontdoor_origin_group.api.id
  cdn_frontdoor_origin_ids        = [azurerm_cdn_frontdoor_origin.api.id]
  cdn_frontdoor_rule_set_ids      = [azurerm_cdn_frontdoor_rule_set.security.id, azurerm_cdn_frontdoor_rule_set.webcache.id]
  cdn_frontdoor_custom_domain_ids = local.web_ids
  supported_protocols             = ["Http", "Https"]
  https_redirect_enabled          = true
  forwarding_protocol             = "HttpsOnly"
  patterns_to_match               = ["/*"]
  link_to_default_domain          = false
  enabled                         = true

  depends_on = [azurerm_cdn_frontdoor_rule.hsts, azurerm_cdn_frontdoor_rule.static_long_cache, azurerm_cdn_frontdoor_rule.no_cache]
}

resource "azurerm_cdn_frontdoor_route" "cdn" {
  name                            = "route-cdn"
  cdn_frontdoor_endpoint_id       = azurerm_cdn_frontdoor_endpoint.cdn.id
  cdn_frontdoor_origin_group_id   = azurerm_cdn_frontdoor_origin_group.cdn.id
  cdn_frontdoor_origin_ids        = [azurerm_cdn_frontdoor_origin.cdn.id]
  cdn_frontdoor_rule_set_ids      = [azurerm_cdn_frontdoor_rule_set.security.id, azurerm_cdn_frontdoor_rule_set.media.id]
  cdn_frontdoor_custom_domain_ids = [var.custom_domain_ids["cdn"]]
  cdn_frontdoor_origin_path       = "/${var.media_container}"
  supported_protocols             = ["Http", "Https"]
  https_redirect_enabled          = true
  forwarding_protocol             = "HttpsOnly"
  patterns_to_match               = ["/*"]
  link_to_default_domain          = false
  enabled                         = true

  cache {
    query_string_caching_behavior = "IgnoreQueryString"
    compression_enabled           = true
    content_types_to_compress     = ["image/svg+xml", "application/json", "text/plain"]
  }

  depends_on = [azurerm_cdn_frontdoor_rule.media_cache, azurerm_cdn_frontdoor_rule.hsts]
}

resource "azurerm_cdn_frontdoor_custom_domain_association" "web" {
  for_each                       = local.web_domains
  cdn_frontdoor_custom_domain_id = each.value
  cdn_frontdoor_route_ids        = [
    azurerm_cdn_frontdoor_route.web_static.id,
    azurerm_cdn_frontdoor_route.web_dynamic.id,
    azurerm_cdn_frontdoor_route.web_html.id,
  ]
}

resource "azurerm_cdn_frontdoor_custom_domain_association" "cdn" {
  cdn_frontdoor_custom_domain_id = var.custom_domain_ids["cdn"]
  cdn_frontdoor_route_ids        = [azurerm_cdn_frontdoor_route.cdn.id]
}

resource "azurerm_cdn_frontdoor_firewall_policy" "this" {
  name                              = substr(replace("waf${var.name_prefix}", "-", ""), 0, 128)
  resource_group_name               = var.resource_group_name
  sku_name                          = var.sku_name
  enabled                           = true
  mode                              = "Prevention"
  request_body_check_enabled        = true
  custom_block_response_status_code = 403
  tags                              = var.tags

  dynamic "custom_rule" {
    for_each = local.admin_guard ? [1] : []
    content {
      name     = "adminpathallowlist"
      enabled  = true
      priority = 1
      type     = "MatchRule"
      action   = "Block"

      match_condition {
        match_variable = "RequestUri"
        operator       = "BeginsWith"
        match_values   = ["/admin"]
        transforms     = ["Lowercase"]
      }

      match_condition {
        match_variable     = "RemoteAddr"
        operator           = "IPMatch"
        negation_condition = true
        match_values       = var.admin_allowed_cidrs
      }
    }
  }

  dynamic "custom_rule" {
    for_each = local.admin_guard && var.admin_host != "" ? [1] : []
    content {
      name     = "adminhostallowlist"
      enabled  = true
      priority = 2
      type     = "MatchRule"
      action   = "Block"

      match_condition {
        match_variable = "RequestHeader"
        selector       = "Host"
        operator       = "Equal"
        match_values   = [var.admin_host]
        transforms     = ["Lowercase"]
      }

      match_condition {
        match_variable     = "RemoteAddr"
        operator           = "IPMatch"
        negation_condition = true
        match_values       = var.admin_allowed_cidrs
      }
    }
  }

  custom_rule {
    name                           = "ratelimitauth"
    enabled                        = true
    priority                       = 10
    type                           = "RateLimitRule"
    rate_limit_duration_in_minutes = 1
    rate_limit_threshold           = var.auth_rate_limit_per_minute
    action                         = "Block"

    match_condition {
      match_variable = "RequestUri"
      operator       = "BeginsWith"
      match_values   = ["/v1/auth/"]
      transforms     = ["Lowercase"]
    }

    match_condition {
      match_variable     = "RequestUri"
      operator           = "BeginsWith"
      negation_condition = true
      match_values       = var.webhook_paths
      transforms         = ["Lowercase"]
    }
  }

  custom_rule {
    name                           = "ratelimitglobal"
    enabled                        = true
    priority                       = 20
    type                           = "RateLimitRule"
    rate_limit_duration_in_minutes = 1
    rate_limit_threshold           = var.global_rate_limit_per_minute
    action                         = "Block"

    match_condition {
      match_variable = "RequestUri"
      operator       = "Contains"
      match_values   = ["/"]
    }

    match_condition {
      match_variable     = "RequestUri"
      operator           = "BeginsWith"
      negation_condition = true
      match_values       = var.webhook_paths
      transforms         = ["Lowercase"]
    }
  }

  dynamic "managed_rule" {
    for_each = local.premium ? [1] : []
    content {
      type    = "Microsoft_DefaultRuleSet"
      version = "2.1"
      action  = "Block"
    }
  }

  dynamic "managed_rule" {
    for_each = local.premium ? [1] : []
    content {
      type    = "Microsoft_BotManagerRuleSet"
      version = "1.1"
      action  = "Block"
    }
  }
}

resource "azurerm_cdn_frontdoor_security_policy" "this" {
  name                     = "secpol-${var.name_prefix}"
  cdn_frontdoor_profile_id = var.profile_id

  security_policies {
    firewall {
      cdn_frontdoor_firewall_policy_id = azurerm_cdn_frontdoor_firewall_policy.this.id

      association {
        patterns_to_match = ["/*"]

        dynamic "domain" {
          for_each = var.custom_domain_ids
          content {
            cdn_frontdoor_domain_id = domain.value
          }
        }
      }
    }
  }
}

resource "azurerm_monitor_diagnostic_setting" "afd" {
  count                      = var.log_analytics_workspace_id == "" ? 0 : 1
  name                       = "diag-to-law"
  target_resource_id         = var.profile_id
  log_analytics_workspace_id = var.log_analytics_workspace_id

  enabled_log {
    category = "FrontDoorAccessLog"
  }

  enabled_log {
    category = "FrontDoorWebApplicationFirewallLog"
  }

  enabled_log {
    category = "FrontDoorHealthProbeLog"
  }

  enabled_metric {
    category = "AllMetrics"
  }
}
