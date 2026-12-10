# Owner Setup: Steps Only You Can Do

**Written for**: the owner, with no backend experience. Do these once, in order. Screen names in Supabase change
now and then; if a label differs a little, look for the one that means the same thing.

**Two rules before you start**
- Keys and passwords go **only** into the file `.env.local` on your computer. Never into chat, email, a message,
  `.env.example`, or any file you commit. Git is already set to ignore `.env.local`.
- If a key is ever pasted somewhere it should not be, create a new one in Supabase and delete the old one.

You will need: a computer with this project, Node installed (the project already runs), and an email address for
your Supabase account. No Docker is needed.

**When to do this**: you can do Parts A and B while the code for the screens is being built. Do them early: the tasks that need a live project wait for you.

## Part 0. Only if Claude asks: install Node 24 LTS (about 10 minutes)

The unit tests may need a different Node version. Claude will tell you if so.

- Go to nodejs.org, download the **Node.js 24 LTS** installer for Windows (the newest 24.x), and run it with the default options.
- Close and reopen the terminal and the editor.
- Run `node -v`. It should print `v24.` followed by numbers.
- In the project folder run `npm install`, then tell Claude "done".

## Part A. Create the Supabase project (about 15 minutes)

1. Go to supabase.com and create an account (or sign in).
2. Choose **New project**. Name it `sakinah-dev`. Pick the region closest to Egypt that is offered (for example
   Frankfurt). Pick the free plan for now.
3. Where it asks for a **database password**, use **Generate a password**, then store it in your password manager.
   You will need it once in step 9. Create the project and wait until it says it is ready.
4. Left menu → **Authentication** → **Sign In / Providers** (or **Providers**). Check:
   - **Email** is on, and **Confirm email** is on.
   - **Phone** is off.
   - Find **Allow new users to sign up** and turn it **off**. This is on purpose: only our own code will create accounts.
5. Left menu → **Project Settings** → **Data API** (or **API**). Turn the Data API **off**. This is on purpose too:
   nothing outside our server should read the account tables.
6. Left menu → **Database** → **Extensions**. Search `pg_cron` and turn it on. (It runs the daily clean-up jobs.)

## Part B. Connect the project to your computer (about 10 minutes)

7. In the project folder, copy the file `.env.example` to a new file named `.env.local`. (In the file explorer,
   copy and rename it. Do not edit `.env.example`.)
8. Open **Project Settings** → **API Keys**. Copy these three values into `.env.local`:
   - the **Project URL** → `SUPABASE_URL`
   - the **publishable** key → `SUPABASE_PUBLISHABLE_KEY` (older projects call it the "anon" key)
   - the **secret** key → `SUPABASE_SECRET_KEY` (older projects call it the "service_role" key). This one is powerful.
     Treat it like a bank password.
9. Open **Project Settings** → **Database** → **Connection string**.
   - Choose **Transaction pooler**. Copy the address into `DATABASE_URL`, and replace `[YOUR-PASSWORD]` with the
     database password from step 3.
   - Choose **Session pooler**. Copy that address into `DATABASE_DIRECT_URL` the same way.
10. Make a random secret for the rate limiter. In a terminal in the project folder run:
    `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
    Copy the long result into `RATE_LIMIT_HMAC_SECRET`.
11. In `.env.local` also set `APP_BASE_URL=http://localhost:3000` and `EMAIL_TRANSPORT=dev-file`. Leave
    `RESEND_API_KEY` and `EMAIL_FROM` empty for now.
12. After the code for this slice exists, run these in the terminal, one at a time:
    - `npm install`
    - `npm run db:migrate` (creates the tables)
    - `npm run admin:create -- --name "YOUR NAME" --email you@example.com --mobile 01XXXXXXXXX`
      It asks for a password (it is hidden while you type). It creates the single Sakinah admin account and refuses
      to run if one already exists. It can only be run from your computer.
13. Run `npm run dev`. Open `http://localhost:3000/sign-up`, create a test client account, then open
    `http://localhost:3000/dev/mailbox`. The confirmation email is there. Click its link.

If step 12 or 13 fails, copy the **error message only** (never the contents of `.env.local`) and ask for help.

## Part C. Before going live (later, not needed now)

14. Own a domain name. Create a Resend account and add the domain; Resend shows DNS records to add at the place
    you bought the domain. Wait until Resend says the domain is verified.
15. In Resend create an API key. In Vercel's project settings add, as environment variables for **Production**:
    `EMAIL_TRANSPORT=resend`, `RESEND_API_KEY`, `EMAIL_FROM` (an address on your verified domain, for example
    `Sakinah <accounts@YOUR_DOMAIN>`), `APP_BASE_URL` (your real `https://` address), and every Supabase and database
    value, using a **separate** production Supabase project (repeat Part A for it, named `sakinah-prod`, and run
    `npm run db:migrate` against it).
16. Create the production admin the same way as step 12, from your own computer, pointing `.env.local` at the
    production project for that one command, then change it back.
17. Check that `/dev/mailbox`, `/api/dev/clock` and `/gallery` return "not found" on the live site.
18. Sign up with a real address and check the confirmation email arrives within 2 minutes (success criterion SC-009), in the language you used.
