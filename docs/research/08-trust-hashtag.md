> Historical note (written before the Velvet Pitch rename/test phase) — see [../STATUS.md](../STATUS.md).

# 08 — Creator Trust Score, Hashtag Intelligence, Tier Benchmarks (India 2025-26)

Research date: 2026-11-24. Spec items: (a) trust score / authenticity, (b) hashtag intelligence, (c) tiers + ER benchmarks.

## 1. How the industry does it (what's public)

| Vendor | Method (public) | Signals |
|---|---|---|
| HypeAuditor AQS (1-100) | 15 metrics in 4 groups; ML. Bands: <25 low, 25-39 could improve, 40-59 average, 60+ good/excellent | (1) ER vs peers, (2) Quality audience % = real people + influencers (excludes mass followers & suspicious), (3) follower AND following growth anomalies, (4) comment authenticity = % recent comments not from pod accounts |
| Modash | Samples followers, network-graph classification into real / mass followers / influencers / suspicious / bots. Fake % = suspicious+bots. Credibility = 1 - fake%. Aim fake < 25%, avoid > 50% | Profile completeness, posts count, account age, following ratio, growth spikes |
| Phyllo | Vendor essay: all fake-follower % are unverifiable estimates; connected (first-party) creator data beats scraping | ER vs follower size, growth spikes w/o content event, follower profile quality, following ratio, comment genericness, geo vs language mismatch, account age vs size |
| IGAudit / Social Blade / Upfluence / Influencity | No published methodology. Social Blade = daily follower snapshots + charts (spike visual); IGAudit = sampled follower ratio | — |

HypeAuditor India study (data Jan-Feb 2020, still the most-cited): >68% of Indian creators showed some inflation; growth anomalies in >59% of 5K-20K accounts; >30% bought followers; >20% follow/unfollow; ~1/3 have inauthentic comments; 9.54% of 5K-20K use pods. -> Indian fraud base rate is HIGH; default to "review" not "reject".

