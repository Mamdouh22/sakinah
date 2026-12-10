-- Daily purge of accounts that never confirmed their email, 7 days after sign-up (FR-007a, research R-08, brief.md section 7).
-- The job name 'purge-unconfirmed' was first scheduled in 0002_cron_jobs.sql. cron.schedule with an existing name replaces
-- that job, so this file states the final form of the job once, in the file the 7-day rule belongs to, and running it
-- again is safe. The condition is the text of UNCONFIRMED_PURGE_CONDITION in src/lib/db/purge-unconfirmed.ts
-- (tests/unit/db/purge-unconfirmed.test.ts checks the two agree). It never matches a confirmed account.
-- Deleting the auth user removes the profile, tokens and sessions by cascade. Needs pg_cron; does NOT run in the test database.
SELECT cron.schedule(
  'purge-unconfirmed',
  '45 3 * * *',
  $job$
    DELETE FROM auth.users
    WHERE email_confirmed_at IS NULL AND created_at < now() - interval '7 days'
  $job$
);
