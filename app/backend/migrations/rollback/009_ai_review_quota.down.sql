-- ROLLBACK of migration 009_ai_review_quota.sql (edu_study v9 -> v8). MANUAL ONLY — never run by a deploy.
-- ⛔ Drops only the saved AI quota numbers. Roll the CODE back first (deploy-study.sh --rollback): the v9 code reads
--   this column, older code never does (so a code-only rollback may leave it in place).
-- Run in ONE transaction:  psql edu_study -v ON_ERROR_STOP=1 -1 -f 009_ai_review_quota.down.sql
ALTER TABLE study_prefs DROP COLUMN IF EXISTS ai_review_per_day;
DELETE FROM schema_migrations WHERE version = 9;
