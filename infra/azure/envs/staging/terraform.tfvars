project     = "velvet"
env         = "staging"
region      = "centralindia"
dr_region   = "southindia"
size_preset = "small"

subscription_id = "00000000-0000-0000-0000-000000000000"
tenant_id       = "00000000-0000-0000-0000-000000000000"
frontdoor_sku   = "Standard_AzureFrontDoor"
vnet_cidr       = "10.41.0.0/16"

domain          = "staging.example.com"
api_subdomain   = "api"
web_subdomain   = "app"
admin_subdomain = "admin"
cdn_subdomain   = "cdn"

email_provider      = "acs"
email_from          = "no-reply@mail.staging.example.com"
email_sender_domain = "mail.staging.example.com"

github_repo         = "your-org/velvet-pitch"
admin_allowed_cidrs = []
admin_host_enabled  = true
alarm_email         = "oncall@example.com"
log_level           = "info"

razorpay_key_id      = ""
razorpayx_account_no = ""
meta_app_id          = ""
fcm_project_id       = ""
otp_provider         = "msg91"
kyc_provider         = "cashfree"
cashfree_env         = "sandbox"

enable_defender                   = true
defender_manage_subscription_plan = false

deploy_identity = ""
