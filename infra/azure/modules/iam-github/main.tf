locals {
  issuer   = "https://token.actions.githubusercontent.com"
  audience = "api://AzureADTokenExchange"

  subjects = merge(
    { "gh-env-${var.environment}" = "repo:${var.github_repo}:environment:${var.environment}" },
    var.trust_main_branch ? {
      "gh-main" = "repo:${var.github_repo}:ref:refs/heads/main"
      "gh-pr"   = "repo:${var.github_repo}:pull_request"
    } : {},
  )

  scope = "/subscriptions/${var.subscription_id}"

  assignable_role_ids = [
    "7f951dda-4ed3-4680-a7ca-43fe172d538d",
    "4633458b-17de-408a-b874-0445c86b69e6",
    "12338af0-0e69-4776-bea7-57ae8d297424",
    "e147488a-f6f5-4113-8e2d-b22465e65bf6",
    "00482a5a-887f-4fb3-b363-3b7fe8e74483",
    "ba92f5b4-2d11-453d-a403-e96b0029c9fe",
    "db58b8e5-c6ad-4a2a-8342-4190687cbf4a",
    "b24988ac-6180-42a0-ab88-20f7382dd24c",
  ]
  role_guid_list = join(", ", local.assignable_role_ids)
}

resource "azurerm_user_assigned_identity" "deploy" {
  name                = var.name
  resource_group_name = var.resource_group_name
  location            = var.location
  tags                = var.tags
}

resource "azurerm_federated_identity_credential" "github" {
  for_each            = local.subjects
  name                = each.key
  resource_group_name = var.resource_group_name
  parent_id           = azurerm_user_assigned_identity.deploy.id
  issuer              = local.issuer
  audience            = [local.audience]
  subject             = each.value
}

resource "azurerm_role_assignment" "contributor" {
  scope                = local.scope
  role_definition_name = "Contributor"
  principal_id         = azurerm_user_assigned_identity.deploy.principal_id
  principal_type       = "ServicePrincipal"
}

resource "azurerm_role_assignment" "rbac_admin" {
  scope                = local.scope
  role_definition_name = "Role Based Access Control Administrator"
  principal_id         = azurerm_user_assigned_identity.deploy.principal_id
  principal_type       = "ServicePrincipal"
  condition_version    = "2.0"
  condition            = <<-EOT
    (
     (
      !(ActionMatches{'Microsoft.Authorization/roleAssignments/write'})
     )
     OR
     (
      @Request[Microsoft.Authorization/roleAssignments:RoleDefinitionId] ForAnyOfAnyValues:GuidEquals {${local.role_guid_list}}
     )
    )
    AND
    (
     (
      !(ActionMatches{'Microsoft.Authorization/roleAssignments/delete'})
     )
     OR
     (
      @Resource[Microsoft.Authorization/roleAssignments:RoleDefinitionId] ForAnyOfAnyValues:GuidEquals {${local.role_guid_list}}
     )
    )
  EOT
}

resource "azurerm_role_assignment" "key_vault_admin" {
  scope                = local.scope
  role_definition_name = "Key Vault Administrator"
  principal_id         = azurerm_user_assigned_identity.deploy.principal_id
  principal_type       = "ServicePrincipal"
}

resource "azurerm_role_assignment" "state" {
  scope                = var.state_storage_account_id
  role_definition_name = "Storage Blob Data Contributor"
  principal_id         = azurerm_user_assigned_identity.deploy.principal_id
  principal_type       = "ServicePrincipal"
}
