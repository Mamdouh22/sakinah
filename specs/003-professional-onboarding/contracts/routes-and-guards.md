# Contract: Screens, Routes and Guards (slice 003)

Paths are shown without the locale prefix (Arabic has none, English is `/en/…`). This file **amends** slice 002's
[routes-and-guards.md](../../002-accounts-sign-in/contracts/routes-and-guards.md); the amended tables are repeated here
so Stage 1 has one place to read.

## Landing and areas (amended table)

| Account status | Landing path | Area |
|----------------|--------------|------|
| client | `/client/next-session` | `(client)`, unchanged |
| **applicant** | **`/application`** | **`(application)`, new** |
| **rejected** | **`/application`** | **`(application)`, new, same area as applicant** |
| professional | `/pro/calendar` | `(professional)`, unchanged |
| admin | `/admin` | `(admin)`, unchanged |

`landingPathFor` and `AREA_SEGMENT` (`application` for both new statuses) are the only two maps; sign-in, the "already
signed in" redirect, `safeNextPath` and the guard redirects all read them.

## Guard matrix (amended)

Rows: who is signed in. Columns: the area they open. **Allow** = the page renders; every other cell is a redirect to
that account's own landing path (never an error page naming another area).

| | `/client/…` | `/application/…` | `/pro/…` | `/admin/…` |
|---|---|---|---|---|
| client | allow | landing | landing | landing |
| applicant | landing | allow | landing | landing |
| rejected | landing | allow | landing | landing |
| professional | landing | landing | allow | landing |
| admin | landing | landing | landing | allow |
| signed out or session expired | sign-in with `next` | sign-in with `next` | sign-in with `next` | sign-in with `next` |

Rule for the professional area (FR-020): **one shared check**, `requireProfessionalArea(path)` in `guards.ts`
(`requireRole(["professional"], path)`), used by every page of `(professional)` and by every later professional action.
An applicant or rejected account is therefore always shown `/application`, and nothing from the workspace is rendered
or returned. `proxy.ts` only does the cheap "no cookie" redirect for `/application` too; it is never the authority.

## New public screen

| Path | Purpose | Notes |
|------|---------|-------|
| `/apply` | The professional application form, separate from `/sign-up` | Group `(auth)`, same centred-card family but wider for the form (gap G40). Shows account fields, professional type (`therapist` only), specialties from the fixed list, years of experience, identity document, optional licence number, optional certificates, terms tick. Cross links: "Already have an account? Sign in" |

Behaviour for a signed-in visitor (spec US1 scenarios 9 and 10):

| Visitor | What `/apply` does |
|---------|--------------------|
| Signed out | Shows the form |
| client | Shows a panel: a client account cannot become a professional application; applying needs an email and mobile number not used by another account; link to sign out. No conversion offered |
| applicant, rejected, professional, admin | Redirect to that account's landing path |

After a successful submit the visitor goes to the existing `/sign-up/check-email` screen (same component, same resend).
Sign-up (`/sign-up`) is unchanged and cannot create an application.

## New applicant screens (area `(application)`, `noindex`, `no-store`)

| Path | Who | Shows |
|------|-----|-------|
| `/application` | applicant, rejected | One of three panels chosen by the latest application: **under review** (date received, answer time one working day, the email that will be notified, no edit action); **needs more information** (the admin's message, "Update application"); **rejected** (the reason, "Apply again"). Never an error or a blank page: with no application row it shows the neutral under-review text |
| `/application/update` | applicant, only while `needs_info` | The form prefilled; replace or add documents; resubmit. Any other state: redirect to `/application` |
| `/application/reapply` | rejected | Application details only; submit creates a new application |

All three call `requireRole(["applicant","rejected"], path)` themselves. The status page also runs the idempotent
`makeReviewable` for `awaiting_email` (research R-08). Statuses name the professional by their type (`therapist` now,
read from the application), never a hard-coded noun.

## New admin screens (area `(admin)`, not linked from any public screen, `noindex`)

| Path | Shows |
|------|-------|
| `/admin/applications` | List with filter by status: name, specialties, years, status, submitted date. Under review first, oldest first. At 360 width each row is a stacked card with the status at the top. Unconfirmed applications are not listed |
| `/admin/applications/[applicationId]` | Details; professional type; licence number (if entered) with the licence type the type needs; document list with "Open" links; history and rejection count; the checks; the three decisions with a reason box |

Both call `requireRole(["admin"], path)` themselves, and so does every action they use (FR-018). The `/admin` landing
page gains one link, "Applications", visible only inside the admin area.

## Document route

`GET /api/documents/[documentId]`: see [documents-and-storage.md](documents-and-storage.md). Not a page. It does its
own authorisation (no layout, no proxy help) and never renders HTML.

## Upload route

`POST /api/uploads`: one file per request, at most 4 MB; see [documents-and-storage.md](documents-and-storage.md). Not a
page. It does its own checks (rate limit, signed-in status when there is a session) and answers JSON only. It sends
`Cache-Control: no-store`. A visitor with no session may call it (the public form needs it), which is why it is
rate-limited and why unclaimed files are swept after 1 hour.

## Internal route

`POST /api/internal/purge-storage`: bearer secret only; refuses everything else with 404. Not linked, not in `robots`.

## Headers

`/application/*`, `/admin/applications/*` and `/apply` send `Cache-Control: no-store`, like the existing areas.
`/api/documents/*` sends `Cache-Control: no-store` and `Referrer-Policy: no-referrer`. `/api/uploads` sends `Cache-Control: no-store`.

## Sign-in for an applicant

Unchanged from slice 002 except for the landing: unconfirmed email is refused with the resend offer (US3 scenario 8);
confirmed applicants land on `/application`. A `next` that points inside `/application` is honoured for applicant and
rejected accounts only.
