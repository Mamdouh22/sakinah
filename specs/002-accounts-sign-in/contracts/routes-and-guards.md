# Contract: Screens, Routes and Guards

Paths are shown without the locale prefix (Arabic has none, English is `/en/…`, as the foundation slice).

## Public screens (group `(auth)`)

No shell. A page with the logo, the language switcher and one centred card at every width (G35). A signed-in person who opens **sign-in, sign-up or forgot-password** is redirected to their landing path. The **confirm-email and reset-password pages are never redirected**: they work for anyone, including a person signed in as someone else, act only on the account the link was issued for, and leave the signed-in session alone (FR-030a).

| Path | Purpose | Notes |
|------|---------|-------|
| `/sign-in` | Identifier, password, "Stay signed in", link to forgot password and to sign-up | Shows notices from `?notice=` limited to a fixed list: `confirmed`, `passwordSaved`, `sessionExpired` |
| `/sign-up` | Name, email, mobile, password, confirmation, terms | Field messages as in auth-actions |
| `/sign-up/check-email` | "Check your email" with resend | Reached after sign-up; address passed in the page state, not the URL |
| `/forgot-password` | Email or mobile | Same answer for any input |
| `/reset-password?token=…` | New password, confirmation | Token checked on load, not consumed. A bad link shows the link-no-longer-valid state with a field for the email or mobile number to send a new link (same answer for any input) |
| `/confirm-email?token=…` | "Confirm email" button | Token checked on load, not consumed. A bad link shows the link-no-longer-valid state with a field for the email address to send a new confirmation email (same answer for any input) |

Pages with a token carry `Referrer-Policy: no-referrer` and `noindex`.

## Role areas and landing

| Role | Landing path | Area |
|------|--------------|------|
| client | `/client/next-session` | `(client)` group, existing client shell |
| **applicant** *(slice 003)* | `/application` | New `(application)` group, minimal shell like admin, `noindex`, `no-store` |
| **rejected** *(slice 003)* | `/application` | Same area as applicant |
| professional | `/pro/calendar` | `(professional)` group, existing professional shell |
| admin | `/admin` | New `(admin)` group, minimal layout, not linked from any public screen, `noindex`, disallowed in `robots` |

`landingPathFor(role)` is one pure function used by sign-in, by the "already signed in" redirect and by the guard
redirects. The landing pages are the foundation placeholder pages with the person's name and the area name added
(FR-033). Area names in Arabic avoid singular role nouns (copy guide rule 6): «حسابك» for clients, «مساحة العمل»
for professionals, «فريق سكينة» for admin.

> **Amended by slice 003** (owner approval 2026-12-13): the landing table above gains `applicant` and `rejected`.
> `landingPathFor` and `AREA_SEGMENT` (`application` for both) stay the only two maps. The guard matrix is now five
> statuses by four areas, copied from [slice 003's contract](../../003-professional-onboarding/contracts/routes-and-guards.md):
>
> | | `/client/…` | `/application/…` | `/pro/…` | `/admin/…` |
> |---|---|---|---|---|
> | client | allow | landing | landing | landing |
> | applicant | landing | allow | landing | landing |
> | rejected | landing | allow | landing | landing |
> | professional | landing | landing | allow | landing |
> | admin | landing | landing | landing | allow |
> | signed out or session expired | sign-in with `next` | sign-in with `next` | sign-in with `next` | sign-in with `next` |
>
> Pages of the professional area call `requireProfessionalArea(path)` (= `requireRole(["professional"], path)`).
> `next` inside `/application` is honoured for applicant and rejected only.

## Guard

`requireRole(allowed: Role[])` in `src/lib/auth/guards.ts`, called by every page and action of the three areas.

| Situation | Result |
|-----------|--------|
| No valid session | Redirect to `/sign-in?next=<requested path>` |
| Session fails its rules | Revoke, clear, redirect with `sessionExpired` |
| Signed in, wrong role | Redirect to that person's own landing path. No error page that names the other area |
| Allowed | Returns `{ id, fullName, role }`, cached for the request |

A cheap check in `proxy.ts` (cookie present or not) may redirect early for speed; it is never the authority.

`next` is honoured only when it starts with `/client`, `/pro` or `/admin` (after locale), contains no `//`, no
scheme and no backslash, and belongs to the signed-in role's area. Otherwise the landing path is used.

## Nothing sensitive in output

Passwords, link tokens and the URLs that carry them never appear in logs, error messages, analytics or screens (FR-038, R-15). Logging goes through `src/lib/log.ts` only. Actions return codes, never the typed values.

## Security headers and caching

Auth pages and area pages send `Cache-Control: no-store`. Actions rely on the framework's origin check.
