-- CreateEnum
CREATE TYPE "PageKind" AS ENUM ('master', 'branch', 'independent');

-- CreateEnum
CREATE TYPE "PageStatus" AS ENUM ('active', 'suspended', 'terminated');

-- CreateEnum
CREATE TYPE "BranchRequestStatus" AS ENUM ('pending', 'approved', 'rejected');

-- AlterEnum
ALTER TYPE "PageRole" ADD VALUE 'analyst';

-- AlterTable
ALTER TABLE "brand_pages" ADD COLUMN     "kind" "PageKind" NOT NULL DEFAULT 'independent',
ADD COLUMN     "name_key" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "parent_page_id" UUID,
ADD COLUMN     "status" "PageStatus" NOT NULL DEFAULT 'active';

-- AlterTable
ALTER TABLE "brands" ADD COLUMN     "terminated_at" TIMESTAMP(3),
ADD COLUMN     "tier" TEXT;

-- AlterTable
ALTER TABLE "creators" ADD COLUMN     "badge_tier" TEXT,
ADD COLUMN     "terminated_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "report_credibility" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
ADD COLUMN     "terminated_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "branch_requests" (
    "id" UUID NOT NULL,
    "page_id" UUID NOT NULL,
    "master_page_id" UUID NOT NULL,
    "brand_id" UUID NOT NULL,
    "message" TEXT,
    "status" "BranchRequestStatus" NOT NULL DEFAULT 'pending',
    "decided_by_type" TEXT,
    "decided_by_id" UUID,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMP(3),

    CONSTRAINT "branch_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enforcement_actions" (
    "id" UUID NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" UUID NOT NULL,
    "target_name" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "requires_second_approval" BOOLEAN NOT NULL DEFAULT false,
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "appealable" BOOLEAN NOT NULL DEFAULT true,
    "appeal_text" TEXT,
    "appeal_status" TEXT,
    "appeal_reason" TEXT,
    "appeal_at" TIMESTAMP(3),
    "appeal_decided_at" TIMESTAMP(3),
    "cascade" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "applied_at" TIMESTAMP(3),

    CONSTRAINT "enforcement_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" UUID NOT NULL,
    "reporter_id" UUID NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "details" TEXT,
    "evidence_urls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "credible" BOOLEAN NOT NULL DEFAULT true,
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "status" TEXT NOT NULL DEFAULT 'open',
    "outcome" TEXT,
    "note" TEXT,
    "assignee_id" UUID,
    "resolved_by_id" UUID,
    "due_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reviews" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "direction" TEXT NOT NULL,
    "reviewer_user_id" UUID NOT NULL,
    "brand_id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "scores" JSONB NOT NULL,
    "overall" DOUBLE PRECISION NOT NULL,
    "weight" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "text" TEXT,
    "reply_text" TEXT,
    "reply_at" TIMESTAMP(3),
    "revealed_at" TIMESTAMP(3),
    "hidden_at" TIMESTAMP(3),
    "removed_at" TIMESTAMP(3),
    "removed_reason" TEXT,
    "flagged" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_candidates" (
    "id" UUID NOT NULL,
    "subject_type" TEXT NOT NULL,
    "subject_id" UUID NOT NULL,
    "tier" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "snapshot" JSONB NOT NULL,
    "decided_by_id" UUID,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMP(3),

    CONSTRAINT "verification_candidates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "branch_requests_master_page_id_status_idx" ON "branch_requests"("master_page_id", "status");

-- CreateIndex
CREATE INDEX "branch_requests_brand_id_created_at_idx" ON "branch_requests"("brand_id", "created_at");

-- CreateIndex
CREATE INDEX "branch_requests_status_created_at_idx" ON "branch_requests"("status", "created_at");

-- CreateIndex
CREATE INDEX "enforcement_actions_target_type_target_id_idx" ON "enforcement_actions"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "enforcement_actions_status_created_at_idx" ON "enforcement_actions"("status", "created_at");

-- CreateIndex
CREATE INDEX "reports_status_priority_due_at_idx" ON "reports"("status", "priority", "due_at");

-- CreateIndex
CREATE INDEX "reports_target_type_target_id_status_idx" ON "reports"("target_type", "target_id", "status");

-- CreateIndex
CREATE INDEX "reports_reporter_id_created_at_idx" ON "reports"("reporter_id", "created_at");

-- CreateIndex
CREATE INDEX "reviews_brand_id_direction_revealed_at_idx" ON "reviews"("brand_id", "direction", "revealed_at");

-- CreateIndex
CREATE INDEX "reviews_creator_id_direction_revealed_at_idx" ON "reviews"("creator_id", "direction", "revealed_at");

-- CreateIndex
CREATE INDEX "reviews_revealed_at_created_at_idx" ON "reviews"("revealed_at", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_application_id_direction_key" ON "reviews"("application_id", "direction");

-- CreateIndex
CREATE INDEX "verification_candidates_status_created_at_idx" ON "verification_candidates"("status", "created_at");

-- CreateIndex
CREATE INDEX "verification_candidates_subject_type_subject_id_status_idx" ON "verification_candidates"("subject_type", "subject_id", "status");

-- CreateIndex
CREATE INDEX "brand_pages_name_key_idx" ON "brand_pages"("name_key");

-- CreateIndex
CREATE INDEX "brand_pages_parent_page_id_status_idx" ON "brand_pages"("parent_page_id", "status");

-- AddForeignKey
ALTER TABLE "brand_pages" ADD CONSTRAINT "brand_pages_parent_page_id_fkey" FOREIGN KEY ("parent_page_id") REFERENCES "brand_pages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_requests" ADD CONSTRAINT "branch_requests_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "brand_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_requests" ADD CONSTRAINT "branch_requests_master_page_id_fkey" FOREIGN KEY ("master_page_id") REFERENCES "brand_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_requests" ADD CONSTRAINT "branch_requests_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

UPDATE "brand_pages" SET "name_key" = regexp_replace(lower("name"), '\s+', '', 'g');
