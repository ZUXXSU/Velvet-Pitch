-- CreateTable
CREATE TABLE "creator_tool_settings" (
    "creator_id" UUID NOT NULL,
    "ics_token" TEXT NOT NULL,
    "media_kit_token" TEXT NOT NULL,
    "media_kit_key" TEXT,
    "media_kit_at" TIMESTAMP(3),
    "bio_theme" TEXT NOT NULL DEFAULT 'velvet',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_tool_settings_pkey" PRIMARY KEY ("creator_id")
);

-- CreateTable
CREATE TABLE "calendar_entries" (
    "id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'planned_post',
    "title" TEXT NOT NULL,
    "notes" TEXT,
    "platform" TEXT,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "all_day" BOOLEAN NOT NULL DEFAULT false,
    "remind_at" TIMESTAMP(3),
    "reminded_at" TIMESTAMP(3),
    "done" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "calendar_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "calendar_reminder_logs" (
    "key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "calendar_reminder_logs_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "bio_links" (
    "id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bio_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bio_link_daily" (
    "link_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "clicks" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "bio_link_daily_pkey" PRIMARY KEY ("link_id","day")
);

-- CreateIndex
CREATE UNIQUE INDEX "creator_tool_settings_ics_token_key" ON "creator_tool_settings"("ics_token");

-- CreateIndex
CREATE UNIQUE INDEX "creator_tool_settings_media_kit_token_key" ON "creator_tool_settings"("media_kit_token");

-- CreateIndex
CREATE INDEX "calendar_entries_creator_id_starts_at_idx" ON "calendar_entries"("creator_id", "starts_at");

-- CreateIndex
CREATE INDEX "calendar_entries_remind_at_reminded_at_idx" ON "calendar_entries"("remind_at", "reminded_at");

-- CreateIndex
CREATE INDEX "bio_links_creator_id_position_idx" ON "bio_links"("creator_id", "position");

-- AddForeignKey
ALTER TABLE "bio_link_daily" ADD CONSTRAINT "bio_link_daily_link_id_fkey" FOREIGN KEY ("link_id") REFERENCES "bio_links"("id") ON DELETE CASCADE ON UPDATE CASCADE;
