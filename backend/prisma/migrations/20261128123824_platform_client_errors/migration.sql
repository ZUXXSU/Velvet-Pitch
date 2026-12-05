-- CreateTable
CREATE TABLE "client_errors" (
    "id" UUID NOT NULL,
    "platform" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "stack" TEXT,
    "url" TEXT,
    "release" TEXT,
    "fingerprint" TEXT NOT NULL,
    "user_id" UUID,
    "context" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "client_errors_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "client_errors_created_at_idx" ON "client_errors"("created_at");

-- CreateIndex
CREATE INDEX "client_errors_platform_created_at_idx" ON "client_errors"("platform", "created_at");

-- CreateIndex
CREATE INDEX "client_errors_fingerprint_idx" ON "client_errors"("fingerprint");
