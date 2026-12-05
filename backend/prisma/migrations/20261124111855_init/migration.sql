-- CreateEnum
CREATE TYPE "UserKind" AS ENUM ('creator', 'brand_member', 'admin');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('active', 'pending', 'suspended', 'deleted');

-- CreateEnum
CREATE TYPE "OtpChannel" AS ENUM ('whatsapp', 'sms', 'email');

-- CreateEnum
CREATE TYPE "OtpPurpose" AS ENUM ('login', 'signup');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('shortlisted', 'rejected', 'payout', 'credits', 'new_campaign', 'reminder', 'applicant', 'invoice', 'report', 'kyc', 'system');

-- CreateEnum
CREATE TYPE "RoleScope" AS ENUM ('admin', 'brand');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('queued', 'running', 'done', 'failed');

-- CreateEnum
CREATE TYPE "UploadPurpose" AS ENUM ('avatar', 'brand_logo', 'campaign_cover', 'portfolio_cover', 'kyc_document', 'content_proof');

-- CreateEnum
CREATE TYPE "UploadStatus" AS ENUM ('pending', 'uploaded', 'attached', 'rejected', 'deleted');

-- CreateEnum
CREATE TYPE "DevicePlatform" AS ENUM ('android', 'ios', 'web');

-- CreateEnum
CREATE TYPE "ActorType" AS ENUM ('user', 'creator', 'brand_member', 'admin', 'system');

-- CreateEnum
CREATE TYPE "SocialPlatform" AS ENUM ('instagram', 'youtube');

-- CreateEnum
CREATE TYPE "SocialAccountStatus" AS ENUM ('active', 'reauth_required', 'disconnected');

-- CreateEnum
CREATE TYPE "TrackedPostStatus" AS ENUM ('pending', 'tracking', 'completed', 'failed', 'unmatched');

-- CreateEnum
CREATE TYPE "TrustBand" AS ENUM ('excellent', 'good', 'review', 'high_risk', 'unverified');

-- CreateEnum
CREATE TYPE "CreatorTier" AS ENUM ('nano', 'micro', 'macro', 'mega', 'celebrity');

-- CreateEnum
CREATE TYPE "CampaignType" AS ENUM ('paid', 'barter');

-- CreateEnum
CREATE TYPE "ContentType" AS ENUM ('reel', 'post', 'video', 'story', 'mixed');

