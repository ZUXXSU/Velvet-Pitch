-- CreateEnum
CREATE TYPE "PageRole" AS ENUM ('owner', 'editor');

-- AlterTable
ALTER TABLE "auth_sessions" ADD COLUMN     "active_brand_id" UUID;

-- AlterTable
ALTER TABLE "campaigns" ADD COLUMN     "page_id" UUID;

-- CreateTable
CREATE TABLE "brand_pages" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category_key" TEXT NOT NULL,
    "bio" TEXT,
    "website" TEXT,
    "logo_url" TEXT,
    "logo_key" TEXT,
    "cover_url" TEXT,
    "cover_key" TEXT,
    "socials" JSONB NOT NULL DEFAULT '{}',
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "followers_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "brand_pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_page_accounts" (
    "page_id" UUID NOT NULL,
    "brand_id" UUID NOT NULL,
    "role" "PageRole" NOT NULL,
    "added_by_id" UUID,
    "added_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_page_accounts_pkey" PRIMARY KEY ("page_id","brand_id")
);

-- CreateTable
CREATE TABLE "page_follows" (
    "page_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_follows_pkey" PRIMARY KEY ("page_id","user_id")
);

-- CreateTable
CREATE TABLE "saved_campaigns" (
    "user_id" UUID NOT NULL,
    "campaign_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_campaigns_pkey" PRIMARY KEY ("user_id","campaign_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "brand_pages_slug_key" ON "brand_pages"("slug");

-- CreateIndex
CREATE INDEX "brand_pages_category_key_idx" ON "brand_pages"("category_key");

-- CreateIndex
CREATE INDEX "brand_pages_name_idx" ON "brand_pages"("name");

-- CreateIndex
CREATE INDEX "brand_page_accounts_brand_id_idx" ON "brand_page_accounts"("brand_id");

-- CreateIndex
CREATE INDEX "page_follows_user_id_created_at_idx" ON "page_follows"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "saved_campaigns_user_id_created_at_idx" ON "saved_campaigns"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "campaigns_page_id_status_idx" ON "campaigns"("page_id", "status");

-- AddForeignKey
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "brand_pages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_pages" ADD CONSTRAINT "brand_pages_category_key_fkey" FOREIGN KEY ("category_key") REFERENCES "categories"("key") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_page_accounts" ADD CONSTRAINT "brand_page_accounts_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "brand_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_page_accounts" ADD CONSTRAINT "brand_page_accounts_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_follows" ADD CONSTRAINT "page_follows_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "brand_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_follows" ADD CONSTRAINT "page_follows_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_campaigns" ADD CONSTRAINT "saved_campaigns_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_campaigns" ADD CONSTRAINT "saved_campaigns_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TEMP TABLE "_page_backfill" AS
SELECT b."id" AS brand_id, gen_random_uuid() AS page_id, b."name", b."category_key", b."about", b."website", b."logo_url", b."logo_key", b."cover_url", b."cover_key", b."verified",
  COALESCE(NULLIF(trim(both '-' from regexp_replace(lower(b."name"), '[^a-z0-9]+', '-', 'g')), ''), 'brand') AS base_slug,
  row_number() OVER (PARTITION BY COALESCE(NULLIF(trim(both '-' from regexp_replace(lower(b."name"), '[^a-z0-9]+', '-', 'g')), ''), 'brand') ORDER BY b."created_at", b."id") AS rn
FROM "brands" b WHERE b."deleted_at" IS NULL;

INSERT INTO "brand_pages" ("id", "slug", "name", "category_key", "bio", "website", "logo_url", "logo_key", "cover_url", "cover_key", "verified", "updated_at")
SELECT page_id, CASE WHEN rn = 1 THEN base_slug ELSE base_slug || '-' || rn END, "name", "category_key", "about", "website", "logo_url", "logo_key", "cover_url", "cover_key", "verified", CURRENT_TIMESTAMP
FROM "_page_backfill";

INSERT INTO "brand_page_accounts" ("page_id", "brand_id", "role") SELECT page_id, brand_id, 'owner' FROM "_page_backfill";

UPDATE "campaigns" c SET "page_id" = p.page_id FROM "_page_backfill" p WHERE c."brand_id" = p.brand_id AND c."page_id" IS NULL;

DROP TABLE "_page_backfill";
