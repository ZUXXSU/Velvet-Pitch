-- AlterEnum
ALTER TYPE "UploadPurpose" ADD VALUE 'brand_document';

-- CreateTable
CREATE TABLE "audience_quality" (
    "creator_id" UUID NOT NULL,
    "score" INTEGER NOT NULL,
    "band" TEXT NOT NULL,
    "flags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "signals" JSONB NOT NULL DEFAULT '{}',
    "review_status" TEXT NOT NULL DEFAULT 'none',
    "review_note" TEXT,
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMP(3),
    "computed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audience_quality_pkey" PRIMARY KEY ("creator_id")
);

-- CreateTable
CREATE TABLE "escrow_holds" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "campaign_id" UUID NOT NULL,
    "brand_id" UUID NOT NULL,
    "creator_id" UUID NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "released_paise" BIGINT NOT NULL DEFAULT 0,
    "refunded_paise" BIGINT NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'awaiting_funding',
    "payment_order_id" UUID,
    "payout_id" UUID,
    "refund_ref" TEXT,
    "approved_at" TIMESTAMP(3),
    "funded_at" TIMESTAMP(3),
    "auto_release_at" TIMESTAMP(3),
    "released_at" TIMESTAMP(3),
    "idempotency_key" TEXT NOT NULL,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "escrow_holds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "escrow_events" (
    "id" UUID NOT NULL,
    "escrow_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "actor_type" TEXT NOT NULL,
    "actor_id" UUID,
    "note" TEXT,
    "amount_paise" BIGINT,
    "idempotency_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "escrow_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "escrow_disputes" (
    "id" UUID NOT NULL,
    "escrow_id" UUID NOT NULL,
    "raised_by" TEXT NOT NULL,
    "raised_by_id" UUID,
    "reason" TEXT NOT NULL,
    "details" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "resolution" TEXT,
    "creator_share_paise" BIGINT,
    "note" TEXT,
    "resolved_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "escrow_disputes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_verification_requests" (
    "id" UUID NOT NULL,
    "brand_id" UUID NOT NULL,
    "gstin" TEXT NOT NULL,
    "cin" TEXT,
    "legal_name" TEXT,
    "documents" JSONB NOT NULL DEFAULT '[]',
    "checks" JSONB NOT NULL DEFAULT '{}',
    "provider_result" JSONB NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reason" TEXT,
    "submitted_by_id" UUID,
    "reviewed_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMP(3),

    CONSTRAINT "brand_verification_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "audience_quality_review_status_score_idx" ON "audience_quality"("review_status", "score");

-- CreateIndex
CREATE UNIQUE INDEX "escrow_holds_application_id_key" ON "escrow_holds"("application_id");

-- CreateIndex
CREATE UNIQUE INDEX "escrow_holds_payment_order_id_key" ON "escrow_holds"("payment_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "escrow_holds_idempotency_key_key" ON "escrow_holds"("idempotency_key");

-- CreateIndex
CREATE INDEX "escrow_holds_brand_id_status_idx" ON "escrow_holds"("brand_id", "status");

-- CreateIndex
CREATE INDEX "escrow_holds_creator_id_status_idx" ON "escrow_holds"("creator_id", "status");

-- CreateIndex
CREATE INDEX "escrow_holds_campaign_id_idx" ON "escrow_holds"("campaign_id");

-- CreateIndex
CREATE INDEX "escrow_holds_status_auto_release_at_idx" ON "escrow_holds"("status", "auto_release_at");

-- CreateIndex
CREATE UNIQUE INDEX "escrow_events_idempotency_key_key" ON "escrow_events"("idempotency_key");

-- CreateIndex
CREATE INDEX "escrow_events_escrow_id_created_at_idx" ON "escrow_events"("escrow_id", "created_at");

-- CreateIndex
CREATE INDEX "escrow_disputes_status_created_at_idx" ON "escrow_disputes"("status", "created_at");

-- CreateIndex
CREATE INDEX "escrow_disputes_escrow_id_idx" ON "escrow_disputes"("escrow_id");

-- CreateIndex
CREATE INDEX "brand_verification_requests_brand_id_created_at_idx" ON "brand_verification_requests"("brand_id", "created_at");

-- CreateIndex
CREATE INDEX "brand_verification_requests_status_created_at_idx" ON "brand_verification_requests"("status", "created_at");

-- AddForeignKey
ALTER TABLE "escrow_events" ADD CONSTRAINT "escrow_events_escrow_id_fkey" FOREIGN KEY ("escrow_id") REFERENCES "escrow_holds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escrow_disputes" ADD CONSTRAINT "escrow_disputes_escrow_id_fkey" FOREIGN KEY ("escrow_id") REFERENCES "escrow_holds"("id") ON DELETE CASCADE ON UPDATE CASCADE;
