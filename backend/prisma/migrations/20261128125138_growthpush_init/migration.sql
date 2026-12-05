-- CreateTable
CREATE TABLE "push_devices" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "p256dh" TEXT,
    "auth" TEXT,
    "app_version" TEXT,
    "locale" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "invalid_at" TIMESTAMP(3),

    CONSTRAINT "push_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_preferences" (
    "user_id" UUID NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "categories" JSONB NOT NULL DEFAULT '{}',
    "quiet_enabled" BOOLEAN NOT NULL DEFAULT false,
    "quiet_start" TEXT NOT NULL DEFAULT '22:00',
    "quiet_end" TEXT NOT NULL DEFAULT '08:00',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "push_preferences_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "push_deliveries" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "notification_id" UUID,
    "device_id" UUID,
    "category" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sponsored_inventory" (
    "kind" TEXT NOT NULL,
    "slots_per_day" INTEGER NOT NULL,
    "impressions_per_slot_per_day" INTEGER NOT NULL,
    "per_viewer_daily_cap" INTEGER NOT NULL DEFAULT 3,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sponsored_inventory_pkey" PRIMARY KEY ("kind")
);

-- CreateTable
CREATE TABLE "sponsored_daily" (
    "boost_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "placement" TEXT NOT NULL,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "conversions" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "sponsored_daily_pkey" PRIMARY KEY ("boost_id","date","placement")
);

-- CreateTable
CREATE TABLE "festive_campaigns" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "theme" TEXT NOT NULL DEFAULT 'custom',
    "audience" TEXT NOT NULL DEFAULT 'all',
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "banner_title" TEXT NOT NULL,
    "banner_body" TEXT NOT NULL,
    "banner_image_url" TEXT,
    "cta_label" TEXT,
    "cta_link" TEXT,
    "accent" TEXT NOT NULL,
    "accent_secondary" TEXT NOT NULL,
    "emoji" TEXT,
    "offer_key" TEXT,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "festive_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "referral_prizes" (
    "month" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "gems" INTEGER NOT NULL,

    CONSTRAINT "referral_prizes_pkey" PRIMARY KEY ("month","rank")
);

-- CreateTable
CREATE TABLE "referral_awards" (
    "month" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "user_id" UUID NOT NULL,
    "referrals" INTEGER NOT NULL,
    "gems" INTEGER NOT NULL,
    "awarded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "referral_awards_pkey" PRIMARY KEY ("month","rank")
);

-- CreateIndex
CREATE UNIQUE INDEX "push_devices_token_key" ON "push_devices"("token");

-- CreateIndex
CREATE INDEX "push_devices_user_id_idx" ON "push_devices"("user_id");

-- CreateIndex
CREATE INDEX "push_deliveries_user_id_created_at_idx" ON "push_deliveries"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "push_deliveries_created_at_idx" ON "push_deliveries"("created_at");

-- CreateIndex
CREATE INDEX "sponsored_daily_date_idx" ON "sponsored_daily"("date");

-- CreateIndex
CREATE UNIQUE INDEX "festive_campaigns_key_key" ON "festive_campaigns"("key");

-- CreateIndex
CREATE INDEX "festive_campaigns_active_starts_at_ends_at_idx" ON "festive_campaigns"("active", "starts_at", "ends_at");
