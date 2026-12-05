-- CreateEnum
CREATE TYPE "DraftStatus" AS ENUM ('in_review', 'changes_requested', 'approved', 'superseded');

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'social';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "UploadPurpose" ADD VALUE 'message_attachment';
ALTER TYPE "UploadPurpose" ADD VALUE 'story';

-- CreateTable
CREATE TABLE "conversations" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "brand_id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "last_message_at" TIMESTAMP(3),
    "last_message_preview" TEXT,
    "brand_last_read_at" TIMESTAMP(3),
    "creator_last_read_at" TIMESTAMP(3),
    "brand_typing_at" TIMESTAMP(3),
    "creator_typing_at" TIMESTAMP(3),
    "blocked_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "sender_id" UUID NOT NULL,
    "sender_side" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'text',
    "body" TEXT NOT NULL DEFAULT '',
    "body_masked" BOOLEAN NOT NULL DEFAULT false,
    "attachment_key" TEXT,
    "attachment_name" TEXT,
    "attachment_type" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_drafts" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "deliverable_id" UUID,
    "version" INTEGER NOT NULL,
    "caption" TEXT NOT NULL DEFAULT '',
    "caption_masked" BOOLEAN NOT NULL DEFAULT false,
    "media_keys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "media_types" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "DraftStatus" NOT NULL DEFAULT 'in_review',
    "decided_at" TIMESTAMP(3),
    "decided_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "draft_comments" (
    "id" UUID NOT NULL,
    "draft_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "side" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "timestamp_sec" DOUBLE PRECISION,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "draft_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_cards" (
    "application_id" UUID NOT NULL,
    "hired_at" TIMESTAMP(3),
    "position" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "board_cards_pkey" PRIMARY KEY ("application_id")
);

-- CreateTable
CREATE TABLE "saved_searches" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "filters" JSONB NOT NULL DEFAULT '{}',
    "alerts" BOOLEAN NOT NULL DEFAULT true,
    "new_count" INTEGER NOT NULL DEFAULT 0,
    "last_checked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_notified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "saved_searches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_search_hits" (
    "saved_search_id" UUID NOT NULL,
    "target_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_search_hits_pkey" PRIMARY KEY ("saved_search_id","target_id")
);

-- CreateTable
CREATE TABLE "creator_rates" (
    "id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "deliverable" TEXT NOT NULL,
    "min_paise" BIGINT NOT NULL,
    "max_paise" BIGINT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_rates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_audiences" (
    "creator_id" UUID NOT NULL,
    "female_pct" INTEGER,
    "male_pct" INTEGER,
    "top_age_band" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_audiences_pkey" PRIMARY KEY ("creator_id")
);

-- CreateTable
CREATE TABLE "showcase_opt_outs" (
    "application_id" UUID NOT NULL,
    "side" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "showcase_opt_outs_pkey" PRIMARY KEY ("application_id","side")
);

-- CreateTable
CREATE TABLE "creator_follows" (
    "id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "follower_user_id" UUID NOT NULL,
    "follower_creator_id" UUID,
    "follower_page_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_follows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stories" (
    "id" UUID NOT NULL,
    "creator_id" UUID,
    "page_id" UUID,
    "author_user_id" UUID NOT NULL,
    "media_url" TEXT NOT NULL,
    "media_key" TEXT,
    "media_type" TEXT NOT NULL,
    "duration_ms" INTEGER NOT NULL DEFAULT 5000,
    "caption" TEXT,
    "link_type" TEXT,
    "link_id" UUID,
    "views_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "expired_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),
    "is_test" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "stories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "story_views" (
    "story_id" UUID NOT NULL,
    "viewer_user_id" UUID NOT NULL,
    "viewed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "story_views_pkey" PRIMARY KEY ("story_id","viewer_user_id")
);

-- CreateTable
CREATE TABLE "story_highlights" (
    "id" UUID NOT NULL,
    "creator_id" UUID,
    "page_id" UUID,
    "title" TEXT NOT NULL,
    "cover_url" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "story_highlights_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "story_highlight_items" (
    "highlight_id" UUID NOT NULL,
    "story_id" UUID NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "story_highlight_items_pkey" PRIMARY KEY ("highlight_id","story_id")
);

