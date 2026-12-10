/**
 * Which accounts the daily purge deletes (FR-007a, research R-08, brief.md section 7): users whose email was never
 * confirmed, 7 days after they were created. The condition is kept in one constant so the migration
 * (drizzle/0003_purge_unconfirmed.sql) and the selection test use the very same text. A confirmed account is never matched.
 * It is written against Supabase's own `auth.users` table (`email_confirmed_at`, `created_at`).
 */
export const UNCONFIRMED_PURGE_CONDITION = "email_confirmed_at IS NULL AND created_at < now() - interval '7 days'";

/** The statement the scheduled job runs. Deleting the auth user removes the profile, tokens and sessions by cascade. */
export const UNCONFIRMED_PURGE_STATEMENT = `DELETE FROM auth.users WHERE ${UNCONFIRMED_PURGE_CONDITION}`;
