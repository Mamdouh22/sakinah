# Contract: Auth Operations

These are server actions and one route; the browser never calls Supabase (research R-01). Every operation
validates through the shared validation module and returns either success or a **code** that maps to a message in
`messages/{ar,en}.json` (namespace `auth`, or `validation` for field rules). A field error carries its field name.

Result shape (all operations): `{ ok: true, … } | { ok: false, code, field?, retryInMinutes? }`.

## signUp

Input: `fullName`, `email`, `mobile`, `password`, `passwordConfirm`, `acceptTerms`, `locale`. **No role field is
read.** Anything extra is ignored.

Steps: validate (fields as below) → origin and sign-up limits → look for clashes on lowercase email and normalised
mobile → create the Supabase user (password, email not confirmed) → insert profile with role `client` → create a
confirmation token → send the confirmation email after the response → return the check-email state.

| Outcome | Result |
|---------|--------|
| Fields invalid | `field` errors from the validation module: `required`, `name.*`, `email.invalid`, `mobile.invalid`, `password.*`, `password.mismatch`, `terms.required` |
| Email already registered | `auth.emailTaken` on `email`; offers sign in, reset password, and resend confirmation if unconfirmed |
| Mobile already registered | `auth.mobileTaken` on `mobile`; same links |
| Both | both codes, each on its field |
| Limit hit | `auth.paused` with `retryInMinutes: 60` |
| Success | `{ ok: true, email }` and the screen shows "check your email" |

No account and no email on any failure. Two people racing for one number: the unique index decides, the loser
gets `auth.mobileTaken` and their new Supabase user is removed.

## resendConfirmation

Input: `identifier`, `locale`. Always answers `auth.confirmationResent` ("if this account still needs
confirming, an email was sent") unless a limit is hit (`auth.cooldown` or `auth.paused`). Sends only if the account
exists and is unconfirmed, after the response. Replaces the older token.

## confirmEmail (button on the confirm page)

Input: `token`. The page load only checks that the token is valid and shows the button; the button submits.
Consumes the token atomically, marks the email confirmed at Supabase, redirects to sign-in with
`auth.emailConfirmed`. Used, expired, replaced or unknown: `auth.linkInvalid` plus a field asking for the email address; submitting it calls `resendConfirmation`, which answers the same for any address.

## signIn

Input: `identifier`, `password`, `keepSignedIn`, `next?`, `locale`.

Steps: validate with `loginIdentifier` → limits (blocked: stop) → find the account (mobile → profile → email;
unknown → reserved address) → Supabase sign-in on the server → on success write `app_sessions`, set cookies per
[rate-limits-and-sessions.md](rate-limits-and-sessions.md), clear counters, redirect to the landing path.

| Outcome | Result |
|---------|--------|
| Field invalid | `required` or `loginIdentifier.invalid` on `identifier`; `required` on `password` |
| Wrong password, unknown email, unknown mobile | `auth.invalidCredentials`, nothing on any field, counted as a failure |
| Correct password, email unconfirmed | `auth.emailNotConfirmed` with a resend control, not counted |
| Blocked | `auth.paused` with `retryInMinutes`, correct password or not |
| Success | redirect to `landingPathFor(role)` or a valid `next` |

## signOut

Revokes the `app_sessions` row, signs out at Supabase (this session only), clears cookies, redirects to sign-in.

## requestPasswordReset

Input: `identifier` (email or mobile), `locale`. Validates with `loginIdentifier`. Limits first. The response waits for a floor of 600 ms so a known and an unknown identifier take the same time. Always answers
`auth.resetSent` (identical text and timing) whether or not an account matches. After the response, if an account
exists: replace any older reset token, send the reset email to **the account's email** (never a mobile number,
never shown on screen).

## checkResetToken (reset page load)

Input: `token`. Valid, unused, unexpired: show the form. Otherwise show `auth.linkInvalid` plus a field asking for the email or mobile number; submitting it calls `requestPasswordReset`, which answers the same for any input. Does not consume.