Key constraint for Velvet Pitch: we will NOT have follower lists (Graph API doesn't expose them). So follower-sample classification (Modash/HypeAuditor core) is impossible. Our advantage = first-party insights (reach, views, saves, shares, demographics, daily follower_count) which scrapers lack. Reach/views/saves/shares are much harder to fake than likes.

## 2. Academic approaches
- Akyon & Kalfaoglu 2019, "Instagram Fake and Automated Account Detection" (arXiv:1910.03090): account-level features (media count, follower/following, bio length, has pic, username digits ratio, etc.); 86%/96% accuracy; first public IG datasets. Useful features for commenter-level bot heuristics.
- Singh et al. 2023 (arXiv:2311.12336): 17 features (metadata, media, engagement, tags, media similarity), 5 supervised models.
- MDPI Electronics 2024 13(8):1571 (scam profile detection: DT/LR/SVM/RF/XGBoost/NN) and MDPI Computers 2024 13(11):296 (fake IG accounts, small dataset) — gradient boosting typically best, but need labels.
- Sen et al., "The Pod People" WWW 2020 (doi 10.1145/3366423.3380256): 1.8M posts, 400+ pods; classifiers AUC 0.91/0.94 using comment style + interaction timing (pod comments arrive in bursts shortly after posting, generic text, same commenter set across posts). Rate limits don't stop pods (real humans).
- Cresci et al. 2015 (arXiv:1509.04098): commercial fake-follower checkers were opaque and unvalidated -> argues for explainable, auditable rules.
- EPJ Data Science 2024: unsupervised detection of coordinated follower campaigns (temporal bursts).

Cold-start recommendation: Phase 1 = explainable weighted rules on robust z-scores (median/MAD vs tier peers) + Isolation Forest only as a secondary "anomaly flag" (not in score). Phase 2 (after ~6-12 months, admin review outcomes + disputes as labels) = monotonic-constrained gradient boosting (LightGBM/XGBoost monotone_constraints) + SHAP for explanations; keep rule score as fallback.

## 3. Proposed Trust Score (0-100)

TrustScore = round( 0.65 * Authenticity + 0.35 * Reliability ) * FreshnessFactor, then caps.
(For creators with 0 completed campaigns: Reliability = Bayesian prior 70 with weight k=3 campaigns; see below.)

### 3a. Authenticity (0-100) = weighted sum of sub-scores, each 0-100
| # | Component | Weight | Signal / computation | Data |
|---|---|---|---|---|
| A1 | Reach authenticity | 0.20 | median(reach/followers) over last 12 posts (Reels: views/followers) vs tier peer median; score = clamp(50 + 25*z_robust) | media insights reach/views |
| A2 | Engagement-rate fit | 0.15 | ER_reach = (likes+comments+saves+shares)/reach; penalise both too LOW (<P10 tier) and implausibly HIGH (>P99) | media insights |
| A3 | Engagement composition | 0.15 | saves+shares share of interactions; likes/comments ratio within tier band (typ. 20-100 likes per comment); like-only engagement w/ low saves/shares is suspicious | media insights |
| A4 | Follower growth integrity | 0.20 | daily follower snapshots; spike = day delta > median + 6*MAD (28-day rolling) AND no post with reach > 3x baseline in prior 48h; also step-up then flat; drop events (purge) | daily snapshot of followers_count + IG `follower_count` insight |
| A5 | Audience geo/age fit | 0.15 | share audience in India (or creator's declared market); penalise if top country unrelated to content language (e.g. >25% from known bot-farm countries not matching language); age 13-17 excess | follower_demographics (needs >=100 followers) |
| A6 | Comment authenticity | 0.15 | % comments that are generic/emoji-only/duplicate across posts, burst within first 10 min from recurring commenter set (pod signature), commenter repeat ratio; multilingual (Hinglish) aware | comments text + timestamp + username |

Robust z: z = (x - median_peer) / (1.4826*MAD_peer), peer = same platform+tier(+category when n>=50). Map score = clamp(0,100, 50 + 20*z) for "higher is better" signals; two-sided signals use 100 - 20*max(0,|z|-1).

### 3b. Reliability (platform behaviour, 0-100)
R = 0.35*OnTimeRate + 0.25*CompletionRate + 0.20*BrandRating(1-5 -> 0-100) + 0.20*(100 - DisputePenalty)
DisputePenalty = 25 per upheld dispute/metric discrepancy (verified screenshot vs API mismatch) in last 12 months, cap 100.
Shrink with Bayes: R_shrunk = (n*R + k*70)/(n+k), n = completed campaigns, k = 3.

### 3c. Freshness & caps
- FreshnessFactor: 1.0 if insights < 7 days old; linear to 0.85 at 30 days; >30 days -> show "stale" badge, score frozen.
- Confidence = min(1, posts_analyzed/12) * min(1, snapshot_days/30); display "Low confidence" if < 0.5.
- Hard caps (explainable red flags): upheld fraud finding -> max 30; A4 spike unexplained >= 2 in 90 days -> max 55; token revoked/insights missing -> score null ("Unverified").
- Bands: 80-100 Excellent, 65-79 Good, 50-64 Average (review), <50 High risk (admin review before campaigns). Never auto-reject.

### 3d. Anomaly detection on time series (nightly BullMQ job)
1. 02:00 IST: snapshot followers_count, follows_count, media_count per connected account (Instagram + YouTube subscriberCount) -> creator_metric_snapshot.
2. Refresh last 25 media insights (posts < 60 days old daily; older weekly). IG media `views` replaced impressions in 2025.
3. Compute delta series; flag spike (MAD rule), step changes (CUSUM), unfollow waves; optional Isolation Forest over [delta%, ER, reach ratio, comment dup%] as "anomaly" flag only.
4. Recompute peer medians per tier (materialized view), then component scores, store creator_trust_score row (versioned, with components JSONB + reasons[]).
5. Recompute only for changed creators + full weekly rebuild.

### 3e. Explainability to admins
Store per-run: components {score, weight, raw value, peer median, z}, reasons[] e.g. "Follower spike +4,120 on 2026-10-03 with no post above baseline reach", model_version, data_as_of. Admin UI: waterfall chart of contributions, timeline of follower snapshots with flagged points, override with reason (audit log).

### 3f. Anti-gaming
- Prefer metrics hard to fake: reach, views, saves, shares, demographics (first-party) over likes/followers.
- Two-sided ER (too-high also suspicious); medians not means; use last-N posts including non-sponsored.
- Weights/thresholds not public to creators; show only band + top 2 improvement hints.
- Score changes rate-limited (max ±10/day) to stop yo-yo manipulation; hysteresis for band changes.
- Cross-check campaign-delivered metrics vs API (discrepancy -> dispute penalty).
- Detect pods via commenter overlap graph (Jaccard of commenter sets across creators > 0.3 within 10-min windows).

## 4. Hashtag Intelligence

Data: IG media `caption` (own media, via creator token) -> regex `#[\p{L}\p{N}_]+` (lowercase, NFC normalise, keep Devanagari etc). YouTube: `snippet.tags` + `#` in title/description.
Limits: Hashtag Search (`ig_hashtag_search`, `/top_media`, `/recent_media`) = 30 unique hashtags per IG account per rolling 7 days, needs Instagram Public Content Access app review; top/recent_media max 50/page, no Stories, no emoji. -> Competitor intel must come mainly from OUR connected creators' captions (platform-collected), not hashtag search; use the 30/week budget (per connected business account; rotate across a pool of brand/house accounts if ToS allows) only for top-candidate trend checks.

### Lift algorithm (per creator)
1. Performance per post: perf = views (Reels) or reach / creator_baseline, baseline = rolling median of last 30 posts of same media_type. Use log: y = ln(perf).
2. For each hashtag h used by creator, with n_h posts: mean_h = avg(y over posts with h).
3. Empirical Bayes shrinkage toward 0 (no lift): lift_h = (n_h * mean_h) / (n_h + k), k = sigma²_noise / tau² (start k=5). Equivalently posterior mean under normal-normal.
4. Report exp(lift_h) - 1 as % lift; require n_h >= 3 to display, flag "low evidence" if n_h < 8. Rank by lower bound: lift_h - 1.0*SE, SE = sigma/sqrt(n_h+k).
5. Control confounders (Phase 2): OLS/ridge y ~ hashtag dummies + media_type + weekday + hour + post-age bucket; ridge = shrinkage.

### Competitor / cohort hashtags
Cohort = creators with same primary category + tier + language (fallback: drop language, then tier). For tag h in cohort: creators_using >= 5, posts >= 20; cohort_lift_h = shrunk mean of y across cohort posts; also "adoption" = creators_using/cohort_size. Recommend tags with high cohort_lift and that the creator hasn't used.
Trending: weekly usage count u_w and median perf; growth = (u_w - u_{w-1})/(u_{w-1}+5) (smoothed); trend score = z-score of growth vs tag's 8-week history, require u_w >= 10.
Optional: pgvector embeddings of tag strings (multilingual model) -> cluster synonyms (#skincare/#skincareindia/#skincareroutine), aggregate lift at cluster level for sparse tags.

### Schema + pseudo-SQL
```sql
CREATE TABLE media_post (id uuid PK, creator_id uuid, platform text, ext_id text UNIQUE, media_type text,
  posted_at timestamptz, caption text, is_sponsored bool);
CREATE TABLE media_metric_snapshot (media_id uuid, captured_at timestamptz, reach int, views int, likes int,
  comments int, saves int, shares int, PRIMARY KEY(media_id, captured_at));
CREATE TABLE media_hashtag (media_id uuid, tag text, PRIMARY KEY(media_id, tag));  -- extracted at ingest
CREATE INDEX ON media_hashtag(tag);
CREATE TABLE creator_metric_snapshot (creator_id uuid, platform text, day date, followers int, follows int,
  media_count int, PRIMARY KEY(creator_id, platform, day));
CREATE TABLE creator_trust_score (creator_id uuid, computed_at timestamptz, score int, authenticity int,
  reliability int, confidence numeric, components jsonb, reasons jsonb, model_version text);

CREATE MATERIALIZED VIEW mv_post_perf AS
WITH latest AS (SELECT DISTINCT ON (media_id) * FROM media_metric_snapshot
                WHERE captured_at <= now() ORDER BY media_id, captured_at DESC),
p AS (SELECT m.id, m.creator_id, m.media_type, m.posted_at, COALESCE(l.views, l.reach) AS perf
      FROM media_post m JOIN latest l ON l.media_id = m.id
      WHERE m.posted_at < now() - interval '7 days')        -- metrics matured
SELECT p.*, ln(GREATEST(perf,1)::numeric / GREATEST(b.base,1)) AS y
FROM p CROSS JOIN LATERAL (
  SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY q.perf) AS base
  FROM p q WHERE q.creator_id = p.creator_id AND q.media_type = p.media_type
    AND q.posted_at BETWEEN p.posted_at - interval '120 days' AND p.posted_at) b;

CREATE MATERIALIZED VIEW mv_creator_tag_lift AS
SELECT pp.creator_id, h.tag, count(*) n, avg(pp.y) mean_y,
       count(*)*avg(pp.y)/(count(*)+5) AS lift_shrunk          -- k = 5
FROM mv_post_perf pp JOIN media_hashtag h ON h.media_id = pp.id
GROUP BY 1,2 HAVING count(*) >= 3;
-- cohort version: join creator(category,tier,language), GROUP BY cohort, tag
-- HAVING count(DISTINCT creator_id) >= 5 AND count(*) >= 20
REFRESH MATERIALIZED VIEW CONCURRENTLY ... -- nightly BullMQ (needs unique index)
```

## 5. Tiers & India engagement benchmarks

Proposed tiers (align with Statista India cuts): Nano 1K-10K, Micro 10K-100K, Macro 100K-500K, Mega 500K-1M, Celebrity 1M+. (HypeAuditor India uses 1-5K/5-20K/20-100K/100K-1M/1M+ — store raw follower counts so cuts are configurable.)

ER by follower denominator ((likes+comments[+saves+shares])/followers):
| Tier | Instagram (Qoruz 2025, India-focused blog) | YouTube (Qoruz 2025) | Other refs |
|---|---|---|---|
| Nano | 6.0% (range 4-6%) | 5.0% | HypeAuditor India 2020 nano 5.9%; Agency Reporter India 6-10%; Statista/e4m 2021 ~7% |
| Micro | 3.5% (2-4%) | 4.0% | Agency Reporter 4-8%; min threshold 3% |
| Mid/Macro | 2.5% (1.5-3%) | 3.0% | Agency Reporter macro 1-3% |
| Macro/Mega (500K-1M) | 1.5% (1-2%) | 2.5% | min threshold 1.5% |
| Celebrity 1M+ | 0.8% (0.5-1%) | 1.2% | HypeAuditor global 2026: nano 1.78%, micro 0.54%, mega 0.33% (stricter method) |
Per-view ER (India beauty, Grynow, 30K posts Aug 2025-2026): nano 1.61%, micro 1.22%, macro 1.12%, mega 1.45%, overall 1.28%.
Qoruz: regional-language content +15-20% engagement vs English-only.
Caveat: sources disagree 3-10x due to formula/denominator. Use these only as seed priors; replace with Velvet Pitch-internal per-tier median/P10/P90 once >= 50 creators/tier, recomputed monthly.

## Sources
- https://help.hypeauditor.com/en/articles/2221731-what-is-aqs-audience-quality-score-and-how-is-it-calculated
- https://hypeauditor.com/blog/what-is-audience-quality-score-on-hypeauditor
- https://blog.hypeauditor.com/state-of-instagram-influencer-marketing-in-india
- https://help.modash.io/en/articles/5649607-fake-followers-101
- https://help.modash.io/en/articles/6967277-audience-likers-credibility
- https://www.getphyllo.com/post/fake-follower-detection
- https://arxiv.org/abs/1910.03090 ; https://arxiv.org/abs/2311.12336 ; https://arxiv.org/pdf/1509.04098v2.pdf
- https://mdpi.com/2079-9292/13/8/1571 ; https://mdpi.com/2073-431X/13/11/296 ; https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12279990/
- https://dev.engineering.nyu.edu/sites/default/files/2020-04/PodPeople.pdf (WWW 2020)
- https://doaj.org/article/1507cf075a264223a62ab7d69af7e669 (EPJ Data Sci 2024)
- https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/hashtag-search
- https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-hashtag/recent-media
- https://qoruz.com/blog/engagement-rate-benchmarks-to-aim-for-in-2025/
- https://www.grynow.in/blog/how-beauty-influencer-marketing-has-changed-since-2025.html
- https://www.statista.com/statistics/1295110/india-influencer-engagement-rate-by-tier
- https://www.emarketer.com/content/smaller-creators-deliver-efficiency-roi-pressure-mounts
- https://agencyreporter.com/micro-vs-macro-influencers-india-roi/
- https://www.kofluence.com/2025-influencer-marketing-report-sneak-peek/
