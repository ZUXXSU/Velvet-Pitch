export const FEED_SCORE_SQL = `
  UPDATE "campaigns" c SET "feed_score" = round((
      CASE b."tier" WHEN 'top_brand' THEN 30 WHEN 'trusted' THEN 20 WHEN 'verified' THEN 10 ELSE 0 END
    + CASE WHEN b."verified" THEN 5 ELSE 0 END
    + CASE WHEN c."cover_url" IS NOT NULL THEN 15 ELSE 0 END
    + 40 * exp(-GREATEST(0, EXTRACT(EPOCH FROM (now() - COALESCE(c."published_at", c."created_at"))) / 86400.0) / 14.0)
    - CASE WHEN c."is_test" OR b."is_test" THEN 1000 ELSE 0 END
  )::numeric, 4)
  FROM "brands" b
  WHERE b."id" = c."brand_id" AND c."status" = 'live'`;

export const FEED_SCORE_PAGE_SQL = `
  UPDATE "campaigns" c SET "feed_score" = c."feed_score" + 5
  FROM "brand_pages" p WHERE p."id" = c."page_id" AND p."verified" AND c."status" = 'live'`;
