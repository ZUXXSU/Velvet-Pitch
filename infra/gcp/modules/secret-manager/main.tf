locals {
  placeholder_keys = [for k in var.keys : k if !contains(var.managed_keys, k)]

  accessor_pairs = distinct(concat(
    [for pair in setproduct(var.keys, var.accessors) : { key = pair[0], member = pair[1] }],
    flatten([for k, members in var.key_accessors : [for m in members : { key = k, member = m }] if contains(var.keys, k)]),
  ))
}

resource "google_secret_manager_secret" "this" {
  for_each = toset(var.keys)

  project   = var.project_id
  secret_id = "velvet-${var.env}-${each.value}"

  labels = {
    env-key = lower(replace(each.value, "_", "-"))
  }

  replication {
    user_managed {
      dynamic "replicas" {
        for_each = var.replica_locations
        content {
          location = replicas.value
          dynamic "customer_managed_encryption" {
            for_each = contains(keys(var.replica_kms_keys), replicas.value) ? [var.replica_kms_keys[replicas.value]] : []
            content {
              kms_key_name = customer_managed_encryption.value
            }
          }
        }
      }
    }
  }
}

resource "google_secret_manager_secret_version" "placeholder" {
  for_each = toset(local.placeholder_keys)

  secret      = google_secret_manager_secret.this[each.value].id
  secret_data = "__SET_ME__"

  lifecycle {
    ignore_changes = [secret_data, enabled]
  }
}

resource "google_secret_manager_secret_version" "managed" {
  for_each = toset(var.managed_keys)

  secret      = google_secret_manager_secret.this[each.value].id
  secret_data = var.values[each.value]
}

resource "google_secret_manager_secret_iam_member" "accessor" {
  for_each = { for p in local.accessor_pairs : "${p.key}|${p.member}" => p }

  project   = var.project_id
  secret_id = google_secret_manager_secret.this[each.value.key].secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = each.value.member
}
