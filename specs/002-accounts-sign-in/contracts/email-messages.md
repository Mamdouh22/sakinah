# Contract: Emails

Three emails, each built from the translation files (`email` namespace) in the language of the page where the
request was made, in plain text and HTML. Gender-neutral. Western digits. Colours and type come from
`src/theme/tokens.ts` (the HTML cannot use CSS variables) so no colour is hard-coded (G39). Arabic is right to left
with `dir="rtl"`; English is left to right.

Every email has: the Sakinah name, one short paragraph, one button, the validity line, "ignore this email if it was
not requested", and a support line using the contact details the brief names (`[support contact]` until supplied).
A plain-text copy shows the full link. No password and no mobile number appears in any email.

| Email | Sent when | To | Link | Valid |
|-------|-----------|----|------|-------|
| Confirm your email | Sign-up, resend | The sign-up email | `APP_BASE_URL/<locale>/confirm-email?token=…` | 24 hours, single use, newer replaces older |
| Reset your password | Forgot password, known account | The account's email, whichever identifier was typed | `APP_BASE_URL/<locale>/reset-password?token=…` | 1 hour, single use, newer replaces older |
| Password changed | Reset completed | The account's email | None; points to forgot-password if not requested | n/a |

**Link rule**: links are built with the foundation locale-prefix rule. Arabic, the default, has no prefix; English uses `/en`. `<locale>` in the table above means that rule, not a literal `/ar`.

## Draft copy

| | English | Arabic |
|--|---------|--------|
| Confirm subject | Confirm your email for Sakinah | تأكيد البريد الإلكتروني في سكينة |
| Confirm body | Please confirm your email to finish creating the account. | يرجى تأكيد البريد الإلكتروني لإتمام إنشاء الحساب. |
| Confirm button | Confirm email | تأكيد البريد الإلكتروني |
| Confirm validity | The link works for 24 hours. | الرابط صالح لمدة 24 ساعة. |
| Reset subject | Reset your Sakinah password | إعادة تعيين كلمة المرور في سكينة |
| Reset body | A request was made to choose a new password for this account. | تم طلب اختيار كلمة مرور جديدة لهذا الحساب. |
| Reset button | Choose a new password | اختيار كلمة مرور جديدة |
| Reset validity | The link works for 1 hour and only once. | الرابط صالح لمدة ساعة واحدة ولمرة واحدة فقط. |
| Changed subject | Your Sakinah password was changed | تم تغيير كلمة المرور في سكينة |
| Changed body | The password for this account was changed. If this was not requested, please reset the password now and contact support. | تم تغيير كلمة المرور لهذا الحساب. إذا لم يتم ذلك بطلب منك، يرجى إعادة تعيين كلمة المرور فورًا والتواصل مع الدعم. |
| Not requested | If this was not requested, you can ignore this email. | إذا لم يتم طلب ذلك، يمكنك تجاهل هذه الرسالة. |

## Transports

| `EMAIL_TRANSPORT` | Where it goes | When |
|-------------------|---------------|------|
| `dev-file` | `.dev-mail/` files, shown at `/dev/mailbox`, latest per address at `/api/dev/mailbox?to=` (development and preview only; 404 in production) | Local work, Playwright tests, preview deployments |
| `resend` | Resend, from `EMAIL_FROM` | Production, and local only when testing real delivery |

Sending is always after the response (`after()`), so timing does not reveal whether an account exists. A send
failure is logged without the address or link, and the person can use the resend control.
