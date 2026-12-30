# Place SMARTview backups (ADR 0060 Phase 0): a private container for the dated JSON backups, in the same
# storage account as the Terraform state. The state file stays in its own container.
# Backups hold place content only (no patron data). Azure deletes each backup 90 days after it is written.

terraform {
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 3.100"
    }
  }
}

provider "azurerm" {
  features {}
}

variable "resource_group_name" {
  type        = string
  description = "Resource group of the storage account that holds the Terraform state."
}

variable "storage_account_name" {
  type        = string
  description = "Name of the storage account that holds the Terraform state."
}

variable "keep_days" {
  type        = number
  default     = 90 # owner approved 90 days on 30 Dec 2026
  description = "Days a backup is kept before Azure deletes it."
}

data "azurerm_storage_account" "state" {
  name                = var.storage_account_name
  resource_group_name = var.resource_group_name
}

resource "azurerm_storage_container" "place_backups" {
  name                  = "place-backups"
  storage_account_name  = data.azurerm_storage_account.state.name
  container_access_type = "private"
}

resource "azurerm_storage_management_policy" "place_backups" {
  storage_account_id = data.azurerm_storage_account.state.id

  rule {
    name    = "delete-place-backups"
    enabled = true
    filters {
      prefix_match = ["place-backups/place-backup-"]
      blob_types   = ["blockBlob"]
    }
    actions {
      base_blob {
        delete_after_days_since_modification_greater_than = var.keep_days
      }
    }
  }
}

# The SAS (shared access signature) URL for the Firebase secret PLACE_BACKUP_SAS_URL is created by hand:
# container place-backups, permissions Create + Write only (no read, list or delete), https only, an expiry you choose.
# Set it with: firebase functions:secrets:set PLACE_BACKUP_SAS_URL --project shoutoutdemo-5b402
