# Owner Setup for Slice 003

Things only the owner can do by hand. No code skills are needed. Never paste a key, password or token into this chat or
into any file that git tracks: values go only in `.env.local` (git ignores it) or in the Supabase dashboard. If a secret is
ever pasted somewhere else, tell me and rotate it.

Each step says **when** it is needed, so you can do them as the stages arrive.

| # | Needed before | What to do |
|---|---------------|------------|
| 1 | Stage 3 | **Create the private storage bucket.** In the Supabase dashboard open Storage, choose New bucket, name it exactly `application-documents`, leave **Public bucket off**, set the file size limit to **4 MB**, and allow only `image/jpeg`, `image/png`, `application/pdf`. Tell me when it exists |
| 2 | Done | ~~Approve the upload path~~ **Decided 2026-12-13:** every file goes through our server, the limit is 4 MB, and the browser never talks to Supabase. Nothing to do |
| 3 | Stage 3 | **Check the Storage secret key works for the bucket.** The same Supabase secret key from slice 002 is used. Nothing new to copy. I will run a one-line check and tell you the result |
| 4 | Stage 6 | **Choose the admin address.** Add `ADMIN_NOTIFICATION_EMAIL=` and the address the admin reads to `.env.local`. (`.env.example` gets a placeholder from me.) This is the address that is told "an application is waiting". It must be a mailbox you control |
| 5 | Stage 7 | **Make the cleanup secret.** Generate a random 64-character value (the same way as step 10 of slice 002, I will give the exact PowerShell line) and put it in `.env.local` as `INTERNAL_JOB_SECRET=`. On the hosting dashboard (Vercel) add the same name and value under Environment Variables for Production and Preview |
| 6 | Stage 7 | **Turn on the `pg_net` extension** in Supabase (Database, Extensions, search `pg_net`, enable). Then store the same secret in Supabase Vault under the name `internal_job_secret` (Project Settings, Vault) and the production address under `app_base_url`. I will give you the exact SQL to paste into the SQL editor; it runs the migration `0007` |
| 7 | Before launch | **Update `brief.md`** with the items under "Follow-ups for the owner" in the plan (field limits, the 60-second document link, the two new rate-limit rows). The constitution requires rules to change in `brief.md` first. I will not edit it myself |
| 8 | Before launch | **Confirm or change the provisional specialties list.** It is in the translation files; changing it needs no code change to rules |
| 9 | Before launch | **Decide document retention** (spec Open Question 2) with legal advice. Until then no document is deleted except by the 7-day rule |
| 10 | Done | ~~Approve the slice 002 amendment~~ **Approved 2026-12-13** (task A-01). Stage 1 may start when you tell me to implement |

If something in a step does not look right on your screen, stop and ask. Nothing here can be undone by a typing mistake
except step 6, which I will walk through with you.
