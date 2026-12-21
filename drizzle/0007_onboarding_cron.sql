-- Hourly storage job (specs/003-professional-onboarding, contracts/documents-and-storage.md "Removing files", T103).
-- Calls POST /api/internal/purge-storage through pg_net with the secret and the site address read from Supabase Vault
-- (secrets named `internal_job_secret` and `app_base_url`; owner-setup.md step 6). Neither value is written in this file.
-- Needs the pg_cron and pg_net extensions and does NOT run in the test database (the test runner skips any file that calls
-- cron.schedule). cron.schedule with an existing job name replaces that job, so running this file again is safe.
-- The slice 002 job `purge-unconfirmed` is not touched here. Times are UTC. If a Vault value is missing the call fails
-- and nothing is removed until it is stored; the job itself is harmless.
SELECT cron.schedule(
  'purge-storage',
  '20 * * * *',
  $job$
    SELECT net.http_post(
      url := rtrim((SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'app_base_url'), '/') || '/api/internal/purge-storage',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'internal_job_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 30000
    )
  $job$
);
