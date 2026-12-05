variable "project_id" {
  type = string
}

variable "env" {
  type = string
}

variable "github_repo" {
  description = "owner/name"
  type        = string
  validation {
    condition     = can(regex("^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$", var.github_repo))
    error_message = "github_repo must be owner/name."
  }
}

variable "pool_id" {
  description = "Workload Identity Pool id (ids cannot be reused for 30 days after deletion)."
  type        = string
  default     = ""
}

variable "deploy_roles" {
  description = "Project roles granted to the deploy service account (tofu apply + deploy)."
  type        = list(string)

  default = [
    "roles/editor",
    "roles/resourcemanager.projectIamAdmin",
    "roles/iam.serviceAccountAdmin",
    "roles/iam.serviceAccountUser",
    "roles/iam.workloadIdentityPoolViewer",
    "roles/secretmanager.admin",
    "roles/run.admin",
    "roles/cloudkms.admin",
    "roles/compute.networkAdmin",
    "roles/compute.securityAdmin",
    "roles/compute.loadBalancerAdmin",
    "roles/servicenetworking.networksAdmin",
    "roles/storage.admin",
    "roles/artifactregistry.admin",
    "roles/cloudsql.admin",
    "roles/memorystore.admin",
    "roles/monitoring.admin",
    "roles/logging.admin",
    "roles/eventarc.admin",
    "roles/cloudscheduler.admin",
    "roles/storagetransfer.admin",
    "roles/serviceusage.serviceUsageAdmin",
  ]
}