-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('draft', 'pending_review', 'live', 'paused', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('applied', 'under_review', 'shortlisted', 'rejected', 'content_submitted', 'live', 'completed', 'withdrawn');

-- CreateEnum
CREATE TYPE "BrandRole" AS ENUM ('owner', 'campaign_manager', 'analyst', 'finance');

-- CreateEnum
CREATE TYPE "CreditReason" AS ENUM ('monthly_free', 'application_spend', 'refund', 'admin_adjust', 'bonus');

-- CreateEnum
CREATE TYPE "KycStatus" AS ENUM ('not_started', 'pending', 'verified', 'rejected', 'skipped');

-- CreateEnum
CREATE TYPE "OnboardingStage" AS ENUM ('signup', 'profile', 'complete');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('pending', 'active', 'suspended', 'deleted');

-- CreateEnum
CREATE TYPE "InviteStatus" AS ENUM ('pending', 'accepted', 'revoked', 'expired');

-- CreateEnum
CREATE TYPE "CampaignRequestStatus" AS ENUM ('new', 'in_progress', 'converted', 'rejected');

-- CreateEnum
CREATE TYPE "ModerationStatus" AS ENUM ('pending', 'allowed', 'masked', 'struck');

-- CreateEnum
CREATE TYPE "SubmissionStatus" AS ENUM ('pending', 'accepted', 'rejected');

-- CreateEnum
CREATE TYPE "PayoutStatus" AS ENUM ('queued', 'processing', 'paid', 'failed', 'reversed', 'on_hold');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('draft', 'pending', 'paid', 'void');

-- CreateEnum
CREATE TYPE "InvoiceKind" AS ENUM ('creator', 'brand', 'credit_note');

-- CreateEnum
CREATE TYPE "KycDocType" AS ENUM ('pan', 'aadhaar', 'bank_account', 'cancelled_cheque', 'gst');

-- CreateEnum
CREATE TYPE "PaymentProvider" AS ENUM ('razorpay', 'cashfree', 'signzy', 'idfy');

-- CreateEnum
CREATE TYPE "IntegrationCapability" AS ENUM ('brand_checkout', 'payment_links', 'virtual_accounts', 'refunds', 'payouts', 'bank_verification', 'kyc_pan', 'kyc_gstin', 'kyc_digilocker');

-- CreateEnum
CREATE TYPE "IntegrationMode" AS ENUM ('test', 'live');

-- CreateEnum
CREATE TYPE "PaymentOrderStatus" AS ENUM ('created', 'attempted', 'authorized', 'paid', 'failed', 'expired', 'refunded');

-- CreateEnum
CREATE TYPE "PayoutBatchStatus" AS ENUM ('draft', 'approved', 'processing', 'completed', 'partially_failed', 'failed', 'cancelled');

-- CreateEnum
CREATE TYPE "FeeRuleScope" AS ENUM ('creator_payout', 'brand_agency', 'gst', 'tds');

-- CreateEnum
CREATE TYPE "DiscrepancyStatus" AS ENUM ('open', 'resolved', 'waived');

-- CreateEnum
CREATE TYPE "PenaltyStatus" AS ENUM ('pending', 'applied', 'refunded', 'waived');

-- CreateEnum
CREATE TYPE "WebhookStatus" AS ENUM ('received', 'processed', 'failed', 'ignored');

-- CreateEnum
CREATE TYPE "DsrType" AS ENUM ('access', 'correction', 'erasure', 'grievance', 'nominate');

-- CreateEnum
CREATE TYPE "DsrStatus" AS ENUM ('open', 'in_progress', 'completed', 'rejected');

-- CreateEnum
CREATE TYPE "IncidentSeverity" AS ENUM ('low', 'medium', 'high', 'critical');

-- CreateEnum
CREATE TYPE "IncidentStatus" AS ENUM ('open', 'contained', 'notified', 'closed');

-- CreateTable
CREATE TABLE "staff_profiles" (
    "user_id" UUID NOT NULL,
    "title" TEXT,
    "department" TEXT,
    "ip_allowlist" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "mfa_required" BOOLEAN NOT NULL DEFAULT true,
    "invited_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "disabled_at" TIMESTAMP(3),

    CONSTRAINT "staff_profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "admin_notes" (
    "id" UUID NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "author_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pii_access_logs" (
    "id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "subject_type" TEXT NOT NULL,
    "subject_id" UUID NOT NULL,
    "fields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "reason_code" TEXT NOT NULL,
    "session_id" UUID,
    "ip" TEXT,
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pii_access_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_invites" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "role_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "token_hash" TEXT NOT NULL,
    "invited_by_id" UUID NOT NULL,
    "user_id" UUID,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "accepted_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_admin_meta" (
    "creator_id" UUID NOT NULL,
    "tier_override" TEXT,
    "notes" TEXT,
    "updated_by_id" UUID,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_admin_meta_pkey" PRIMARY KEY ("creator_id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "kind" "UserKind" NOT NULL,
    "status" "UserStatus" NOT NULL DEFAULT 'active',
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "email_hash" TEXT,
    "phone_hash" TEXT,
    "email_verified_at" TIMESTAMP(3),
    "phone_verified_at" TIMESTAMP(3),
    "password_hash" TEXT,
    "password_changed_at" TIMESTAMP(3),
    "google_sub" TEXT,
    "avatar_url" TEXT,
    "avatar_key" TEXT,
    "date_of_birth" DATE,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "mfa_enabled" BOOLEAN NOT NULL DEFAULT false,
    "mfa_totp_secret_enc" TEXT,
    "failed_login_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMP(3),
    "last_login_at" TIMESTAMP(3),
    "last_active_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "device_id" TEXT,
    "client_type" TEXT NOT NULL DEFAULT 'mobile',
    "ip" TEXT,
    "user_agent" TEXT,
    "amr" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "mfa_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "revoke_reason" TEXT,

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "parent_id" UUID,
    "used_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "otp_challenges" (
    "id" UUID NOT NULL,
    "channel" "OtpChannel" NOT NULL,
    "purpose" "OtpPurpose" NOT NULL,
    "target_hash" TEXT NOT NULL,
    "target_masked" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 5,
    "user_id" UUID,
    "payload_enc" TEXT,
    "provider_ref" TEXT,
    "ip" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "otp_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_resets" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "ip" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_resets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webauthn_credentials" (
    "id" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "public_key" BYTEA NOT NULL,
    "counter" BIGINT NOT NULL DEFAULT 0,
    "transports" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "device_type" TEXT,
    "backed_up" BOOLEAN NOT NULL DEFAULT false,
    "name" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMP(3),

    CONSTRAINT "webauthn_credentials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL,
    "scope" "RoleScope" NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "key" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sensitive" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role_id" UUID NOT NULL,
    "permission_key" TEXT NOT NULL,
    "conditions" JSONB,
    "fields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "inverted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id","permission_key")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "granted_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" BIGSERIAL NOT NULL,
    "ts" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_id" UUID,
    "actor_type" "ActorType" NOT NULL,
    "actor_role" TEXT,
    "session_id" UUID,
    "ip" TEXT,
    "user_agent" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "org_id" UUID,
    "reason_code" TEXT,
    "diff" JSONB,
    "request_id" TEXT,
    "prev_hash" BYTEA,
    "hash" BYTEA NOT NULL,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "deep_link" TEXT,
    "data" JSONB,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "device_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "platform" "DevicePlatform" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "invalid_at" TIMESTAMP(3),

    CONSTRAINT "device_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jobs" (
    "id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "queue" TEXT NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'queued',
    "owner_id" UUID,
    "payload" JSONB,
    "result_key" TEXT,
    "result_meta" JSONB,
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),

    CONSTRAINT "jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "uploads" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "purpose" "UploadPurpose" NOT NULL,
    "bucket" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "status" "UploadStatus" NOT NULL DEFAULT 'pending',
    "entity_type" TEXT,
    "entity_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "attached_at" TIMESTAMP(3),

    CONSTRAINT "uploads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "user_id" UUID,
    "request_hash" TEXT NOT NULL,
    "status_code" INTEGER,
    "response" JSONB,
    "locked_until" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "emoji" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "tiers" (
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "min_followers" INTEGER NOT NULL,
    "max_followers" INTEGER,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "tiers_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "languages" (
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "languages_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "cities" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "tier" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_accounts" (
    "id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "platform" "SocialPlatform" NOT NULL,
    "username" TEXT NOT NULL,
    "external_id" TEXT,
    "connected" BOOLEAN NOT NULL DEFAULT false,
    "status" "SocialAccountStatus" NOT NULL DEFAULT 'disconnected',
    "followers" INTEGER,
    "following" INTEGER,
    "media_count" INTEGER,
    "profile_url" TEXT,
    "last_synced_at" TIMESTAMP(3),
    "connected_at" TIMESTAMP(3),
    "disconnected_at" TIMESTAMP(3),
    "display_name" TEXT,
    "account_type" TEXT,
    "profile_picture_url" TEXT,
    "uploads_playlist_id" TEXT,
    "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "cohort_category" TEXT,
    "cohort_tier" TEXT,
    "cohort_language" TEXT,
    "last_sync_error" TEXT,
    "reauth_notified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "oauth_tokens" (
    "id" UUID NOT NULL,
    "social_account_id" UUID NOT NULL,
    "access_token_enc" TEXT NOT NULL,
    "refresh_token_enc" TEXT,
    "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "expires_at" TIMESTAMP(3),
    "refreshed_at" TIMESTAMP(3),
    "token_type" TEXT NOT NULL DEFAULT 'bearer',
    "refresh_after" TIMESTAMP(3),
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "refresh_fail_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "oauth_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "profile_snapshots" (
    "id" UUID NOT NULL,
    "social_account_id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "followers" INTEGER NOT NULL,
    "following" INTEGER,
    "media_count" INTEGER,
    "avg_views" INTEGER,
    "avg_likes" INTEGER,
    "avg_comments" INTEGER,
    "engagement_rate" DOUBLE PRECISION,
    "captured_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "platform" "SocialPlatform",
    "posts_analyzed" INTEGER NOT NULL DEFAULT 0,
    "avg_reach" INTEGER,
    "engagement_rate_reach" DOUBLE PRECISION,
    "account_insights" JSONB NOT NULL DEFAULT '{}',
    "demographics" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "profile_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tracked_posts" (
    "id" UUID NOT NULL,
    "application_id" UUID,
    "creator_id" UUID NOT NULL,
    "campaign_id" UUID,
    "platform" "SocialPlatform" NOT NULL,
    "url" TEXT NOT NULL,
    "shortcode" TEXT,
    "external_media_id" TEXT,
    "status" "TrackedPostStatus" NOT NULL DEFAULT 'pending',
    "manual" BOOLEAN NOT NULL DEFAULT false,
    "posted_at" TIMESTAMP(3),
    "next_poll_at" TIMESTAMP(3),
    "last_polled_at" TIMESTAMP(3),
    "matched_at" TIMESTAMP(3),
    "failure_reason" TEXT,
    "brand_id" UUID,
    "social_account_id" UUID,
    "video_id" TEXT,
    "media_type" TEXT,
    "source" TEXT NOT NULL DEFAULT 'oauth',
    "tracking_start" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "track_until" TIMESTAMP(3),
    "first_metrics_at" TIMESTAMP(3),
    "poll_count" INTEGER NOT NULL DEFAULT 0,
    "fail_count" INTEGER NOT NULL DEFAULT 0,
    "resolve_attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tracked_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "post_metric_snapshots" (
    "id" UUID NOT NULL,
    "tracked_post_id" UUID NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "likes" INTEGER NOT NULL DEFAULT 0,
    "comments" INTEGER NOT NULL DEFAULT 0,
    "shares" INTEGER,
    "saves" INTEGER,
    "reach" INTEGER,
    "engagement_rate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "captured_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "total_interactions" INTEGER,
    "watch_time_minutes" DOUBLE PRECISION,
    "source" TEXT NOT NULL DEFAULT 'oauth',
    "raw" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "post_metric_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaign_metrics_daily" (
    "campaign_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "views" BIGINT NOT NULL DEFAULT 0,
    "likes" BIGINT NOT NULL DEFAULT 0,
    "comments" BIGINT NOT NULL DEFAULT 0,
    "shares" BIGINT NOT NULL DEFAULT 0,
    "saves" BIGINT NOT NULL DEFAULT 0,
    "reach" BIGINT NOT NULL DEFAULT 0,
    "engagement" BIGINT NOT NULL DEFAULT 0,
    "posts" INTEGER NOT NULL DEFAULT 0,
    "spend_paise" BIGINT NOT NULL DEFAULT 0,
    "brand_id" UUID,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaign_metrics_daily_pkey" PRIMARY KEY ("campaign_id","date")
);

-- CreateTable
CREATE TABLE "trust_scores" (
    "id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "score" INTEGER,
    "band" "TrustBand" NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "components" JSONB NOT NULL DEFAULT '[]',
    "caps" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "version" TEXT NOT NULL DEFAULT 'v1',
    "is_override" BOOLEAN NOT NULL DEFAULT false,
    "override_reason" TEXT,
    "overridden_by_id" UUID,
    "computed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "seq" INTEGER NOT NULL DEFAULT 1,
    "raw_score" DOUBLE PRECISION,
    "authenticity" DOUBLE PRECISION,
    "reliability" DOUBLE PRECISION,
    "freshness" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "stale" BOOLEAN NOT NULL DEFAULT false,
    "reasons" JSONB NOT NULL DEFAULT '[]',
    "override_id" UUID,
    "data_as_of" TIMESTAMP(3),

    CONSTRAINT "trust_scores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_posts" (
    "id" UUID NOT NULL,
    "creator_id" UUID,
    "social_account_id" UUID,
    "platform" "SocialPlatform" NOT NULL,
    "external_id" TEXT NOT NULL,
    "owner_username" TEXT,
    "caption" TEXT,
    "media_type" TEXT,
    "permalink" TEXT,
    "posted_at" TIMESTAMP(3),
    "views" INTEGER NOT NULL DEFAULT 0,
    "likes" INTEGER NOT NULL DEFAULT 0,
    "comments" INTEGER NOT NULL DEFAULT 0,
    "is_sponsored" BOOLEAN NOT NULL DEFAULT false,
    "captured_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "shortcode" TEXT,
    "reach" INTEGER,
    "saves" INTEGER,
    "shares" INTEGER,
    "insights_at" TIMESTAMP(3),

    CONSTRAINT "media_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_hashtags" (
    "media_post_id" UUID NOT NULL,
    "tag" TEXT NOT NULL,

    CONSTRAINT "media_hashtags_pkey" PRIMARY KEY ("media_post_id","tag")
);

-- CreateTable
CREATE TABLE "hashtag_queries" (
    "id" UUID NOT NULL,
    "ig_account_id" TEXT NOT NULL,
    "tag" TEXT NOT NULL,
    "hashtag_id" TEXT,
    "queried_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "house_account_id" UUID,
    "last_queried_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "query_count" INTEGER NOT NULL DEFAULT 1,
    "requested_by_id" UUID,
    "summary" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "hashtag_queries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_usage" (
    "id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "account_ref" TEXT,
    "units" INTEGER NOT NULL DEFAULT 1,
    "status_code" INTEGER,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_usage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follower_daily" (
    "social_account_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "creator_id" UUID NOT NULL,
    "platform" "SocialPlatform" NOT NULL,
    "followers" INTEGER NOT NULL,
    "following" INTEGER,
    "media_count" INTEGER,
    "net_new" INTEGER,
    "captured_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "follower_daily_pkey" PRIMARY KEY ("social_account_id","date")
);

-- CreateTable
CREATE TABLE "media_comments_sample" (
    "id" UUID NOT NULL,
    "media_post_id" UUID NOT NULL,
    "external_id" TEXT NOT NULL,
    "username_hash" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "posted_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_comments_sample_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "house_accounts" (
    "id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "ig_user_id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "access_token_enc" TEXT NOT NULL,
    "token_expires_at" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "house_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_quota_state" (
    "id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "paused_until" TIMESTAMP(3),
    "max_usage_pct" INTEGER,
    "reason" TEXT,
    "last_header" JSONB NOT NULL DEFAULT '{}',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "api_quota_state_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trust_overrides" (
    "id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "score" INTEGER NOT NULL,
    "previous_score" INTEGER,
    "reason" TEXT NOT NULL,
    "actor_id" UUID NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "expires_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trust_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tier_benchmarks" (
    "id" UUID NOT NULL,
    "platform" "SocialPlatform" NOT NULL,
    "tier" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "median" DOUBLE PRECISION NOT NULL,
    "p10" DOUBLE PRECISION NOT NULL,
    "p90" DOUBLE PRECISION NOT NULL,
    "p99" DOUBLE PRECISION,
    "mad" DOUBLE PRECISION NOT NULL,
    "sample_size" INTEGER NOT NULL DEFAULT 0,
    "source" TEXT NOT NULL DEFAULT 'seed',
    "computed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tier_benchmarks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meta_deletion_requests" (
    "id" UUID NOT NULL,
    "confirmation_code" TEXT NOT NULL,
    "platform_user_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'received',
    "accounts_affected" INTEGER NOT NULL DEFAULT 0,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "meta_deletion_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brands" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "legal_name" TEXT,
    "gstin" TEXT,
    "category_key" TEXT NOT NULL,
    "city" TEXT,
    "state" TEXT,
    "website" TEXT,
    "about" TEXT,
    "logo_url" TEXT,
    "logo_key" TEXT,
    "cover_url" TEXT,
    "cover_key" TEXT,
    "handles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "verified_at" TIMESTAMP(3),
    "verified_by_id" UUID,
    "rating" DOUBLE PRECISION,
    "status" "AccountStatus" NOT NULL DEFAULT 'pending',
    "billing_email" TEXT,
    "billing_address" JSONB,
    "state_code" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "brands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_members" (
    "id" UUID NOT NULL,
    "brand_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "BrandRole" NOT NULL,
    "invited_by_id" UUID,
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_active_at" TIMESTAMP(3),
    "removed_at" TIMESTAMP(3),

    CONSTRAINT "brand_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_invites" (
    "id" UUID NOT NULL,
    "brand_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "role" "BrandRole" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "status" "InviteStatus" NOT NULL DEFAULT 'pending',
    "invited_by_id" UUID,
    "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "accepted_at" TIMESTAMP(3),
    "accepted_user_id" UUID,
    "resend_count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "brand_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creators" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "bio" TEXT,
    "avatar_url" TEXT,
    "avatar_key" TEXT,
    "cover_url" TEXT,
    "cover_key" TEXT,
    "category_key" TEXT NOT NULL,
    "tier" "CreatorTier" NOT NULL DEFAULT 'nano',
    "city" TEXT,
    "state" TEXT,
    "city_tier" INTEGER,
    "followers" INTEGER NOT NULL DEFAULT 0,
    "engagement_rate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "avg_views" INTEGER NOT NULL DEFAULT 0,
    "trust_score" INTEGER,
    "trust_band" TEXT NOT NULL DEFAULT 'unverified',
    "premium" BOOLEAN NOT NULL DEFAULT false,
    "years_experience" INTEGER NOT NULL DEFAULT 0,
    "rate_paise" BIGINT,
    "kyc_status" "KycStatus" NOT NULL DEFAULT 'not_started',
    "status" "AccountStatus" NOT NULL DEFAULT 'active',
    "onboarding_stage" "OnboardingStage" NOT NULL DEFAULT 'profile',
    "collabs" INTEGER NOT NULL DEFAULT 0,
    "flags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_minor" BOOLEAN NOT NULL DEFAULT false,
    "strikes" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "creators_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_contact" (
    "creator_id" UUID NOT NULL,
    "email_enc" TEXT NOT NULL,
    "phone_enc" TEXT,
    "whatsapp_enc" TEXT,
    "email_hash" TEXT NOT NULL,
    "phone_hash" TEXT,
    "whatsapp_hash" TEXT,
    "email_masked" TEXT NOT NULL,
    "phone_masked" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_contact_pkey" PRIMARY KEY ("creator_id")
);

-- CreateTable
CREATE TABLE "creator_languages" (
    "creator_id" UUID NOT NULL,
    "language_code" TEXT NOT NULL,

    CONSTRAINT "creator_languages_pkey" PRIMARY KEY ("creator_id","language_code")
);

-- CreateTable
CREATE TABLE "portfolio_items" (
    "id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "brand_name" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "type" "ContentType" NOT NULL,
    "cover_url" TEXT,
    "cover_key" TEXT,
    "link" TEXT NOT NULL,
    "views" INTEGER,
    "likes" INTEGER,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "portfolio_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "portfolio_templates" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "preview_url" TEXT,
    "accent" TEXT NOT NULL,
    "layout" TEXT NOT NULL,
    "font" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "portfolio_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaigns" (
    "id" UUID NOT NULL,
    "brand_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "cover_url" TEXT,
    "cover_key" TEXT,
    "type" "CampaignType" NOT NULL,
    "content_type" "ContentType" NOT NULL,
    "budget_paise" BIGINT,
    "product_value_paise" BIGINT,
    "slots" INTEGER NOT NULL,
    "slots_filled" INTEGER NOT NULL DEFAULT 0,
    "applicants_count" INTEGER NOT NULL DEFAULT 0,
    "deadline" DATE NOT NULL,
    "guidelines" TEXT NOT NULL DEFAULT '',
    "guidelines_masked" BOOLEAN NOT NULL DEFAULT false,
    "status" "CampaignStatus" NOT NULL DEFAULT 'draft',
    "credit_cost" INTEGER NOT NULL DEFAULT 25,
    "managed_by_velvet" BOOLEAN NOT NULL DEFAULT false,
    "created_by_id" UUID,
    "published_at" TIMESTAMP(3),
    "paused_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaign_deliverables" (
    "id" UUID NOT NULL,
    "campaign_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "content_type" "ContentType",
    "quantity" INTEGER,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "campaign_deliverables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaign_criteria" (
    "campaign_id" UUID NOT NULL,
    "category_key" TEXT,
    "min_engagement" DOUBLE PRECISION,
    "min_followers" INTEGER,
    "any_location" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "campaign_criteria_pkey" PRIMARY KEY ("campaign_id")
);

-- CreateTable
CREATE TABLE "campaign_criteria_tiers" (
    "campaign_id" UUID NOT NULL,
    "tier" "CreatorTier" NOT NULL,

    CONSTRAINT "campaign_criteria_tiers_pkey" PRIMARY KEY ("campaign_id","tier")
);

-- CreateTable
CREATE TABLE "campaign_criteria_languages" (
    "campaign_id" UUID NOT NULL,
    "language_code" TEXT NOT NULL,

    CONSTRAINT "campaign_criteria_languages_pkey" PRIMARY KEY ("campaign_id","language_code")
);

-- CreateTable
CREATE TABLE "campaign_criteria_locations" (
    "campaign_id" UUID NOT NULL,
    "city_name" TEXT NOT NULL,

    CONSTRAINT "campaign_criteria_locations_pkey" PRIMARY KEY ("campaign_id","city_name")
);

-- CreateTable
CREATE TABLE "campaign_requests" (
    "id" UUID NOT NULL,
    "brand_id" UUID NOT NULL,
    "requested_by_id" UUID NOT NULL,
    "brief" TEXT NOT NULL,
    "brief_masked" BOOLEAN NOT NULL DEFAULT false,
    "status" "CampaignRequestStatus" NOT NULL DEFAULT 'new',
    "campaign_id" UUID,
    "handled_by_id" UUID,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaign_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delegation_rules" (
    "campaign_id" UUID NOT NULL,
    "delegate_to_velvet" BOOLEAN NOT NULL DEFAULT false,
    "auto_approve" BOOLEAN NOT NULL DEFAULT false,
    "min_engagement" DOUBLE PRECISION,
    "min_followers" INTEGER,
    "min_trust_score" INTEGER,
    "updated_by_id" UUID,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delegation_rules_pkey" PRIMARY KEY ("campaign_id")
);

-- CreateTable
CREATE TABLE "applications" (
    "id" UUID NOT NULL,
    "campaign_id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'applied',
    "note" TEXT,
    "note_masked" BOOLEAN NOT NULL DEFAULT false,
    "credit_cost" INTEGER NOT NULL,
    "reason" TEXT,
    "live_link" TEXT,
    "auto_approved" BOOLEAN NOT NULL DEFAULT false,
    "applied_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMP(3),
    "decided_by_id" UUID,
    "withdrawn_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "application_events" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "event" TEXT NOT NULL,
    "status" "ApplicationStatus",
    "note" TEXT,
    "actor_id" UUID,
    "actor_type" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "application_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "application_submissions" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "caption" TEXT,
    "caption_masked" BOOLEAN NOT NULL DEFAULT false,
    "proof_key" TEXT,
    "status" "SubmissionStatus" NOT NULL DEFAULT 'pending',
    "review_note" TEXT,
    "reviewed_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMP(3),

    CONSTRAINT "application_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_wallets" (
    "id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "balance" INTEGER NOT NULL DEFAULT 0,
    "monthly_free" INTEGER NOT NULL DEFAULT 100,
    "used_this_month" INTEGER NOT NULL DEFAULT 0,
    "period_start" DATE NOT NULL,
    "resets_on" DATE NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "credit_wallets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_ledger" (
    "id" UUID NOT NULL,
    "wallet_id" UUID NOT NULL,
    "delta" INTEGER NOT NULL,
    "reason" "CreditReason" NOT NULL,
    "label" TEXT NOT NULL,
    "balance_after" INTEGER NOT NULL,
    "application_id" UUID,
    "idempotency_key" TEXT,
    "actor_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "moderation_items" (
    "id" UUID NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "user_id" UUID,
    "original_enc" TEXT NOT NULL,
    "masked" TEXT NOT NULL,
    "detectors" JSONB NOT NULL,
    "score" INTEGER NOT NULL,
    "status" "ModerationStatus" NOT NULL DEFAULT 'pending',
    "action" TEXT,
    "reviewer_id" UUID,
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moderation_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_violations" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "moderation_item_id" UUID,
    "kind" TEXT NOT NULL,
    "strike" INTEGER NOT NULL DEFAULT 1,
    "note" TEXT,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3),

    CONSTRAINT "user_violations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_settings" (
    "user_id" UUID NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_settings_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "brand_settings" (
    "brand_id" UUID NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "brand_settings_pkey" PRIMARY KEY ("brand_id")
);

-- CreateTable
CREATE TABLE "system_settings" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updated_by_id" UUID,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "creator_blocked_brands" (
    "creator_id" UUID NOT NULL,
    "brand_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_blocked_brands_pkey" PRIMARY KEY ("creator_id","brand_id")
);

-- CreateTable
CREATE TABLE "brand_blocked_creators" (
    "brand_id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_blocked_creators_pkey" PRIMARY KEY ("brand_id","creator_id")
);

-- CreateTable
CREATE TABLE "integration_settings" (
    "capability" "IntegrationCapability" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "primary_provider" "PaymentProvider" NOT NULL,
    "fallback_provider" "PaymentProvider",
    "mode" "IntegrationMode" NOT NULL DEFAULT 'test',
    "config" JSONB NOT NULL DEFAULT '{}',
    "updated_by_id" UUID,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "integration_settings_pkey" PRIMARY KEY ("capability")
);

-- CreateTable
CREATE TABLE "provider_health" (
    "provider" "PaymentProvider" NOT NULL,
    "capability" "IntegrationCapability" NOT NULL,
    "configured" BOOLEAN NOT NULL DEFAULT false,
    "healthy" BOOLEAN NOT NULL DEFAULT false,
    "last_error" TEXT,
    "last_checked_at" TIMESTAMP(3),

    CONSTRAINT "provider_health_pkey" PRIMARY KEY ("provider","capability")
);

-- CreateTable
CREATE TABLE "payment_orders" (
    "id" UUID NOT NULL,
    "brand_id" UUID NOT NULL,
    "invoice_id" UUID,
    "provider" "PaymentProvider" NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'order',
    "provider_order_id" TEXT NOT NULL,
    "provider_payment_id" TEXT,
    "payment_session_id" TEXT,
    "payment_link_url" TEXT,
    "virtual_account_id" UUID,
    "amount_paise" BIGINT NOT NULL,
    "allocated_paise" BIGINT NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "PaymentOrderStatus" NOT NULL DEFAULT 'created',
    "mode" "IntegrationMode" NOT NULL DEFAULT 'test',
    "method" TEXT,
    "failure_reason" TEXT,
    "signature_verified" BOOLEAN NOT NULL DEFAULT false,
    "receipt" TEXT,
    "notes" JSONB,
    "idempotency_key" TEXT,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paid_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "virtual_accounts" (
    "id" UUID NOT NULL,
    "brand_id" UUID NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "provider_ref" TEXT NOT NULL,
    "account_number" TEXT,
    "ifsc" TEXT,
    "vpa" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "mode" "IntegrationMode" NOT NULL DEFAULT 'test',
    "closed_at" TIMESTAMP(3),
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "virtual_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_accounts" (
    "id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "holder_name" TEXT NOT NULL,
    "account_number_enc" TEXT NOT NULL,
    "account_number_hash" TEXT NOT NULL,
    "account_last4" TEXT NOT NULL,
    "ifsc" TEXT NOT NULL,
    "bank_name" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "verified_at" TIMESTAMP(3),
    "verification_status" TEXT NOT NULL DEFAULT 'pending',
    "registered_name" TEXT,
    "name_match_score" INTEGER,
    "verification_provider" "PaymentProvider",
    "verification_ref" TEXT,
    "provider_refs" JSONB NOT NULL DEFAULT '{}',
    "is_primary" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "payout_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_batches" (
    "id" UUID NOT NULL,
    "status" "PayoutBatchStatus" NOT NULL DEFAULT 'draft',
    "source" TEXT NOT NULL DEFAULT 'manual',
    "cycle_start" DATE,
    "cycle_end" DATE,
    "total_paise" BIGINT NOT NULL DEFAULT 0,
    "count" INTEGER NOT NULL DEFAULT 0,
    "provider" "PaymentProvider",
    "created_by_id" UUID,
    "approved_by_id" UUID,
    "released_by_id" UUID,
    "released_at" TIMESTAMP(3),
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payout_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payouts" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'campaign',
    "creator_id" UUID NOT NULL,
    "application_id" UUID,
    "campaign_id" UUID,
    "campaign_title" TEXT NOT NULL,
    "discrepancy_id" UUID,
    "batch_id" UUID,
    "payout_account_id" UUID,
    "gross_paise" BIGINT NOT NULL,
    "commission_bps" INTEGER NOT NULL DEFAULT 0,
    "commission_paise" BIGINT NOT NULL DEFAULT 0,
    "tds_section" TEXT,
    "tds_bps" INTEGER NOT NULL DEFAULT 0,
    "tds_paise" BIGINT NOT NULL DEFAULT 0,
    "net_paise" BIGINT NOT NULL,
    "financial_year" TEXT,
    "status" "PayoutStatus" NOT NULL DEFAULT 'queued',
    "live_at" TIMESTAMP(3),
    "expected_at" DATE,
    "paid_at" TIMESTAMP(3),
    "utr" TEXT,
    "provider" "PaymentProvider",
    "provider_payout_id" TEXT,
    "mode" "IntegrationMode",
    "idempotency_key" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "failure_reason" TEXT,
    "hold_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payouts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tds_entries" (
    "id" UUID NOT NULL,
    "payout_id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "pan_hash" TEXT,
    "pan_state" TEXT NOT NULL,
    "financial_year" TEXT NOT NULL,
    "quarter" INTEGER NOT NULL,
    "section" TEXT NOT NULL,
    "rate_bps" INTEGER NOT NULL,
    "base_paise" BIGINT NOT NULL,
    "tds_paise" BIGINT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'deducted',
    "challan_no" TEXT,
    "deposited_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tds_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_rules" (
    "id" UUID NOT NULL,
    "scope" "FeeRuleScope" NOT NULL,
    "name" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'percent',
    "percent_bps" INTEGER NOT NULL DEFAULT 0,
    "flat_paise" BIGINT NOT NULL DEFAULT 0,
    "min_paise" BIGINT,
    "max_paise" BIGINT,
    "min_product_value_paise" BIGINT,
    "tier" "CreatorTier",
    "campaign_type" "CampaignType",
    "brand_id" UUID,
    "params" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "effective_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effective_to" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fee_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_sequences" (
    "key" TEXT NOT NULL,
    "next_value" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "invoice_sequences_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" UUID NOT NULL,
    "issuer_key" TEXT NOT NULL DEFAULT 'velvet',
    "number" TEXT NOT NULL,
    "kind" "InvoiceKind" NOT NULL DEFAULT 'creator',
    "financial_year" TEXT,
    "creator_id" UUID,
    "brand_id" UUID,
    "brand_name" TEXT NOT NULL,
    "campaign_id" UUID,
    "issued_at" DATE NOT NULL,
    "due_at" DATE,
    "amount_paise" BIGINT NOT NULL,
    "non_taxable_paise" BIGINT NOT NULL DEFAULT 0,
    "cgst_paise" BIGINT NOT NULL DEFAULT 0,
    "sgst_paise" BIGINT NOT NULL DEFAULT 0,
    "igst_paise" BIGINT NOT NULL DEFAULT 0,
    "gst_paise" BIGINT NOT NULL DEFAULT 0,
    "total_paise" BIGINT NOT NULL,
    "credit_applied_paise" BIGINT NOT NULL DEFAULT 0,
    "amount_paid_paise" BIGINT NOT NULL DEFAULT 0,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'draft',
    "pdf_key" TEXT,
    "place_of_supply" TEXT,
    "supplier_gstin" TEXT,
    "supplier" JSONB NOT NULL DEFAULT '{}',
    "recipient_gstin" TEXT,
    "bill_to_address" TEXT,
    "bill_to_state_code" TEXT,
    "sac_code" TEXT,
    "reverse_charge" BOOLEAN NOT NULL DEFAULT false,
    "line_items" JSONB NOT NULL DEFAULT '[]',
    "notes" TEXT,
    "paid_at" TIMESTAMP(3),
    "voided_at" TIMESTAMP(3),
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_lines" (
    "id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "sac" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unit_paise" BIGINT NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "taxable" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "invoice_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_notes" (
    "id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "financial_year" TEXT NOT NULL,
    "brand_id" UUID NOT NULL,
    "invoice_id" UUID,
    "applied_invoice_id" UUID,
    "penalty_id" UUID,
    "reason" TEXT NOT NULL,
    "taxable_paise" BIGINT NOT NULL,
    "cgst_paise" BIGINT NOT NULL DEFAULT 0,
    "sgst_paise" BIGINT NOT NULL DEFAULT 0,
    "igst_paise" BIGINT NOT NULL DEFAULT 0,
    "total_paise" BIGINT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'issued',
    "pdf_key" TEXT,
    "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "applied_at" TIMESTAMP(3),
    "created_by_id" UUID,

    CONSTRAINT "credit_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "discrepancies" (
    "id" UUID NOT NULL,
    "application_id" UUID,
    "campaign_id" UUID,
    "creator_id" UUID NOT NULL,
    "brand_id" UUID,
    "creator_rate_paise" BIGINT NOT NULL,
    "declared_rate_paise" BIGINT NOT NULL,
    "difference_paise" BIGINT NOT NULL,
    "status" "DiscrepancyStatus" NOT NULL DEFAULT 'open',
    "note" TEXT,
    "adjustment_payout_id" UUID,
    "raised_by_id" UUID,
    "resolved_by_id" UUID,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "discrepancies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "penalties" (
    "id" UUID NOT NULL,
    "discrepancy_id" UUID NOT NULL,
    "brand_id" UUID,
    "creator_id" UUID,
    "amount_paise" BIGINT NOT NULL,
    "status" "PenaltyStatus" NOT NULL DEFAULT 'pending',
    "credit_note_id" UUID,
    "refund_ref" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "applied_at" TIMESTAMP(3),

    CONSTRAINT "penalties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kyc_documents" (
    "id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "type" "KycDocType" NOT NULL,
    "status" "KycStatus" NOT NULL DEFAULT 'not_started',
    "number_enc" TEXT,
    "number_hash" TEXT,
    "last4" TEXT,
    "name_on_doc" TEXT,
    "file_key" TEXT,
    "provider" "PaymentProvider",
    "method" TEXT,
    "vendor_ref" TEXT,
    "vendor_result" JSONB,
    "reject_reason" TEXT,
    "submitted_at" TIMESTAMP(3),
    "verified_at" TIMESTAMP(3),
    "reviewed_by_id" UUID,
    "purge_after" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "kyc_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_kyc" (
    "creator_id" UUID NOT NULL,
    "status" "KycStatus" NOT NULL DEFAULT 'not_started',
    "pan_status" TEXT,
    "aadhaar_seeding" TEXT,
    "gst_skipped" BOOLEAN NOT NULL DEFAULT false,
    "submitted_at" TIMESTAMP(3),
    "decided_at" TIMESTAMP(3),
    "decided_by_id" UUID,
    "reject_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_kyc_pkey" PRIMARY KEY ("creator_id")
);

-- CreateTable
CREATE TABLE "kyc_verifications" (
    "id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "check" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_ref" TEXT,
    "state" TEXT,
    "status" TEXT NOT NULL,
    "score" DOUBLE PRECISION,
    "mode" "IntegrationMode" NOT NULL DEFAULT 'test',
    "summary" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "kyc_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_events" (
    "id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "signature_valid" BOOLEAN NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "WebhookStatus" NOT NULL DEFAULT 'received',
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMP(3),

    CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "privacy_notice_versions" (
    "id" UUID NOT NULL,
    "version" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "title" TEXT NOT NULL DEFAULT 'Privacy Notice',
    "body_md" TEXT NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "privacy_notice_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consent_purposes" (
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "legal_basis" TEXT NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "consent_purposes_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "consent_records" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "purpose_key" TEXT NOT NULL,
    "notice_version_id" UUID,
    "granted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawn_at" TIMESTAMP(3),
    "channel" TEXT NOT NULL DEFAULT 'app',
    "ip" TEXT,
    "user_agent" TEXT,
    "cm_artefact_id" TEXT,
    "action" TEXT NOT NULL DEFAULT 'granted',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consent_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dsr_requests" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "DsrType" NOT NULL,
    "status" "DsrStatus" NOT NULL DEFAULT 'open',
    "details" TEXT NOT NULL,
    "due_at" TIMESTAMP(3) NOT NULL,
    "sla_due_at" TIMESTAMP(3),
    "acknowledged_at" TIMESTAMP(3),
    "export_job_id" UUID,
    "legal_hold" BOOLEAN NOT NULL DEFAULT false,
    "evidence" JSONB,
    "handled_by_id" UUID,
    "result_key" TEXT,
    "resolution" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "dsr_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retention_policies" (
    "id" UUID NOT NULL,
    "entity" TEXT NOT NULL,
    "field_group" TEXT NOT NULL,
    "basis" TEXT NOT NULL,
    "ttl_days" INTEGER NOT NULL,
    "action" TEXT NOT NULL DEFAULT 'erase',
    "notify_user" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retention_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "erasure_notices" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "reason" TEXT NOT NULL DEFAULT 'inactivity',
    "notice_sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "erase_after" TIMESTAMP(3) NOT NULL,
    "cancelled_at" TIMESTAMP(3),
    "erased_at" TIMESTAMP(3),

    CONSTRAINT "erasure_notices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guardian_consents" (
    "id" UUID NOT NULL,
    "child_user_id" UUID NOT NULL,
    "guardian_name" TEXT NOT NULL,
    "relationship" TEXT NOT NULL,
    "verification_method" TEXT NOT NULL,
    "guardian_user_id" UUID,
    "guardian_email_enc" TEXT,
    "guardian_phone_enc" TEXT,
    "artefact_ref" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "verified_at" TIMESTAMP(3),
    "verified_by_id" UUID,
    "reject_reason" TEXT,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guardian_consents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "security_incidents" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "severity" "IncidentSeverity" NOT NULL,
    "status" "IncidentStatus" NOT NULL DEFAULT 'open',
    "scope" JSONB,
    "principals_affected" INTEGER,
    "detected_at" TIMESTAMP(3) NOT NULL,
    "certin_6h_at" TIMESTAMP(3),
    "board_initial_at" TIMESTAMP(3),
    "board_72h_at" TIMESTAMP(3),
    "users_notified_at" TIMESTAMP(3),
    "data_categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "affected_user_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "consequences" TEXT,
    "mitigation" TEXT,
    "user_actions" TEXT,
    "resolved_at" TIMESTAMP(3),
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMP(3),
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "security_incidents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "processors" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "data_categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "dpa_status" TEXT NOT NULL DEFAULT 'pending',
    "dpa_signed_at" TIMESTAMP(3),
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "processors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legal_holds" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "entity_type" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "hold_until" TIMESTAMP(3) NOT NULL,
    "dsr_id" UUID,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "legal_holds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retention_logs" (
    "id" UUID NOT NULL,
    "policy_key" TEXT,
    "action" TEXT NOT NULL,
    "user_id" UUID,
    "entity_type" TEXT,
    "entity_id" TEXT,
    "count" INTEGER NOT NULL DEFAULT 0,
    "details" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retention_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "admin_notes_entity_type_entity_id_created_at_idx" ON "admin_notes"("entity_type", "entity_id", "created_at");

-- CreateIndex
CREATE INDEX "pii_access_logs_subject_type_subject_id_created_at_idx" ON "pii_access_logs"("subject_type", "subject_id", "created_at");

-- CreateIndex
CREATE INDEX "pii_access_logs_actor_id_subject_id_expires_at_idx" ON "pii_access_logs"("actor_id", "subject_id", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "staff_invites_token_hash_key" ON "staff_invites"("token_hash");

-- CreateIndex
CREATE INDEX "staff_invites_email_idx" ON "staff_invites"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_hash_key" ON "users"("email_hash");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_hash_key" ON "users"("phone_hash");

-- CreateIndex
CREATE UNIQUE INDEX "users_google_sub_key" ON "users"("google_sub");

-- CreateIndex
CREATE INDEX "users_kind_status_idx" ON "users"("kind", "status");

-- CreateIndex
CREATE INDEX "auth_sessions_user_id_revoked_at_idx" ON "auth_sessions"("user_id", "revoked_at");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_session_id_idx" ON "refresh_tokens"("session_id");

-- CreateIndex
CREATE INDEX "otp_challenges_target_hash_created_at_idx" ON "otp_challenges"("target_hash", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "password_resets_token_hash_key" ON "password_resets"("token_hash");

-- CreateIndex
CREATE INDEX "password_resets_user_id_idx" ON "password_resets"("user_id");

-- CreateIndex
CREATE INDEX "webauthn_credentials_user_id_idx" ON "webauthn_credentials"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "roles_scope_key_key" ON "roles"("scope", "key");

-- CreateIndex
CREATE INDEX "user_roles_role_id_idx" ON "user_roles"("role_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_roles_user_id_role_id_key" ON "user_roles"("user_id", "role_id");

-- CreateIndex
CREATE INDEX "audit_log_entity_type_entity_id_idx" ON "audit_log"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_log_actor_id_ts_idx" ON "audit_log"("actor_id", "ts");

-- CreateIndex
CREATE INDEX "audit_log_action_ts_idx" ON "audit_log"("action", "ts");

-- CreateIndex
CREATE INDEX "audit_log_ts_idx" ON "audit_log"("ts");

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_idx" ON "notifications"("user_id", "read_at");

-- CreateIndex
CREATE UNIQUE INDEX "device_tokens_token_key" ON "device_tokens"("token");

-- CreateIndex
CREATE INDEX "device_tokens_user_id_idx" ON "device_tokens"("user_id");

-- CreateIndex
CREATE INDEX "jobs_owner_id_created_at_idx" ON "jobs"("owner_id", "created_at");

-- CreateIndex
CREATE INDEX "jobs_status_created_at_idx" ON "jobs"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "uploads_key_key" ON "uploads"("key");

-- CreateIndex
CREATE INDEX "uploads_user_id_purpose_idx" ON "uploads"("user_id", "purpose");

-- CreateIndex
CREATE INDEX "uploads_status_created_at_idx" ON "uploads"("status", "created_at");

-- CreateIndex
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys"("expires_at");

-- CreateIndex
CREATE INDEX "cities_tier_idx" ON "cities"("tier");

-- CreateIndex
CREATE UNIQUE INDEX "cities_name_state_key" ON "cities"("name", "state");

-- CreateIndex
CREATE INDEX "social_accounts_status_idx" ON "social_accounts"("status");

-- CreateIndex
CREATE UNIQUE INDEX "social_accounts_creator_id_platform_key" ON "social_accounts"("creator_id", "platform");

-- CreateIndex
CREATE UNIQUE INDEX "social_accounts_platform_external_id_key" ON "social_accounts"("platform", "external_id");

-- CreateIndex
CREATE UNIQUE INDEX "oauth_tokens_social_account_id_key" ON "oauth_tokens"("social_account_id");

-- CreateIndex
CREATE INDEX "oauth_tokens_expires_at_idx" ON "oauth_tokens"("expires_at");

-- CreateIndex
CREATE INDEX "oauth_tokens_refresh_after_idx" ON "oauth_tokens"("refresh_after");

-- CreateIndex
CREATE INDEX "profile_snapshots_creator_id_captured_at_idx" ON "profile_snapshots"("creator_id", "captured_at");

-- CreateIndex
CREATE INDEX "profile_snapshots_social_account_id_captured_at_idx" ON "profile_snapshots"("social_account_id", "captured_at");

-- CreateIndex
CREATE INDEX "tracked_posts_status_next_poll_at_idx" ON "tracked_posts"("status", "next_poll_at");

-- CreateIndex
CREATE INDEX "tracked_posts_campaign_id_idx" ON "tracked_posts"("campaign_id");

-- CreateIndex
CREATE INDEX "tracked_posts_application_id_idx" ON "tracked_posts"("application_id");

-- CreateIndex
CREATE UNIQUE INDEX "tracked_posts_platform_external_media_id_key" ON "tracked_posts"("platform", "external_media_id");

-- CreateIndex
CREATE INDEX "post_metric_snapshots_tracked_post_id_captured_at_idx" ON "post_metric_snapshots"("tracked_post_id", "captured_at");

-- CreateIndex
CREATE INDEX "post_metric_snapshots_captured_at_idx" ON "post_metric_snapshots"("captured_at");

-- CreateIndex
CREATE INDEX "campaign_metrics_daily_date_idx" ON "campaign_metrics_daily"("date");

-- CreateIndex
CREATE INDEX "campaign_metrics_daily_brand_id_date_idx" ON "campaign_metrics_daily"("brand_id", "date");

-- CreateIndex
CREATE INDEX "trust_scores_creator_id_computed_at_idx" ON "trust_scores"("creator_id", "computed_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "trust_scores_creator_id_seq_key" ON "trust_scores"("creator_id", "seq");

-- CreateIndex
CREATE INDEX "media_posts_creator_id_posted_at_idx" ON "media_posts"("creator_id", "posted_at");

-- CreateIndex
CREATE INDEX "media_posts_social_account_id_posted_at_idx" ON "media_posts"("social_account_id", "posted_at");

-- CreateIndex
CREATE UNIQUE INDEX "media_posts_platform_external_id_key" ON "media_posts"("platform", "external_id");

-- CreateIndex
CREATE INDEX "media_hashtags_tag_idx" ON "media_hashtags"("tag");

-- CreateIndex
CREATE INDEX "hashtag_queries_ig_account_id_queried_at_idx" ON "hashtag_queries"("ig_account_id", "queried_at");

-- CreateIndex
CREATE INDEX "hashtag_queries_tag_idx" ON "hashtag_queries"("tag");

-- CreateIndex
CREATE INDEX "api_usage_provider_at_idx" ON "api_usage"("provider", "at");

-- CreateIndex
CREATE INDEX "api_usage_account_ref_at_idx" ON "api_usage"("account_ref", "at");

-- CreateIndex
CREATE INDEX "follower_daily_creator_id_date_idx" ON "follower_daily"("creator_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "media_comments_sample_media_post_id_external_id_key" ON "media_comments_sample"("media_post_id", "external_id");

-- CreateIndex
CREATE UNIQUE INDEX "house_accounts_ig_user_id_key" ON "house_accounts"("ig_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "api_quota_state_provider_scope_key" ON "api_quota_state"("provider", "scope");

-- CreateIndex
CREATE INDEX "trust_overrides_creator_id_active_idx" ON "trust_overrides"("creator_id", "active");

-- CreateIndex
CREATE UNIQUE INDEX "tier_benchmarks_platform_tier_metric_key" ON "tier_benchmarks"("platform", "tier", "metric");

-- CreateIndex
CREATE UNIQUE INDEX "meta_deletion_requests_confirmation_code_key" ON "meta_deletion_requests"("confirmation_code");

-- CreateIndex
CREATE UNIQUE INDEX "brands_gstin_key" ON "brands"("gstin");

-- CreateIndex
CREATE INDEX "brands_status_verified_idx" ON "brands"("status", "verified");

-- CreateIndex
CREATE INDEX "brands_category_key_idx" ON "brands"("category_key");

-- CreateIndex
CREATE INDEX "brand_members_user_id_idx" ON "brand_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "brand_members_brand_id_user_id_key" ON "brand_members"("brand_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "brand_invites_token_hash_key" ON "brand_invites"("token_hash");

-- CreateIndex
CREATE INDEX "brand_invites_brand_id_status_idx" ON "brand_invites"("brand_id", "status");

-- CreateIndex
CREATE INDEX "brand_invites_email_idx" ON "brand_invites"("email");

-- CreateIndex
CREATE UNIQUE INDEX "creators_user_id_key" ON "creators"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "creators_handle_key" ON "creators"("handle");

-- CreateIndex
CREATE INDEX "creators_category_key_tier_idx" ON "creators"("category_key", "tier");

-- CreateIndex
CREATE INDEX "creators_city_idx" ON "creators"("city");

-- CreateIndex
CREATE INDEX "creators_state_idx" ON "creators"("state");

-- CreateIndex
CREATE INDEX "creators_trust_score_idx" ON "creators"("trust_score");

-- CreateIndex
CREATE INDEX "creators_followers_idx" ON "creators"("followers");

-- CreateIndex
CREATE INDEX "creators_status_idx" ON "creators"("status");

-- CreateIndex
CREATE INDEX "creator_contact_email_hash_idx" ON "creator_contact"("email_hash");

-- CreateIndex
CREATE INDEX "creator_contact_phone_hash_idx" ON "creator_contact"("phone_hash");

-- CreateIndex
CREATE INDEX "creator_contact_whatsapp_hash_idx" ON "creator_contact"("whatsapp_hash");

-- CreateIndex
CREATE INDEX "creator_languages_language_code_idx" ON "creator_languages"("language_code");

-- CreateIndex
CREATE INDEX "portfolio_items_creator_id_position_idx" ON "portfolio_items"("creator_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "portfolio_templates_key_key" ON "portfolio_templates"("key");

-- CreateIndex
CREATE INDEX "campaigns_brand_id_status_idx" ON "campaigns"("brand_id", "status");

-- CreateIndex
CREATE INDEX "campaigns_status_deadline_idx" ON "campaigns"("status", "deadline");

-- CreateIndex
CREATE INDEX "campaigns_status_published_at_idx" ON "campaigns"("status", "published_at");

-- CreateIndex
CREATE INDEX "campaign_deliverables_campaign_id_position_idx" ON "campaign_deliverables"("campaign_id", "position");

-- CreateIndex
CREATE INDEX "campaign_criteria_category_key_idx" ON "campaign_criteria"("category_key");

-- CreateIndex
CREATE INDEX "campaign_criteria_tiers_tier_idx" ON "campaign_criteria_tiers"("tier");

-- CreateIndex
CREATE INDEX "campaign_criteria_languages_language_code_idx" ON "campaign_criteria_languages"("language_code");

-- CreateIndex
CREATE INDEX "campaign_criteria_locations_city_name_idx" ON "campaign_criteria_locations"("city_name");

-- CreateIndex
CREATE UNIQUE INDEX "campaign_requests_campaign_id_key" ON "campaign_requests"("campaign_id");

-- CreateIndex
CREATE INDEX "campaign_requests_status_created_at_idx" ON "campaign_requests"("status", "created_at");

-- CreateIndex
CREATE INDEX "campaign_requests_brand_id_idx" ON "campaign_requests"("brand_id");

-- CreateIndex
CREATE INDEX "applications_creator_id_status_idx" ON "applications"("creator_id", "status");

-- CreateIndex
CREATE INDEX "applications_campaign_id_status_idx" ON "applications"("campaign_id", "status");

-- CreateIndex
CREATE INDEX "applications_status_applied_at_idx" ON "applications"("status", "applied_at");

-- CreateIndex
CREATE UNIQUE INDEX "applications_campaign_id_creator_id_key" ON "applications"("campaign_id", "creator_id");

-- CreateIndex
CREATE INDEX "application_events_application_id_at_idx" ON "application_events"("application_id", "at");

-- CreateIndex
CREATE INDEX "application_submissions_application_id_created_at_idx" ON "application_submissions"("application_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "credit_wallets_creator_id_key" ON "credit_wallets"("creator_id");

-- CreateIndex
CREATE UNIQUE INDEX "credit_ledger_idempotency_key_key" ON "credit_ledger"("idempotency_key");

-- CreateIndex
CREATE INDEX "credit_ledger_wallet_id_created_at_idx" ON "credit_ledger"("wallet_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "moderation_items_status_created_at_idx" ON "moderation_items"("status", "created_at");

-- CreateIndex
CREATE INDEX "moderation_items_entity_type_entity_id_idx" ON "moderation_items"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "moderation_items_user_id_idx" ON "moderation_items"("user_id");

-- CreateIndex
CREATE INDEX "user_violations_user_id_created_at_idx" ON "user_violations"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "creator_blocked_brands_brand_id_idx" ON "creator_blocked_brands"("brand_id");

-- CreateIndex
CREATE INDEX "brand_blocked_creators_creator_id_idx" ON "brand_blocked_creators"("creator_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_orders_idempotency_key_key" ON "payment_orders"("idempotency_key");

-- CreateIndex
CREATE INDEX "payment_orders_provider_payment_id_idx" ON "payment_orders"("provider_payment_id");

-- CreateIndex
CREATE INDEX "payment_orders_brand_id_created_at_idx" ON "payment_orders"("brand_id", "created_at");

-- CreateIndex
CREATE INDEX "payment_orders_status_idx" ON "payment_orders"("status");

-- CreateIndex
CREATE UNIQUE INDEX "payment_orders_provider_provider_order_id_key" ON "payment_orders"("provider", "provider_order_id");

-- CreateIndex
CREATE INDEX "virtual_accounts_brand_id_status_idx" ON "virtual_accounts"("brand_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "virtual_accounts_provider_provider_ref_key" ON "virtual_accounts"("provider", "provider_ref");

-- CreateIndex
CREATE INDEX "payout_accounts_creator_id_is_primary_idx" ON "payout_accounts"("creator_id", "is_primary");

-- CreateIndex
CREATE INDEX "payout_accounts_account_number_hash_idx" ON "payout_accounts"("account_number_hash");

-- CreateIndex
CREATE INDEX "payout_batches_status_created_at_idx" ON "payout_batches"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payouts_application_id_key" ON "payouts"("application_id");

-- CreateIndex
CREATE UNIQUE INDEX "payouts_discrepancy_id_key" ON "payouts"("discrepancy_id");

-- CreateIndex
CREATE UNIQUE INDEX "payouts_idempotency_key_key" ON "payouts"("idempotency_key");

-- CreateIndex
CREATE INDEX "payouts_creator_id_status_idx" ON "payouts"("creator_id", "status");

-- CreateIndex
CREATE INDEX "payouts_status_expected_at_idx" ON "payouts"("status", "expected_at");

-- CreateIndex
CREATE INDEX "payouts_batch_id_idx" ON "payouts"("batch_id");

-- CreateIndex
CREATE UNIQUE INDEX "payouts_provider_provider_payout_id_key" ON "payouts"("provider", "provider_payout_id");

-- CreateIndex
CREATE UNIQUE INDEX "tds_entries_payout_id_key" ON "tds_entries"("payout_id");

-- CreateIndex
CREATE INDEX "tds_entries_creator_id_financial_year_idx" ON "tds_entries"("creator_id", "financial_year");

-- CreateIndex
CREATE INDEX "tds_entries_financial_year_quarter_idx" ON "tds_entries"("financial_year", "quarter");

-- CreateIndex
CREATE INDEX "fee_rules_scope_active_idx" ON "fee_rules"("scope", "active");

-- CreateIndex
CREATE INDEX "fee_rules_brand_id_idx" ON "fee_rules"("brand_id");

-- CreateIndex
CREATE INDEX "invoices_creator_id_issued_at_idx" ON "invoices"("creator_id", "issued_at");

-- CreateIndex
CREATE INDEX "invoices_brand_id_issued_at_idx" ON "invoices"("brand_id", "issued_at");

-- CreateIndex
CREATE INDEX "invoices_status_idx" ON "invoices"("status");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_issuer_key_number_key" ON "invoices"("issuer_key", "number");

-- CreateIndex
CREATE INDEX "invoice_lines_invoice_id_idx" ON "invoice_lines"("invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "credit_notes_number_key" ON "credit_notes"("number");

-- CreateIndex
CREATE UNIQUE INDEX "credit_notes_penalty_id_key" ON "credit_notes"("penalty_id");

-- CreateIndex
CREATE INDEX "credit_notes_brand_id_status_idx" ON "credit_notes"("brand_id", "status");

-- CreateIndex
CREATE INDEX "discrepancies_status_created_at_idx" ON "discrepancies"("status", "created_at");

-- CreateIndex
CREATE INDEX "discrepancies_creator_id_idx" ON "discrepancies"("creator_id");

-- CreateIndex
CREATE INDEX "penalties_discrepancy_id_idx" ON "penalties"("discrepancy_id");

-- CreateIndex
CREATE INDEX "kyc_documents_status_updated_at_idx" ON "kyc_documents"("status", "updated_at");

-- CreateIndex
CREATE INDEX "kyc_documents_number_hash_idx" ON "kyc_documents"("number_hash");

-- CreateIndex
CREATE UNIQUE INDEX "kyc_documents_creator_id_type_key" ON "kyc_documents"("creator_id", "type");

-- CreateIndex
CREATE INDEX "creator_kyc_status_submitted_at_idx" ON "creator_kyc"("status", "submitted_at");

-- CreateIndex
CREATE UNIQUE INDEX "kyc_verifications_state_key" ON "kyc_verifications"("state");

-- CreateIndex
CREATE INDEX "kyc_verifications_creator_id_check_created_at_idx" ON "kyc_verifications"("creator_id", "check", "created_at");

-- CreateIndex
CREATE INDEX "kyc_verifications_provider_provider_ref_idx" ON "kyc_verifications"("provider", "provider_ref");

-- CreateIndex
CREATE INDEX "webhook_events_status_received_at_idx" ON "webhook_events"("status", "received_at");

-- CreateIndex
CREATE UNIQUE INDEX "webhook_events_provider_event_id_key" ON "webhook_events"("provider", "event_id");

-- CreateIndex
CREATE UNIQUE INDEX "privacy_notice_versions_version_locale_key" ON "privacy_notice_versions"("version", "locale");

-- CreateIndex
CREATE INDEX "consent_records_user_id_purpose_key_created_at_idx" ON "consent_records"("user_id", "purpose_key", "created_at");

-- CreateIndex
CREATE INDEX "dsr_requests_status_due_at_idx" ON "dsr_requests"("status", "due_at");

-- CreateIndex
CREATE INDEX "dsr_requests_user_id_idx" ON "dsr_requests"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "retention_policies_entity_field_group_key" ON "retention_policies"("entity", "field_group");

-- CreateIndex
CREATE INDEX "erasure_notices_erase_after_erased_at_idx" ON "erasure_notices"("erase_after", "erased_at");

-- CreateIndex
CREATE INDEX "guardian_consents_child_user_id_status_idx" ON "guardian_consents"("child_user_id", "status");

-- CreateIndex
CREATE INDEX "security_incidents_status_detected_at_idx" ON "security_incidents"("status", "detected_at");

-- CreateIndex
CREATE UNIQUE INDEX "processors_name_key" ON "processors"("name");

-- CreateIndex
CREATE INDEX "legal_holds_user_id_idx" ON "legal_holds"("user_id");

-- CreateIndex
CREATE INDEX "legal_holds_hold_until_idx" ON "legal_holds"("hold_until");

-- CreateIndex
CREATE INDEX "retention_logs_created_at_idx" ON "retention_logs"("created_at");

-- CreateIndex
CREATE INDEX "retention_logs_user_id_idx" ON "retention_logs"("user_id");

-- AddForeignKey
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "auth_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "otp_challenges" ADD CONSTRAINT "otp_challenges_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webauthn_credentials" ADD CONSTRAINT "webauthn_credentials_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_key_fkey" FOREIGN KEY ("permission_key") REFERENCES "permissions"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "device_tokens" ADD CONSTRAINT "device_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "uploads" ADD CONSTRAINT "uploads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_accounts" ADD CONSTRAINT "social_accounts_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "oauth_tokens" ADD CONSTRAINT "oauth_tokens_social_account_id_fkey" FOREIGN KEY ("social_account_id") REFERENCES "social_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_snapshots" ADD CONSTRAINT "profile_snapshots_social_account_id_fkey" FOREIGN KEY ("social_account_id") REFERENCES "social_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_snapshots" ADD CONSTRAINT "profile_snapshots_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracked_posts" ADD CONSTRAINT "tracked_posts_social_account_id_fkey" FOREIGN KEY ("social_account_id") REFERENCES "social_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracked_posts" ADD CONSTRAINT "tracked_posts_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracked_posts" ADD CONSTRAINT "tracked_posts_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracked_posts" ADD CONSTRAINT "tracked_posts_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_metric_snapshots" ADD CONSTRAINT "post_metric_snapshots_tracked_post_id_fkey" FOREIGN KEY ("tracked_post_id") REFERENCES "tracked_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_metrics_daily" ADD CONSTRAINT "campaign_metrics_daily_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trust_scores" ADD CONSTRAINT "trust_scores_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_posts" ADD CONSTRAINT "media_posts_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_posts" ADD CONSTRAINT "media_posts_social_account_id_fkey" FOREIGN KEY ("social_account_id") REFERENCES "social_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_hashtags" ADD CONSTRAINT "media_hashtags_media_post_id_fkey" FOREIGN KEY ("media_post_id") REFERENCES "media_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hashtag_queries" ADD CONSTRAINT "hashtag_queries_house_account_id_fkey" FOREIGN KEY ("house_account_id") REFERENCES "house_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follower_daily" ADD CONSTRAINT "follower_daily_social_account_id_fkey" FOREIGN KEY ("social_account_id") REFERENCES "social_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_comments_sample" ADD CONSTRAINT "media_comments_sample_media_post_id_fkey" FOREIGN KEY ("media_post_id") REFERENCES "media_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brands" ADD CONSTRAINT "brands_category_key_fkey" FOREIGN KEY ("category_key") REFERENCES "categories"("key") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_members" ADD CONSTRAINT "brand_members_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_members" ADD CONSTRAINT "brand_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_invites" ADD CONSTRAINT "brand_invites_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creators" ADD CONSTRAINT "creators_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creators" ADD CONSTRAINT "creators_category_key_fkey" FOREIGN KEY ("category_key") REFERENCES "categories"("key") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_contact" ADD CONSTRAINT "creator_contact_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_languages" ADD CONSTRAINT "creator_languages_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_languages" ADD CONSTRAINT "creator_languages_language_code_fkey" FOREIGN KEY ("language_code") REFERENCES "languages"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portfolio_items" ADD CONSTRAINT "portfolio_items_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_deliverables" ADD CONSTRAINT "campaign_deliverables_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_criteria" ADD CONSTRAINT "campaign_criteria_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_criteria" ADD CONSTRAINT "campaign_criteria_category_key_fkey" FOREIGN KEY ("category_key") REFERENCES "categories"("key") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_criteria_tiers" ADD CONSTRAINT "campaign_criteria_tiers_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_criteria_languages" ADD CONSTRAINT "campaign_criteria_languages_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_criteria_languages" ADD CONSTRAINT "campaign_criteria_languages_language_code_fkey" FOREIGN KEY ("language_code") REFERENCES "languages"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_criteria_locations" ADD CONSTRAINT "campaign_criteria_locations_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_requests" ADD CONSTRAINT "campaign_requests_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_requests" ADD CONSTRAINT "campaign_requests_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delegation_rules" ADD CONSTRAINT "delegation_rules_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_events" ADD CONSTRAINT "application_events_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_submissions" ADD CONSTRAINT "application_submissions_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_wallets" ADD CONSTRAINT "credit_wallets_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_ledger" ADD CONSTRAINT "credit_ledger_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "credit_wallets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_violations" ADD CONSTRAINT "user_violations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_violations" ADD CONSTRAINT "user_violations_moderation_item_id_fkey" FOREIGN KEY ("moderation_item_id") REFERENCES "moderation_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_settings" ADD CONSTRAINT "brand_settings_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_blocked_brands" ADD CONSTRAINT "creator_blocked_brands_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_blocked_brands" ADD CONSTRAINT "creator_blocked_brands_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_blocked_creators" ADD CONSTRAINT "brand_blocked_creators_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_blocked_creators" ADD CONSTRAINT "brand_blocked_creators_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_orders" ADD CONSTRAINT "payment_orders_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_orders" ADD CONSTRAINT "payment_orders_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_accounts" ADD CONSTRAINT "payout_accounts_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "payout_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_payout_account_id_fkey" FOREIGN KEY ("payout_account_id") REFERENCES "payout_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discrepancies" ADD CONSTRAINT "discrepancies_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discrepancies" ADD CONSTRAINT "discrepancies_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discrepancies" ADD CONSTRAINT "discrepancies_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discrepancies" ADD CONSTRAINT "discrepancies_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "penalties" ADD CONSTRAINT "penalties_discrepancy_id_fkey" FOREIGN KEY ("discrepancy_id") REFERENCES "discrepancies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "penalties" ADD CONSTRAINT "penalties_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "penalties" ADD CONSTRAINT "penalties_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kyc_documents" ADD CONSTRAINT "kyc_documents_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "creators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_purpose_key_fkey" FOREIGN KEY ("purpose_key") REFERENCES "consent_purposes"("key") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_notice_version_id_fkey" FOREIGN KEY ("notice_version_id") REFERENCES "privacy_notice_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dsr_requests" ADD CONSTRAINT "dsr_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "erasure_notices" ADD CONSTRAINT "erasure_notices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guardian_consents" ADD CONSTRAINT "guardian_consents_child_user_id_fkey" FOREIGN KEY ("child_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
