set local velvet.allow_purge = 'on';
create temp table t_subjects as
  select 'user'::text as kind, id from t_users
  union all select 'brand', id from t_brands
  union all select 'creator', id from t_creators;
create temp table t_social as select id from social_accounts where creator_id in (select id from t_creators);
create temp table t_tracked as select id from tracked_posts where creator_id in (select id from t_creators) or campaign_id in (select id from t_campaigns) or application_id in (select id from t_apps) or brand_id in (select id from t_brands) or social_account_id in (select id from t_social);
create temp table t_media as select id from media_posts where creator_id in (select id from t_creators) or social_account_id in (select id from t_social);
create temp table t_wallets as select id from credit_wallets where creator_id in (select id from t_creators);
create temp table t_payouts as select id from payouts where creator_id in (select id from t_creators) or campaign_id in (select id from t_campaigns) or application_id in (select id from t_apps);
create temp table t_invoices as select id from invoices where brand_id in (select id from t_brands) or creator_id in (select id from t_creators) or campaign_id in (select id from t_campaigns);
create temp table t_discrepancies as select id from discrepancies where brand_id in (select id from t_brands) or creator_id in (select id from t_creators) or campaign_id in (select id from t_campaigns) or application_id in (select id from t_apps) or adjustment_payout_id in (select id from t_payouts);
create temp table t_penalties as select id from penalties where brand_id in (select id from t_brands) or creator_id in (select id from t_creators) or discrepancy_id in (select id from t_discrepancies);
create temp table t_store_orders as select id from store_orders where user_id in (select id from t_users) or invoice_id in (select id from t_invoices) or (subject_type, subject_id) in (select kind, id from t_subjects);
create temp table t_ledger_accts as select id from ledger_accounts where (owner_type, owner_id) in (select kind, id from t_subjects);
create temp table t_ledger_tx as select id from ledger_transactions where (subject_type, subject_id) in (select kind, id from t_subjects)
  union select transaction_id from ledger_entries where account_id in (select id from t_ledger_accts);
create temp table t_boosts as select id from boosts where (subject_type, subject_id) in (select kind, id from t_subjects);
create temp table t_sessions as select id from auth_sessions where user_id in (select id from t_users) or active_brand_id in (select id from t_brands);

delete from ledger_entries where transaction_id in (select id from t_ledger_tx) or account_id in (select id from t_ledger_accts);
delete from ledger_transactions where id in (select id from t_ledger_tx);
delete from ledger_accounts where id in (select id from t_ledger_accts);
delete from coupon_redemptions where order_id in (select id from t_store_orders) or (subject_type, subject_id) in (select kind, id from t_subjects);
delete from store_orders where id in (select id from t_store_orders);
delete from subscriptions where (subject_type, subject_id) in (select kind, id from t_subjects);
delete from gem_lots where (subject_type, subject_id) in (select kind, id from t_subjects);
delete from boost_daily where boost_id in (select id from t_boosts);
delete from boosts where id in (select id from t_boosts);
delete from verification_candidates where (subject_type, subject_id) in (select kind, id from t_subjects);
delete from admin_notes where (entity_type, entity_id) in (select kind, id::text from t_subjects);
delete from pii_access_logs where subject_type = 'creator' and subject_id in (select id from t_creators);
delete from moderation_items where user_id in (select id from t_users)
  or (entity_type = 'application' and entity_id in (select id::text from t_apps))
  or (entity_type = 'campaign' and entity_id in (select id::text from t_campaigns));
delete from legal_holds where user_id in (select id from t_users);
delete from retention_logs where user_id in (select id from t_users);
delete from audit_log where actor_id in (select id from t_users)
  or (entity_type in ('user') and entity_id in (select id::text from t_users))
  or (entity_type in ('brand','brands') and entity_id in (select id::text from t_brands))
  or (entity_type in ('creator','creators') and entity_id in (select id::text from t_creators))
  or (entity_type in ('campaign','campaigns') and entity_id in (select id::text from t_campaigns))
  or (entity_type in ('application','applications') and entity_id in (select id::text from t_apps))
  or (entity_type = 'brand_page' and entity_id in (select id::text from t_pages))
  or (entity_type = 'payout' and entity_id in (select id::text from t_payouts))
  or (entity_type = 'invoice' and entity_id in (select id::text from t_invoices))
  or (entity_type in ('discrepancy','discrepancies') and entity_id in (select id::text from t_discrepancies));
