project     = "velvet"
env         = "prod"
region      = "centralindia"
dr_region   = "southindia"
size_preset = "ha"

subscription_id = "00000000-0000-0000-0000-000000000000"
tenant_id       = "00000000-0000-0000-0000-000000000000"
frontdoor_sku   = "Premium_AzureFrontDoor"
vnet_cidr       = "10.40.0.0/16"

domain          = "example.com"
api_subdomain   = "api"
web_subdomain   = "app"
admin_subdomain = "admin"
cdn_subdomain   = "cdn"

email_provider      = "acs"
email_from          = "no-reply@mail.example.com"
email_sender_domain = "mail.example.com"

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
cashfree_env         = "production"

enable_defender                   = true
defender_manage_subscription_plan = true

deploy_identity = ""
