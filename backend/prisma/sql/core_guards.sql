CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE OR REPLACE FUNCTION velvet_block_mutation() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('velvet.allow_purge', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'table % is append-only', TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_log_append_only ON audit_log;
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION velvet_block_mutation();

DROP TRIGGER IF EXISTS credit_ledger_append_only ON credit_ledger;
CREATE TRIGGER credit_ledger_append_only BEFORE UPDATE OR DELETE ON credit_ledger
  FOR EACH ROW EXECUTE FUNCTION velvet_block_mutation();

CREATE INDEX IF NOT EXISTS creators_name_trgm_idx ON creators USING gin (lower(name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS creators_handle_trgm_idx ON creators USING gin (lower(handle) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS campaigns_title_trgm_idx ON campaigns USING gin (lower(title) gin_trgm_ops);
