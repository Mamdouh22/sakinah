# Design-System Gaps for the Accounts Slice

**Status**: All 10 gaps (G30 to G39) approved by the owner on 2026-12-10, as proposed, with no changes. Approved
values go into the theme file before the component that depends on each is built. Numbering continues from the foundation slice (G1 to G29, see
[../001-foundation-shell/design-system-gaps.md](../001-foundation-shell/design-system-gaps.md)).

**Source read**: `design/screens/client-auth-web.dc.html`, `auth-web.dc.html`, `forgot-password-web.dc.html`,
`reset-password-web.dc.html`, `therapist-auth-web.dc.html`, the foundation gaps and components, brief sections 7, 8, 10.

**Why this file exists**: Constitution VII says a new pattern is added to the design system first. `design-system/`
and `design/` are frozen (CLAUDE.md), so each gap is decided here and approved values go into the theme file. Arabic
copy in the designs uses feminine forms and role nouns; that is handled by FR-037 and the Arabic copy guide, not
listed again here. All new components reuse foundation tokens and components (Field, Button, Checkbox, Alert, Card,
Icon, Ltr).

| # | Gap | What the designs show now | Proposed answer |
|---|-----|---------------------------|-----------------|
| G30 | One sign-in screen for every role | A chooser screen ("I am a client / I am a professional"), then separate client and professional sign-in screens | Drop the chooser and the separate screens. One sign-in screen; the role decides where the person lands. A professional who has no account yet is pointed to the application in the next slice, not here |
| G31 | Field that takes an email **or** a mobile number, and left-to-right values in a right-to-left page | Label "email or mobile number", no rule for text direction of typed values | Same Field component. The value is always left-to-right and aligned to the start edge (an email or number is not mirrored). Placeholder shows the two forms. Error text stays in the page direction. The mobile may be typed with Arabic-Indic digits and is shown back in Western digits |
| G32 | Show and hide password | Not specified; plain password fields | An icon button at the end edge inside the field, 44px hit area, `aria-pressed`, label "Show password" / "Hide password". Default hidden. Reverts to hidden after submit and when the page is left |
| G33 | Password rule hint | "8 characters at least" only | Hint under the field states the whole rule: "At least 8 characters, with letters and digits" (Arabic from the copy guide). Shown always, turns to the error text on failure |
| G34 | "Stay signed in" row and terms row | "I accept the terms and privacy policy" tick with no link treatment; no stay-signed-in | Checkbox (G11) rows, 44px high. "Stay signed in" sits under the password with its label. The terms label contains two inline links (terms, privacy) that keep a 44px target and open in the same tab; link wording is a translated phrase with slots, not concatenated pieces |
| G35 | Sign-in and sign-up layout | Both forms side by side on one desktop screen, sign-up long | Two separate screens (`/sign-in`, `/sign-up`), each a single centred card, same width rule at every breakpoint (card max width 480, gutters 16/24/48 from G2). Cross links under the card ("No account yet? Create one" / "Already have an account? Sign in"). Tablet and desktop do not show two columns |
| G36 | Alert with actions, and the state alerts this slice needs | Alert exists with message only | Alert gains an optional row of text links under the message (44px targets). States: pause (warning), unconfirmed email with resend, already registered with sign in and reset links, link no longer valid with a new-link action, session ended, password saved, email confirmed, check your email. Error and warning alerts are announced politely (`aria-live`), success alerts too. No colour-only meaning (icon plus text) |
| G37 | Link landing pages | A reset form only. Button text "save and sign in" | **Confirm email** page: a short explanation, one primary button, and a result state. **Link no longer valid** page: message and one button to request a new link. Reset page button reads "Save password" because the person is sent to sign-in afterwards, not signed in (R-14). All three use the centred card of G35 |
| G38 | Landing pages for the three roles | Only the client and professional workspace designs, no admin | Each landing page is the foundation placeholder inside its existing shell, with the person's name and the area name (FR-033). The admin area has a minimal shell: header with the name, a sign-out control, no sidebar or bottom bar, since it has no navigation yet. Nothing in it is linked from public pages |
| G39 | Transactional email look | No email design | A single-column email, 560 wide maximum, logo at the top, one card, one primary button, validity line, support line, footer. Colours and type come from the theme tokens read in code (not CSS variables, which email clients do not support), mirrored for Arabic with `dir="rtl"`. Plain-text copy always included. Button has a 44px minimum height and a visible text link fallback below it |

## Not gaps (checked)

- Required-field markers, error text below the field after leaving it or on submit, error colour, focus ring: already
  specified in the design system and built in the foundation slice.
- The foundation language switcher is reused on the auth screens (top of the page, as in the public header).
- Loading state on the submit buttons: G29.
- The earlier chooser, therapist sign-up and the therapist's separate sign-in are professional-onboarding screens and
  belong to the next slice.
