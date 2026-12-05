project     = "velvet"
env         = "staging"
region      = "ap-south-1"
dr_region   = "ap-south-2"
size_preset = "small"

domain          = "staging.example.com"
api_subdomain   = "api"
web_subdomain   = "app"
admin_subdomain = "admin"
cdn_subdomain   = "cdn"

email_provider      = "ses"
email_sender_domain = "mail.staging.example.com"
email_from          = "Velvet Pitch <no-reply@mail.staging.example.com>"

github_repo         = "your-org/velvet-pitch"
deploy_identity     = "arn:aws:iam::123456789012:role/velvet-staging-github-deploy"
admin_allowed_cidrs = []
admin_host_enabled  = true
alarm_email         = "ops@example.com"
log_level           = "info"

razorpay_key_id      = ""
razorpayx_account_no = ""
meta_app_id          = ""
fcm_project_id       = ""
otp_provider         = "msg91"
kyc_provider         = "cashfree"
cashfree_env         = "sandbox"

route53_zone_id = ""
