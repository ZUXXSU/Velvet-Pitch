-- AlterTable
ALTER TABLE "brand_pages" ADD COLUMN     "is_test" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "brands" ADD COLUMN     "is_test" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "campaigns" ADD COLUMN     "feed_score" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "is_test" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "creators" ADD COLUMN     "is_test" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "campaigns_status_feed_score_idx" ON "campaigns"("status", "feed_score");

UPDATE "brands" b SET "is_test" = true
WHERE b."name" ~* '^(e2e|api test|test brand)\b' OR b."name" ~ '^Brand [A-Z0-9]( |$)' OR b."category_key" LIKE 'test\_cat\_%'
   OR EXISTS (SELECT 1 FROM "brand_members" m JOIN "users" u ON u."id" = m."user_id" WHERE m."brand_id" = b."id" AND m."role" = 'owner' AND (u."email" ~* '@(velvet-test|velvet-canary|brand)\.test$'));

UPDATE "creators" c SET "is_test" = true
WHERE c."name" ~* '^(e2e|api test|api signup|creator [a-z0-9]( |$))' OR c."category_key" LIKE 'test\_cat\_%'
   OR EXISTS (SELECT 1 FROM "users" u WHERE u."id" = c."user_id" AND u."email" ~* '@(velvet-test|velvet-canary)\.test$');

UPDATE "brand_pages" p SET "is_test" = true
WHERE p."name" ~* '^(e2e|api test)' OR p."slug" LIKE 'api-test-%' OR p."slug" LIKE 'page-%' OR p."category_key" LIKE 'test\_cat\_%'
   OR NOT EXISTS (SELECT 1 FROM "brand_page_accounts" a JOIN "brands" b ON b."id" = a."brand_id" WHERE a."page_id" = p."id" AND b."is_test" = false) AND EXISTS (SELECT 1 FROM "brand_page_accounts" a WHERE a."page_id" = p."id");

UPDATE "campaigns" c SET "is_test" = true
WHERE c."title" ~* '^(e2e|api test|campaign [a-z0-9]( |$))'
   OR EXISTS (SELECT 1 FROM "brands" b WHERE b."id" = c."brand_id" AND b."is_test")
   OR EXISTS (SELECT 1 FROM "brand_pages" p WHERE p."id" = c."page_id" AND p."is_test");

UPDATE "brands" SET "logo_url" = NULL WHERE "logo_url" LIKE '%ui-avatars.com%';
UPDATE "brand_pages" SET "logo_url" = NULL WHERE "logo_url" LIKE '%ui-avatars.com%';
UPDATE "creators" SET "avatar_url" = NULL WHERE "avatar_url" LIKE '%ui-avatars.com%';
UPDATE "users" SET "avatar_url" = NULL WHERE "avatar_url" LIKE '%ui-avatars.com%';
