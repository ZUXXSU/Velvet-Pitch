DROP MATERIALIZED VIEW IF EXISTS mv_tag_trending;
DROP MATERIALIZED VIEW IF EXISTS mv_cohort_tag_lift;
DROP MATERIALIZED VIEW IF EXISTS mv_creator_tag_lift;
DROP MATERIALIZED VIEW IF EXISTS mv_post_perf;

CREATE MATERIALIZED VIEW mv_post_perf AS
WITH p AS (
  SELECT m.id,
         m.creator_id,
         m.social_account_id AS account_id,
         m.platform,
         m.media_type,
         m.posted_at,
         m.is_sponsored,
         COALESCE(NULLIF(m.views, 0), m.reach)::numeric AS perf
  FROM media_posts m
  WHERE m.posted_at < now() - interval '7 days'
    AND m.posted_at >= now() - interval '400 days'
    AND m.creator_id IS NOT NULL
    AND m.social_account_id IS NOT NULL
    AND COALESCE(NULLIF(m.views, 0), m.reach) IS NOT NULL
)
SELECT p.id,
       p.creator_id,
       p.account_id,
       p.platform,
       p.media_type,
       p.posted_at,
       p.is_sponsored,
       p.perf,
       b.base,
       ln(GREATEST(p.perf, 1) / GREATEST(b.base, 1)::numeric) AS y
FROM p
CROSS JOIN LATERAL (
  SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY q.perf) AS base
  FROM p q
  WHERE q.creator_id = p.creator_id
    AND q.media_type = p.media_type
    AND q.posted_at BETWEEN p.posted_at - interval '120 days' AND p.posted_at
) b
WITH DATA;

CREATE UNIQUE INDEX mv_post_perf_id_uq ON mv_post_perf (id);
CREATE INDEX mv_post_perf_creator_idx ON mv_post_perf (creator_id);

CREATE MATERIALIZED VIEW mv_creator_tag_lift AS
SELECT pp.creator_id,
       h.tag,
       count(*)::int                                              AS n,
       avg(pp.perf)::numeric                                      AS avg_views,
       avg(pp.y)::numeric                                         AS mean_y,
       (count(*) * avg(pp.y) / (count(*) + 5))::numeric           AS lift_shrunk,
       (COALESCE(stddev_samp(pp.y), 1) / sqrt(count(*) + 5))::numeric AS se,
       (count(*) * avg(pp.y) / (count(*) + 5)
         - COALESCE(stddev_samp(pp.y), 1) / sqrt(count(*) + 5))::numeric AS lower_bound,
       (count(*) < 8)                                             AS low_evidence,
       max(pp.posted_at)                                          AS last_used_at
FROM mv_post_perf pp
JOIN media_hashtags h ON h.media_post_id = pp.id
GROUP BY pp.creator_id, h.tag
HAVING count(*) >= 3
WITH DATA;

CREATE UNIQUE INDEX mv_creator_tag_lift_uq ON mv_creator_tag_lift (creator_id, tag);
CREATE INDEX mv_creator_tag_lift_rank_idx ON mv_creator_tag_lift (creator_id, lower_bound DESC);

CREATE MATERIALIZED VIEW mv_cohort_tag_lift AS
WITH base AS (
  SELECT pp.id,
         pp.creator_id,
         pp.perf,
         pp.y,
         h.tag,
         COALESCE(sa.cohort_category, '*') AS category,
         COALESCE(sa.cohort_tier, '*')     AS tier,
         COALESCE(sa.cohort_language, '*') AS language
  FROM mv_post_perf pp
  JOIN media_hashtags h  ON h.media_post_id = pp.id
  JOIN social_accounts sa ON sa.id = pp.account_id
),
levels AS (
  SELECT 'ctl'::text AS level, category, tier, language, creator_id, perf, y, tag FROM base
  UNION ALL
  SELECT 'ct', category, tier, '*', creator_id, perf, y, tag FROM base
  UNION ALL
  SELECT 'c', category, '*', '*', creator_id, perf, y, tag FROM base
),
cohort_sizes AS (
  SELECT 'ctl'::text AS level, COALESCE(cohort_category, '*') AS category, COALESCE(cohort_tier, '*') AS tier,
         COALESCE(cohort_language, '*') AS language, count(DISTINCT creator_id) AS size
  FROM social_accounts WHERE status <> 'disconnected' GROUP BY 2, 3, 4
  UNION ALL
  SELECT 'ct', COALESCE(cohort_category, '*'), COALESCE(cohort_tier, '*'), '*', count(DISTINCT creator_id)
  FROM social_accounts WHERE status <> 'disconnected' GROUP BY 2, 3, 4
  UNION ALL
  SELECT 'c', COALESCE(cohort_category, '*'), '*', '*', count(DISTINCT creator_id)
  FROM social_accounts WHERE status <> 'disconnected' GROUP BY 2, 3, 4
)
SELECT l.level,
       l.category,
       l.tier,
       l.language,
       l.tag,
       count(DISTINCT l.creator_id)::int                      AS creators,
       count(*)::int                                          AS posts,
       avg(l.perf)::numeric                                   AS avg_views,
       avg(l.y)::numeric                                      AS mean_y,
       (count(*) * avg(l.y) / (count(*) + 5))::numeric        AS lift_shrunk,
       (count(DISTINCT l.creator_id)::numeric / GREATEST(max(cs.size), 1)) AS adoption
