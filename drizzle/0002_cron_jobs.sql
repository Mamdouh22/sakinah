-- Scheduled jobs (specs/002-accounts-sign-in/data-model.md, "Scheduled jobs"). Needs the pg_cron extension, which the
-- owner turns on in the Supabase dashboard (owner-setup.md). This file does NOT run in the in-process test database.
-- cron.schedule with an existing job name replaces that job, so running this file again is safe. Times are UTC.

-- Hourly: counters whose window ended and which are not blocked.
SELECT cron.schedule(
  'purge-rate-limits',
  '5 * * * *',
  $job$
    DELETE FROM public.rate_limits
    WHERE (blocked_until IS NULL OR blocked_until <= now())
      AND window_started_at < now() - (
        CASE WHEN bucket IN ('signin_identifier', 'signin_origin') THEN interval '15 minutes' ELSE interval '60 minutes' END
      )
  $job$
);--> statement-breakpoint

-- Daily: links that expired, or were used, more than 7 days ago.
SELECT cron.schedule(
  'purge-tokens',
  '15 3 * * *',
  $job$
    DELETE FROM public.account_tokens
    WHERE expires_at < now() - interval '7 days'
       OR used_at < now() - interval '7 days'
  $job$
);--> statement-breakpoint

-- Daily: sessions revoked more than 30 days ago, and sessions past every possible limit (30 days is the longest).
SELECT cron.schedule(
  'purge-app-sessions',
  '30 3 * * *',
  $job$
    DELETE FROM public.app_sessions
    WHERE revoked_at < now() - interval '30 days'
       OR created_at < now() - interval '31 days'
  $job$
);--> statement-breakpoint

-- Daily: accounts never confirmed 7 days after they were created (FR-007a, research R-08, brief.md section 7).
-- Deleting the auth user removes the profile, tokens and sessions by cascade.
SELECT cron.schedule(
  'purge-unconfirmed',
  '45 3 * * *',
  $job$
    DELETE FROM auth.users
    WHERE email_confirmed_at IS NULL
      AND created_at < now() - interval '7 days'
  $job$
);
