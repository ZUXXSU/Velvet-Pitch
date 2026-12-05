ALTER TYPE "CreditReason" ADD VALUE IF NOT EXISTS 'purchase';

ALTER TABLE "credit_wallets" ADD COLUMN "purchased_balance" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "credit_packs" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "gems_price" INTEGER NOT NULL,
    "price_paise" INTEGER NOT NULL,
    "apple_product_id" TEXT,
    "google_product_id" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "credit_packs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "credit_packs_key_key" ON "credit_packs"("key");
