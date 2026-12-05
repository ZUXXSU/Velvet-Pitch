terraform {
  required_version = ">= 1.10.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 8.0"
    }
    google-beta = {
      source  = "hashicorp/google-beta"
      version = "~> 8.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }

  backend "gcs" {}
}

provider "google" {
  project = var.project_id
  region  = var.region

  default_labels = {
    app        = var.project
    env        = var.env
    managed-by = "opentofu"
  }
}

provider "google-beta" {
  project = var.project_id
  region  = var.region

  default_labels = {
    app        = var.project
    env        = var.env
    managed-by = "opentofu"
  }
}
