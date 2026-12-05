project     = "velvet"
env         = "staging"
project_id  = "velvet-staging-project"
region      = "asia-south1"
dr_region   = "asia-south2"
size_preset = "small"

domain          = "example.com"
api_subdomain   = "api"
web_subdomain   = "app"
admin_subdomain = "admin"
cdn_subdomain   = "cdn"

email_provider      = "resend"
email_from          = "Velvet Pitch <no-reply@mail.example.com>"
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
cashfree_env         = "sandbox"

deploy_identity = "sa-deploy-staging@velvet-staging-project.iam.gserviceaccount.com"
