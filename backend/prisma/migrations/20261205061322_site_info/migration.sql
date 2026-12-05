-- CreateTable
CREATE TABLE "site_info" (
    "key" TEXT NOT NULL DEFAULT 'default',
    "data" JSONB NOT NULL DEFAULT '{}',
    "updated_by_id" UUID,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "site_info_pkey" PRIMARY KEY ("key")
);