-- CreateTable
CREATE TABLE "trending_snapshots" (
    "id" UUID NOT NULL,
    "week_start" DATE NOT NULL,
    "kind" TEXT NOT NULL,
    "ref_key" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "meta" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trending_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "conversations_application_id_key" ON "conversations"("application_id");

-- CreateIndex
CREATE INDEX "conversations_brand_id_last_message_at_idx" ON "conversations"("brand_id", "last_message_at");

-- CreateIndex
CREATE INDEX "conversations_creator_id_last_message_at_idx" ON "conversations"("creator_id", "last_message_at");

-- CreateIndex
CREATE INDEX "messages_conversation_id_created_at_idx" ON "messages"("conversation_id", "created_at");

-- CreateIndex
CREATE INDEX "content_drafts_application_id_created_at_idx" ON "content_drafts"("application_id", "created_at");

-- CreateIndex
CREATE INDEX "draft_comments_draft_id_created_at_idx" ON "draft_comments"("draft_id", "created_at");

-- CreateIndex
CREATE INDEX "saved_searches_user_id_created_at_idx" ON "saved_searches"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "saved_searches_alerts_last_checked_at_idx" ON "saved_searches"("alerts", "last_checked_at");

-- CreateIndex
CREATE INDEX "creator_rates_min_paise_idx" ON "creator_rates"("min_paise");

-- CreateIndex
CREATE UNIQUE INDEX "creator_rates_creator_id_deliverable_key" ON "creator_rates"("creator_id", "deliverable");

-- CreateIndex
CREATE INDEX "creator_audiences_top_age_band_idx" ON "creator_audiences"("top_age_band");

-- CreateIndex
CREATE INDEX "creator_follows_follower_creator_id_created_at_idx" ON "creator_follows"("follower_creator_id", "created_at");

-- CreateIndex
CREATE INDEX "creator_follows_follower_page_id_created_at_idx" ON "creator_follows"("follower_page_id", "created_at");

-- CreateIndex
CREATE INDEX "creator_follows_creator_id_created_at_idx" ON "creator_follows"("creator_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "creator_follows_creator_id_follower_creator_id_key" ON "creator_follows"("creator_id", "follower_creator_id");

-- CreateIndex
CREATE UNIQUE INDEX "creator_follows_creator_id_follower_page_id_key" ON "creator_follows"("creator_id", "follower_page_id");

-- CreateIndex
CREATE INDEX "stories_creator_id_expires_at_idx" ON "stories"("creator_id", "expires_at");

-- CreateIndex
CREATE INDEX "stories_page_id_expires_at_idx" ON "stories"("page_id", "expires_at");

-- CreateIndex
CREATE INDEX "stories_expires_at_idx" ON "stories"("expires_at");

-- CreateIndex
CREATE INDEX "story_views_viewer_user_id_idx" ON "story_views"("viewer_user_id");

-- CreateIndex
CREATE INDEX "story_highlights_creator_id_idx" ON "story_highlights"("creator_id");

-- CreateIndex
CREATE INDEX "story_highlights_page_id_idx" ON "story_highlights"("page_id");

-- CreateIndex
CREATE INDEX "trending_snapshots_week_start_kind_rank_idx" ON "trending_snapshots"("week_start", "kind", "rank");

-- CreateIndex
CREATE UNIQUE INDEX "trending_snapshots_week_start_kind_ref_key_key" ON "trending_snapshots"("week_start", "kind", "ref_key");

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_drafts" ADD CONSTRAINT "content_drafts_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "draft_comments" ADD CONSTRAINT "draft_comments_draft_id_fkey" FOREIGN KEY ("draft_id") REFERENCES "content_drafts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_cards" ADD CONSTRAINT "board_cards_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_search_hits" ADD CONSTRAINT "saved_search_hits_saved_search_id_fkey" FOREIGN KEY ("saved_search_id") REFERENCES "saved_searches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_views" ADD CONSTRAINT "story_views_story_id_fkey" FOREIGN KEY ("story_id") REFERENCES "stories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_highlight_items" ADD CONSTRAINT "story_highlight_items_highlight_id_fkey" FOREIGN KEY ("highlight_id") REFERENCES "story_highlights"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_highlight_items" ADD CONSTRAINT "story_highlight_items_story_id_fkey" FOREIGN KEY ("story_id") REFERENCES "stories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
