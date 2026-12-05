resource "google_memorystore_instance" "this" {
  project                     = var.project_id
  instance_id                 = "${var.name}-valkey"
  location                    = var.region
  engine_version              = "VALKEY_8_0"
  mode                        = "CLUSTER_DISABLED"
  shard_count                 = 1
  node_type                   = var.node_type
  replica_count               = var.replica_count
  transit_encryption_mode     = "SERVER_AUTHENTICATION"
  authorization_mode          = "AUTH_DISABLED"
  deletion_protection_enabled = var.deletion_protection

  engine_configs = {
    "maxmemory-policy" = "noeviction"
  }

  desired_auto_created_endpoints {
    network    = var.network_id
    project_id = var.project_id
  }

  zone_distribution_config {
    mode = var.multi_zone ? "MULTI_ZONE" : "SINGLE_ZONE"
    zone = var.multi_zone ? null : "${var.region}-a"
  }

  dynamic "persistence_config" {
    for_each = var.persistence ? [1] : []
    content {
      mode = "RDB"
      rdb_config {
        rdb_snapshot_period = "ONE_HOUR"
      }
    }
  }

  lifecycle {
    precondition {
      condition     = var.service_connection_policy != ""
      error_message = "A gcp-memorystore service connection policy must exist first."
    }
  }
}

locals {
  connections = flatten([
    for e in google_memorystore_instance.this.endpoints : [
      for c in e.connections : c.psc_auto_connection
    ]
  ])
  primary = [for c in local.connections : c if c.connection_type == "CONNECTION_TYPE_PRIMARY"]
  host    = try(local.primary[0].ip_address, local.connections[0].ip_address)
  port    = try(local.primary[0].port, 6379)

  ca_pem = join("\n", flatten([
    for m in google_memorystore_instance.this.managed_server_ca : [
      for ca in m.ca_certs : ca.certificates
    ]
  ]))
}
