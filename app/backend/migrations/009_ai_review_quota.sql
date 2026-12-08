-- edu_study schema, version 9 (08-12-26): the AI-written daily review quota he can set (20..50, default 30).
-- Daniel: "100 questions for the Chapter question + 100 limit for the Practice question. And 20-50 more for the AI."
-- Chapter and practice quotas are fixed in code (store.REVIEW_PER_DAY / REVIEW_PRACTICE_PER_DAY); only the AI one is
-- a preference, per account x book, beside new_per_day and session_size.
--
-- ⛔ Idempotent (ADD COLUMN IF NOT EXISTS). Additive only: one column with a default; no existing row changes value.
--    admin.py migrate takes a pg_dump first.
--    Rollback: migrations/rollback/009_ai_review_quota.down.sql (manual, never run by a deploy).
ALTER TABLE study_prefs ADD COLUMN IF NOT EXISTS ai_review_per_day INTEGER NOT NULL DEFAULT 30
    CHECK (ai_review_per_day BETWEEN 20 AND 50);
