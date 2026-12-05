-- CreateTable
CREATE TABLE "campaign_templates" (
    "id" UUID NOT NULL,
    "brand_id" UUID,
    "starter_key" TEXT,
    "category_key" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "brief" JSONB NOT NULL,
    "usage_count" INTEGER NOT NULL DEFAULT 0,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "campaign_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_agency_grants" (
    "id" UUID NOT NULL,
    "brand_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "user_id" UUID,
    "agency_name" TEXT NOT NULL,
    "permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "invited_by_id" UUID,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "brand_agency_grants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "campaign_templates_starter_key_key" ON "campaign_templates"("starter_key");

-- CreateIndex
CREATE INDEX "campaign_templates_brand_id_deleted_at_idx" ON "campaign_templates"("brand_id", "deleted_at");

-- CreateIndex
CREATE INDEX "campaign_templates_category_key_idx" ON "campaign_templates"("category_key");

-- CreateIndex
CREATE INDEX "brand_agency_grants_user_id_idx" ON "brand_agency_grants"("user_id");

-- CreateIndex
CREATE INDEX "brand_agency_grants_email_idx" ON "brand_agency_grants"("email");

-- CreateIndex
CREATE UNIQUE INDEX "brand_agency_grants_brand_id_email_key" ON "brand_agency_grants"("brand_id", "email");
