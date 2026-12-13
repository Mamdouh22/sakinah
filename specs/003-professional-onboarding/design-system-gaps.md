# Design-System Gaps for the Professional Onboarding Slice

**Status**: G40 to G49 **approved by the owner on 2026-12-13**. Each approved value is still written into the theme file by the task that first needs it (T049, T061, T077, T100). Numbering continues from slice 002 (G30 to G39). Approved values
go into the theme file before the component that depends on each is built (Constitution VII). `design/` and
`design-system/` are frozen (CLAUDE.md) and are not edited.

**Source read**: `design/screens/therapist-signup-web`, `therapist-pending-web`, `therapist-needs-info-web`,
`therapist-rejected-web`, `therapist-approved-web`, `admin-applications-web` (layout, copy and states only), the
foundation components (`Field`, `Checkbox`, `FileUpload`, `Alert`, `Card`, `StatusPill`, `Table`, `Dialog`, `Textarea`,
`Dropdown`), and slice 002's gaps G30 to G39.

**Words in the designs that the spec already replaces** (FR-034, not gaps): feminine Arabic forms, "therapist"-only
wording, "two working days", the free-text "+ new specialty" chip, and the line saying a missing licence is shown
publicly. They are replaced in the translation files, not in the frozen designs.

| # | Gap | What the designs show now | Proposed answer |
|---|-----|---------------------------|-----------------|
| G40 | Application form layout at 360, 768 and 1280 | One desktop layout; no phone or tablet | A single column at 360. At 768 and 1280 a centred card up to 720 wide with two columns only for short pairs (email and mobile, password and confirmation); sections with headings: account, professional details, documents, terms. Same gutters as G2/G35. Not a wider copy of the sign-up card |
| G41 | Fixed-list multi-select (specialties) | Chips with a free-text "+ new" chip | A group of checkable chips from the eight-entry list, each a 44px target with a visible check, `role="group"` and a legend, and a counter "2 of 5 chosen". No typing, no "add" chip. Built from the Checkbox pattern so keyboard and screen readers work. Selected state is icon plus fill, not colour alone |
| G42 | File field with several files and per-file state | One preview box per file | `FileUpload` gets a list mode: one row per chosen file with name, size, a state (choosing, uploading with a progress label, ready, error), a remove button (44px), and an inline error below the row. The identity field takes exactly one; certificates up to five with an "Add another" button. Announces name, size and error through `aria-live` (US7 scenario 3). Names shown only while choosing; stored documents show "Identity document" or "Certificate 2" |
| G43 | Status page panels for applicant and rejected accounts | Three separate wide screens | One centred card family at every width (like G35) with a status icon, a heading, the lines (date received, answer time, notified email), and at most one primary action. Panels: under review, needs more information, rejected. The admin's message or reason sits in a quoted block with the label "Message from the review team" or "Reason". Gender-neutral, names the professional by type |
| G44 | Minimal shell for the applicant area | Full workspace shell | Same minimal shell as the admin area (G38): logo, the person's name, language switcher, sign-out. No sidebar, no bottom bar. Nothing links to the workspace |
| G45 | Information alert for "a client account cannot apply" | Not shown | Existing `Alert` (info) with two text links ("Sign out", "Back to your account"), per G36. No new component |
| G46 | Admin applications list at 360 and 768 | One desktop table | Table at 1280. At 768 the table drops the specialties column into a second line. At 360 each row is a stacked card with the status pill first, then name, years, specialties, date. Filter by status as a segmented control that scrolls on 360 (existing `SegmentedControl`) |
| G47 | Admin review screen and checklist | Desktop two-panel view | One column at 360 and 768; two columns at 1280 (details and documents left, checks and decision right, mirrored in LTR). The checklist has two `Checkbox` rows: "Identity matches the name" (always) and "Licence is valid for the professional type" (only when a number was entered, with the number shown and the licence type the type requires). Three decision buttons with the reason box appearing for "needs more information" and "reject". The reason box shows the applicant's language and a 10 to 500 counter |
| G48 | Document viewer link | Image preview inline | Each document is a row with kind, type, size and an "Open" text link that opens the redirect in a new tab. No inline preview in this slice (an inline preview would put the short-lived address into the page). A replaced document is shown with a "Replaced" tag in the history only |
| G49 | Verification badge | Not designed | A small icon-plus-label mark next to the name (icon `verified`, label "Verified licence" with an accessible name), neutral token colours, never alone as the only signal. Component `VerificationBadge` takes the derived boolean. Appears in this slice on the workspace landing and the admin review screen only (spec Assumptions) |

## Not gaps (checked)

Buttons, fields, checkboxes, the alert, the status pill, the card, the dialog, the textarea and the dropdown (for the
single-value professional type) exist and are reused unchanged. Icons come from the existing icon font. Colours, type and
spacing come from tokens. Email layout is G39 from slice 002.
