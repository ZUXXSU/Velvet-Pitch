UPDATE "brands" SET "is_test" = true WHERE "name" ~* '^(e2e|api test|test brand)\y';
UPDATE "creators" SET "is_test" = true WHERE "name" ~* '^(e2e|api test|api signup)\y';
UPDATE "brand_pages" p SET "is_test" = true
WHERE p."name" ~* '^(e2e|api test)\y'
   OR (EXISTS (SELECT 1 FROM "brand_page_accounts" a WHERE a."page_id" = p."id")
       AND NOT EXISTS (SELECT 1 FROM "brand_page_accounts" a JOIN "brands" b ON b."id" = a."brand_id" WHERE a."page_id" = p."id" AND b."is_test" = false));
UPDATE "campaigns" c SET "is_test" = true
WHERE c."title" ~* '^(e2e|api test)\y'
   OR EXISTS (SELECT 1 FROM "brands" b WHERE b."id" = c."brand_id" AND b."is_test")
   OR EXISTS (SELECT 1 FROM "brand_pages" p WHERE p."id" = c."page_id" AND p."is_test");