## completePasswordReset

Input: `token`, `password`, `passwordConfirm`, `locale`. Validates password rule and match. Consumes the token
atomically, sets the password at Supabase and marks the email confirmed (FR-026), revokes all sessions of the
account, clears its sign-in counters, sends the "password changed" notice after the response, redirects to sign-in
with `auth.passwordSaved`. Does not sign the person in and does not touch whatever session the browser already
has for another account.

`{wait}` is built from `retryInMinutes`: exactly 60 shows `auth.waitHour`, anything else shows `auth.waitMinutes` (the time left, rounded up to whole minutes).

## Rules for every operation

- A password typed by a person (sign-up, sign-in, reset, and the confirmation field) goes through `normalisePassword` first (FR-003a).
- Error results carry a code and a field name only. They never echo the password, a token, a link or the typed input (FR-038, R-15).

## Messages (draft, both languages; Arabic follows the copy guide)

| Key | English | Arabic |
|-----|---------|--------|
| `auth.invalidCredentials` | The details don't match. Please check and try again. | بيانات الدخول غير صحيحة. يرجى المراجعة والمحاولة مرة أخرى. |
| `auth.emailNotConfirmed` | The email needs to be confirmed first. | يلزم تأكيد البريد الإلكتروني أولًا. |
| `auth.resendConfirmation` | Send a new confirmation email | إرسال رسالة تأكيد جديدة |
| `auth.paused` | Too many attempts. Try again in {wait}, or reset your password. | تعذّر المتابعة بسبب كثرة المحاولات. يمكنك المحاولة بعد {wait}، أو إعادة تعيين كلمة المرور. |
| `auth.waitMinutes` | {minutes} minutes | {minutes} دقيقة |
| `auth.waitHour` | 1 hour | ساعة واحدة |
| `auth.cooldown` | Please wait a minute before asking again. | يرجى الانتظار دقيقة قبل المحاولة مرة أخرى. |
| `auth.emailTaken` | This email is already registered. | هذا البريد الإلكتروني مسجّل بالفعل. |
| `auth.mobileTaken` | This mobile number is already registered. | رقم الموبايل هذا مسجّل بالفعل. |
| `auth.checkEmail` | A confirmation email was sent to {email}. Please open the link in it. | تم إرسال رسالة التأكيد إلى {email}. يرجى فتح الرابط الموجود فيها. |
| `auth.confirmationResent` | If this account still needs confirming, a new email was sent. | إذا كان الحساب بحاجة إلى تأكيد، فقد تم إرسال رسالة جديدة. |
| `auth.emailConfirmed` | The email is confirmed. You can sign in now. | تم تأكيد البريد الإلكتروني. يمكنك تسجيل الدخول الآن. |
| `auth.resetSent` | If an account matches, a link to choose a new password was sent to its email. | إذا وُجد حساب مطابق، فقد تم إرسال رابط اختيار كلمة مرور جديدة إلى بريده الإلكتروني. |
| `auth.linkInvalid` | This link is no longer valid. You can ask for a new one. | هذا الرابط غير صالح أو انتهت مدته. يمكنك طلب رابط جديد. |
| `auth.passwordSaved` | The password was saved. You can sign in now. | تم حفظ كلمة المرور. يمكنك تسجيل الدخول الآن. |
| `auth.sessionExpired` | The session ended. Please sign in again. | انتهت جلسة الدخول. يرجى تسجيل الدخول مرة أخرى. |
| `auth.staySignedIn` | Stay signed in on this device | حفظ الدخول على هذا الجهاز |
| `auth.forgotPassword` | Forgot your password? | نسيت كلمة المرور؟ |

The final Arabic wording goes through the owner's review against `arabic-copy-guide.md` before it ships.
Validation messages for the new codes (`name.*`, `password.mismatch`, `terms.required`) are added to the
`validation` namespace in both languages the same way.
