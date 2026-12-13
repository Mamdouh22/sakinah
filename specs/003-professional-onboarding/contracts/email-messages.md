# Contract: Emails (slice 003)

Four emails, built with slice 002's frame (`renderFrame`, G39) from the `email` namespace of the translation files, in
plain text and HTML, Western digits, gender-neutral, dates and times in `Africa/Cairo`. Same rules as slice 002's
[email-messages.md](../../002-accounts-sign-in/contracts/email-messages.md): colours come from `src/theme/tokens.ts`,
Arabic is right to left, a plain-text copy shows the full link.

**Never inside any email**: a password, a document, a document link, a licence number, an identity number, a mobile
number, or the applicant's name in the admin email (FR-028 scenario 4, US5 scenario 7). A test builds each email from a
fixture that contains such values and checks none appears.

| Email | Event key | To | Language | Button link | Sent when |
|-------|-----------|----|----------|-------------|-----------|
| Application waiting | `application_ready` | `ADMIN_NOTIFICATION_EMAIL` | Arabic (the one admin reads Arabic; follow-up if a team needs a setting) | `/admin/applications` | An application becomes reviewable or is resubmitted |
| Application approved | `application_approved` | The account's email | The applicant's preferred language | `/sign-in` | Approval committed |
| More information needed | `application_needs_info` | The account's email | The applicant's preferred language | `/application/update` | "Needs more information" committed |
| Application not approved | `application_rejected` | The account's email | The applicant's preferred language | `/application/reapply` | Rejection committed |

Links use the foundation locale-prefix rule (Arabic no prefix, English `/en`). The sign-in link in the approved email is
the plain sign-in page, not a one-time link, so there is nothing to expire.

## Sending rules

- Each event has one `notification_records` row, unique on `(event, application_id, version_no)`. The row is written in
  the decision's transaction as `queued`; the email is sent **after the response** and the row becomes `sent` or
  `failed` (R-07 in the research file). A failure stores a short code only.
- A failed email never changes, blocks or repeats a decision; the status page shows the outcome (FR-030).
- No SMS or WhatsApp (FR-031). The existing "no SMS" source test continues to pass.

## Draft copy

Arabic wording avoids role nouns and gendered forms (copy guide rule 6); the professional's type is read from the
application, never typed into the copy. These are drafts for the content owner.

| | English | Arabic |
|--|---------|--------|
| Waiting subject | A professional application is waiting for review | يوجد طلب انضمام بانتظار المراجعة |
| Waiting body | A new application is ready to review. Open the applications screen to see it. | يوجد طلب انضمام جديد جاهز للمراجعة. افتح شاشة الطلبات للاطلاع عليه. |
| Waiting button | Open applications | فتح الطلبات |
| Approved subject | Your Sakinah application was approved | تمت الموافقة على طلبك في سكينة |
| Approved body | Your application was approved. You can sign in and open your workspace. | تمت الموافقة على طلب الانضمام. يمكنك تسجيل الدخول وفتح مساحة العمل. |
| Approved button | Sign in | تسجيل الدخول |
| Needs-info subject | We need a little more information | نحتاج إلى معلومات إضافية |
| Needs-info body | To continue reviewing your application, please see the message below and update your application. | لمتابعة مراجعة طلب الانضمام، يرجى الاطلاع على الرسالة التالية وتحديث الطلب. |
| Needs-info label | Message from the review team | رسالة من فريق المراجعة |
| Needs-info button | Update application | تحديث الطلب |
| Rejected subject | About your Sakinah application | بخصوص طلبك في سكينة |
| Rejected body | We could not approve your application this time. The reason is below. You can apply again at any time. | لم نتمكن من الموافقة على الطلب هذه المرة. السبب موضح أدناه. يمكن تقديم طلب جديد في أي وقت. |
| Rejected label | Reason | السبب |
| Rejected button | Apply again | تقديم طلب جديد |

The reason or message is the admin's own text, inserted escaped and as written, in a quoted block. The application-received
confirmation is slice 002's confirmation email; there is no separate "received" email (Q5).