delete from tds_entries where payout_id in (select id from t_payouts) or creator_id in (select id from t_creators);
delete from credit_notes where brand_id in (select id from t_brands) or invoice_id in (select id from t_invoices) or applied_invoice_id in (select id from t_invoices) or penalty_id in (select id from t_penalties);
delete from penalties where id in (select id from t_penalties);
delete from discrepancies where id in (select id from t_discrepancies);
delete from payment_orders where brand_id in (select id from t_brands) or invoice_id in (select id from t_invoices);
delete from virtual_accounts where brand_id in (select id from t_brands);
delete from invoice_lines where invoice_id in (select id from t_invoices);
delete from invoices where id in (select id from t_invoices);
delete from payouts where id in (select id from t_payouts);
delete from payout_accounts where creator_id in (select id from t_creators);
delete from credit_ledger where wallet_id in (select id from t_wallets) or application_id in (select id from t_apps);
delete from credit_wallets where id in (select id from t_wallets);
delete from fee_rules where brand_id in (select id from t_brands);
delete from reviews where brand_id in (select id from t_brands) or creator_id in (select id from t_creators) or application_id in (select id from t_apps) or reviewer_user_id in (select id from t_users);
delete from post_metric_snapshots where tracked_post_id in (select id from t_tracked);
delete from tracked_posts where id in (select id from t_tracked);
delete from media_hashtags where media_post_id in (select id from t_media);
delete from media_comments_sample where media_post_id in (select id from t_media);
delete from media_posts where id in (select id from t_media);
delete from follower_daily where creator_id in (select id from t_creators) or social_account_id in (select id from t_social);
delete from profile_snapshots where creator_id in (select id from t_creators) or social_account_id in (select id from t_social);
delete from oauth_tokens where social_account_id in (select id from t_social);
delete from social_accounts where id in (select id from t_social);
delete from application_events where application_id in (select id from t_apps);
delete from application_submissions where application_id in (select id from t_apps);
delete from applications where id in (select id from t_apps);
delete from saved_campaigns where campaign_id in (select id from t_campaigns) or user_id in (select id from t_users);
delete from campaign_requests where campaign_id in (select id from t_campaigns) or brand_id in (select id from t_brands);
delete from campaign_metrics_daily where campaign_id in (select id from t_campaigns) or brand_id in (select id from t_brands);
delete from campaign_deliverables where campaign_id in (select id from t_campaigns);
delete from campaign_criteria_tiers where campaign_id in (select id from t_campaigns);
delete from campaign_criteria_languages where campaign_id in (select id from t_campaigns);
delete from campaign_criteria_locations where campaign_id in (select id from t_campaigns);
delete from campaign_criteria where campaign_id in (select id from t_campaigns) or category_key in (select key from t_cats);
delete from delegation_rules where campaign_id in (select id from t_campaigns);
delete from campaigns where id in (select id from t_campaigns);
delete from page_follows where page_id in (select id from t_pages) or user_id in (select id from t_users);
delete from brand_page_views_daily where page_id in (select id from t_pages);
delete from branch_requests where page_id in (select id from t_pages) or master_page_id in (select id from t_pages) or brand_id in (select id from t_brands);
delete from brand_page_accounts where page_id in (select id from t_pages) or brand_id in (select id from t_brands);
update brand_pages set parent_page_id = null where parent_page_id in (select id from t_pages) and id not in (select id from t_pages);
delete from brand_pages where id in (select id from t_pages);
delete from creator_blocked_brands where brand_id in (select id from t_brands) or creator_id in (select id from t_creators);
delete from brand_blocked_creators where brand_id in (select id from t_brands) or creator_id in (select id from t_creators);
delete from creator_contact where creator_id in (select id from t_creators);
delete from creator_languages where creator_id in (select id from t_creators);
delete from creator_admin_meta where creator_id in (select id from t_creators);
delete from creator_kyc where creator_id in (select id from t_creators);
delete from kyc_documents where creator_id in (select id from t_creators);
delete from kyc_verifications where creator_id in (select id from t_creators);
delete from trust_overrides where creator_id in (select id from t_creators);
delete from trust_scores where creator_id in (select id from t_creators);
delete from portfolio_items where creator_id in (select id from t_creators);
delete from creators where id in (select id from t_creators);
delete from brand_invites where brand_id in (select id from t_brands) or accepted_user_id in (select id from t_users);
delete from brand_members where brand_id in (select id from t_brands) or user_id in (select id from t_users);
delete from brand_settings where brand_id in (select id from t_brands);
delete from refresh_tokens where session_id in (select id from t_sessions);
delete from auth_sessions where id in (select id from t_sessions);
delete from brands where id in (select id from t_brands);
delete from otp_challenges where user_id in (select id from t_users);
delete from password_resets where user_id in (select id from t_users);
delete from webauthn_credentials where user_id in (select id from t_users);
delete from user_roles where user_id in (select id from t_users);
delete from staff_profiles where user_id in (select id from t_users);
delete from staff_invites where user_id in (select id from t_users);
delete from notifications where user_id in (select id from t_users);
delete from device_tokens where user_id in (select id from t_users);
update jobs set owner_id = null where owner_id in (select id from t_users);
delete from uploads where user_id in (select id from t_users);
delete from user_violations where user_id in (select id from t_users);
delete from user_settings where user_id in (select id from t_users);
delete from consent_records where user_id in (select id from t_users);
delete from dsr_requests where user_id in (select id from t_users);
delete from erasure_notices where user_id in (select id from t_users);
delete from guardian_consents where child_user_id in (select id from t_users) or guardian_user_id in (select id from t_users);
delete from idempotency_keys where user_id in (select id from t_users);
delete from referral_codes where user_id in (select id from t_users);
delete from streaks where user_id in (select id from t_users);
delete from user_achievements where user_id in (select id from t_users);
delete from users where id in (select id from t_users);
delete from categories where key in (select key from t_cats);
