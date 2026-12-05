resource "azurerm_email_communication_service" "this" {
  name                = "ecs-${var.name_prefix}"
  resource_group_name = var.resource_group_name
  data_location       = "India"
  tags                = var.tags
}

resource "azurerm_email_communication_service_domain" "this" {
  name                             = var.sender_domain
  email_service_id                 = azurerm_email_communication_service.this.id
  domain_management                = "CustomerManaged"
  user_engagement_tracking_enabled = false
  tags                             = var.tags
}

resource "azurerm_email_communication_service_domain_sender_username" "this" {
  name                    = var.sender_username
  email_service_domain_id = azurerm_email_communication_service_domain.this.id
  display_name            = "Velvet Pitch"
}

resource "azurerm_communication_service" "this" {
  name                = "acs-${var.name_prefix}"
  resource_group_name = var.resource_group_name
  data_location       = "India"
  tags                = var.tags
}

resource "azurerm_communication_service_email_domain_association" "this" {
  communication_service_id = azurerm_communication_service.this.id
  email_service_domain_id  = azurerm_email_communication_service_domain.this.id
}

resource "azurerm_role_assignment" "app" {
  scope                = azurerm_communication_service.this.id
  role_definition_name = "Contributor"
  principal_id         = var.app_principal_id
  principal_type       = "ServicePrincipal"
}

locals {
  vr = azurerm_email_communication_service_domain.this.verification_records[0]

  raw_records = concat(
    [for r in local.vr.domain : { name = r.name, type = r.type, value = r.value, purpose = "acs-domain-verification" }],
    [for r in local.vr.spf : { name = r.name, type = r.type, value = r.value, purpose = "acs-spf" }],
    [for r in local.vr.dkim : { name = r.name, type = r.type, value = r.value, purpose = "acs-dkim" }],
    [for r in local.vr.dkim2 : { name = r.name, type = r.type, value = r.value, purpose = "acs-dkim2" }],
    [for r in local.vr.dmarc : { name = r.name, type = r.type, value = r.value, purpose = "acs-dmarc" }],
  )

  dns_records = [
    for r in local.raw_records : {
      name    = r.name == "" || r.name == "@" || r.name == var.sender_domain ? var.sender_domain : (endswith(r.name, var.sender_domain) ? r.name : "${r.name}.${var.sender_domain}")
      type    = r.type
      value   = r.value == "" && r.purpose == "acs-dmarc" ? "v=DMARC1; p=quarantine; adkim=s; aspf=s" : r.value
      purpose = r.purpose
    }
  ]
}