FROM levels l
LEFT JOIN cohort_sizes cs
  ON cs.level = l.level AND cs.category = l.category AND cs.tier = l.tier AND cs.language = l.language
GROUP BY l.level, l.category, l.tier, l.language, l.tag
HAVING count(DISTINCT l.creator_id) >= 5 AND count(*) >= 20
WITH DATA;

CREATE UNIQUE INDEX mv_cohort_tag_lift_uq ON mv_cohort_tag_lift (level, category, tier, language, tag);
CREATE INDEX mv_cohort_tag_lift_rank_idx ON mv_cohort_tag_lift (level, category, tier, language, lift_shrunk DESC);

CREATE MATERIALIZED VIEW mv_tag_trending AS
WITH tagged AS (
  SELECT h.tag,
         COALESCE(sa.cohort_category, '*') AS category,
         mp.id,
         COALESCE(NULLIF(mp.views, 0), mp.reach) AS perf,
         floor(extract(epoch FROM (now() - mp.posted_at)) / 604800)::int AS k
  FROM media_hashtags h
  JOIN media_posts mp     ON mp.id = h.media_post_id
  JOIN social_accounts sa ON sa.id = mp.social_account_id
  WHERE mp.posted_at > now() - interval '63 days'
    AND mp.posted_at <= now()
),
scoped AS (
  SELECT tag, category, id, perf, k FROM tagged
  UNION ALL
  SELECT tag, '*', id, perf, k FROM tagged WHERE category <> '*'
),
buckets AS (
  SELECT tag, category, k, count(DISTINCT id)::int AS u, avg(perf)::numeric AS avg_perf
  FROM scoped GROUP BY tag, category, k
),
grid AS (
  SELECT t.tag, t.category, g.k, COALESCE(b.u, 0) AS u, b.avg_perf
  FROM (SELECT DISTINCT tag, category FROM buckets) t
  CROSS JOIN generate_series(0, 8) AS g(k)
  LEFT JOIN buckets b ON b.tag = t.tag AND b.category = t.category AND b.k = g.k
),
series AS (
  SELECT tag, category, k, u, avg_perf,
         lead(u) OVER (PARTITION BY tag, category ORDER BY k) AS u_prev
  FROM grid
),
growth AS (
  SELECT tag, category, k, u, u_prev, avg_perf,
         (u - u_prev)::numeric / (u_prev + 5) AS g
  FROM series WHERE u_prev IS NOT NULL
),
agg AS (
  SELECT tag,
         category,
         max(u)        FILTER (WHERE k = 0) AS uses_7d,
         max(u_prev)   FILTER (WHERE k = 0) AS uses_prev_7d,
         max(g)        FILTER (WHERE k = 0) AS growth,
         max(avg_perf) FILTER (WHERE k = 0) AS avg_views_7d,
         avg(g)        FILTER (WHERE k BETWEEN 1 AND 7) AS hist_mean,
         stddev_samp(g) FILTER (WHERE k BETWEEN 1 AND 7) AS hist_sd
  FROM growth GROUP BY tag, category
)
SELECT tag,
       category,
       'IN'::text AS region,
       uses_7d,
       uses_prev_7d,
       growth,
       avg_views_7d,
       ((growth - COALESCE(hist_mean, 0)) / GREATEST(COALESCE(hist_sd, 0), 0.1))::numeric AS trend_z
FROM agg
WHERE uses_7d >= 10
WITH DATA;

CREATE UNIQUE INDEX mv_tag_trending_uq ON mv_tag_trending (category, tag);
CREATE INDEX mv_tag_trending_rank_idx ON mv_tag_trending (category, trend_z DESC);
