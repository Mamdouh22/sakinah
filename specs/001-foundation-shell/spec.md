# Feature Specification: Foundation Shell and Shared Building Blocks

**Feature Branch**: `001-foundation-shell`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "Foundation slice for Sakinah: project setup, design tokens, bilingual setup (Arabic default, English supported, RTL and LTR, remembered language switcher, translation files), responsive layout shell (header, professional and client navigation collapsing to a bottom bar on mobile, breakpoints 360/768/1280), shared components (buttons, fields, custom dropdown, status pills, cards, alerts, calendar week strip), shared validation module with Arabic and English messages, Africa/Cairo date and EGP money helpers (money as integer piastres). Out of scope: any booking, billing, account or database feature. Result: a running app showing every shared component in both languages and both directions at the three widths, with tests for validation and date/money helpers."

## Clarifications

### Session 2026-12-09

- Owner decisions applied before questioning: week starts Sunday; gallery only in development and preview builds and never indexed; professional bottom bar of 4 (calendar, bookings, clients, More) with the rest in a More sheet, client bar of 5; added checkbox, radio, toggle, textarea with counter, file upload, dialog, stepper, segmented control and responsive table; heat month, timeline, star rating and favorite heart deferred; alert action and non-dismissible variants; Egyptian mobile rule and login identifier rule; Arabic verbal-noun buttons, «يمكنك» and an approval copy guide; browser support matrix; SC-007 automated.

- Q: Which single stored form should every Egyptian mobile number be normalised to? → A: `+201XXXXXXXXX` stored, local `01XXXXXXXXX` shown to users, normalised at one entry point used by login lookup, uniqueness check and storage.

- Q: Which 8 entries make up the professional navigation? → A: Calendar, bookings, clients on the bar plus More; More sheet holds professional profile, working hours, referral links, commission and statements, settings and policies.

- Planning decisions 2026-12-09: bottom bar from 360 to 1279 and sidebar from 1280; field edge colour `#828C86`, hint grey `#5F6B65`, text on sage `#14281E`; role nouns avoided in neutral Arabic (FR-007d); browser support relaxed from iOS 16 to iOS 16.4 and later; language memory is covered by a test that picks English and reopens at the root address.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Browse the component gallery in either language and direction (Priority: P1)

A product owner, designer or developer opens the running app and sees one reference page that shows every shared component (buttons, fields, custom dropdown, status pills, cards, alerts, calendar week strip) in all of its states. They switch between Arabic and English and watch the whole page, including arrows, chevrons and the week strip, mirror correctly. They resize to phone, tablet and desktop widths and confirm nothing breaks.

**Why this priority**: This is the slice's stated result. Every later slice builds on these components, and this page is how the owner approves them before anything depends on them.

**Independent Test**: Open the gallery at 360, 768 and 1280 pixel widths in Arabic and in English. Every component appears, looks like the design system, and the page never scrolls sideways.

**Acceptance Scenarios**:

1. **Given** a first-time visitor with no saved choice, **When** they open the app, **Then** it is shown in Arabic, right-to-left.
2. **Given** the gallery in Arabic, **When** the visitor switches to English, **Then** all copy changes to English, the layout mirrors to left-to-right, and directional icons point the correct way.
3. **Given** the gallery at any of the three widths in either language, **When** the page is viewed, **Then** no horizontal page scroll appears and no content is clipped or overlapping.
4. **Given** each component, **When** it is shown in the gallery, **Then** all of its states from the design system are visible (for example default, focus, disabled, error for fields; each status for pills; each tone for alerts).

---

### User Story 2 - Language choice is remembered (Priority: P1)

A visitor changes the language from the switcher in the header. When they return later or open another page, the app is still in the language they chose.

**Why this priority**: The brief requires that the choice is remembered; every later screen depends on language being resolved the same way.

**Independent Test**: Switch to English, close and reopen the app, and confirm it opens in English; clear the saved choice and confirm it opens in Arabic.

**Acceptance Scenarios**:

1. **Given** the visitor switches to English, **When** they navigate to another page or reload, **Then** the app stays in English.
2. **Given** the visitor returns after closing the browser, **When** they open the app, **Then** it opens in their last chosen language.
3. **Given** a visitor who chose English, **When** they open a fresh page at the root address, **Then** it opens in English, even though the browser's own language preference plays no part in choosing the language.
4. **Given** the switcher on a narrow screen, **When** the header collapses into a menu, **Then** the switcher is still reachable and operable.

---

### User Story 3 - Navigate the layout shell on any device (Priority: P2)

A visitor sees a header and, in the client and professional areas, a side navigation. On desktop the navigation sits beside the content on the reading-start side. On mobile it becomes a bottom bar. The client and the professional each have their own navigation set. Navigation entries lead to placeholder pages, since no real feature exists yet.

**Why this priority**: Every later slice drops its screens into this shell, but the gallery can be reviewed without it.

**Independent Test**: Open a client-area and a professional-area placeholder page at each width in both directions and confirm the navigation is in the right place and fully usable by touch and keyboard.

**Acceptance Scenarios**:

1. **Given** a desktop width, **When** a client-area page is shown, **Then** the client sidebar is visible beside the content, on the right in Arabic and on the left in English.
2. **Given** a width below 1280, **When** the same page is shown, **Then** the sidebar is replaced by a bottom bar with the same entries and the active entry is clearly marked.
3. **Given** the professional area, **When** it is shown, **Then** it displays the professional's own navigation set, not the client's.
4. **Given** a keyboard-only user, **When** they tab through the shell, **Then** focus moves in a logical order, is always visible, and every control is operable.

---

### User Story 4 - Shared validation gives consistent messages (Priority: P2)

A user filling a field that breaks a rule sees an error message in the current language, in the same wording wherever that rule applies. Developers get one place where each rule and its two messages live.

**Why this priority**: The constitution requires one shared validation module. Later slices reuse it, but the gallery's field states depend on it only lightly.

**Independent Test**: Run the validation tests; each rule returns pass or fail for valid and invalid inputs and gives a message in both Arabic and English.

**Acceptance Scenarios**:

1. **Given** an invalid input for any rule, **When** validation runs, **Then** it fails with a message in the current language.
2. **Given** the same rule, **When** the language changes, **Then** the message changes to the other language with the same meaning.
3. **Given** the gallery's field examples, **When** an invalid value is entered, **Then** the field shows the error state with that message.

---

### User Story 5 - Dates and money display correctly for Egypt (Priority: P2)

Wherever a date, time or price appears, it uses Cairo time, the Egyptian pound and Western digits, in both languages. Money is held as whole piastres so that no rounding error ever appears.

**Why this priority**: Booking and billing slices depend on these helpers being right, and errors here are expensive to find later.

**Independent Test**: Run the helper tests, including daylight-saving transition dates and large and small amounts, and see the expected displays in both languages.

**Acceptance Scenarios**:

1. **Given** a stored UTC moment, **When** it is displayed, **Then** it shows the correct Cairo local date and time, including on days when Egypt's clock changes.
2. **Given** an amount in piastres, **When** it is displayed in Arabic or English, **Then** it shows with Western digits followed by «جنيه» in Arabic (for example «135 جنيه») or "EGP" in English, and inside the price entry field the Arabic form is «ج.م».
3. **Given** a price entered in pounds, **When** it is converted for storage, **Then** it becomes an exact whole number of piastres.
4. **Given** a time inside Arabic text, **When** it is shown, **Then** it reads left-to-right and is not reordered.

---

### Edge Cases

- A visitor's browser prefers English but they have never chosen a language: the app still opens in Arabic.
- Saved language choice is unreadable or holds an unsupported value: fall back to Arabic.
- Long English or Arabic labels in buttons, pills, navigation entries and dropdown options: text wraps or truncates without breaking layout or hiding meaning.
- Widths between and beyond the three reference widths (for example 320, 600, 1024, 1920): layout stays usable with no horizontal page scroll.
- Dropdown with many options, with none, or with a very long option: it scrolls or wraps and stays operable by keyboard and touch.
- Calendar week strip across a month or year boundary, and across a clock-change day.
- Money values of zero, one piastre, and very large amounts; negative values only where a reversal needs them.
- Text zoom to 200% and larger system font sizes: layout remains usable.
- Missing translation key: the gallery shows a visible failure in development and tests fail, rather than silently showing a key or another language.

## Requirements *(mandatory)*

### Functional Requirements

**Project and tokens**

- **FR-001**: The system MUST run as a web app with a minimal home page at `/` (the product name, the language switcher and one short line), marked noindex until launch, and placeholder shell pages. The component gallery MUST be reachable only in development and preview builds (FR-023a).
- **FR-002**: The system MUST define every colour, type size, spacing, radius and size value once as a design token taken from the design system and the prototype stylesheet, and every component MUST use only those tokens. No colour is hard-coded.
- **FR-003**: The system MUST provide one light theme only.

**Language and direction**

- **FR-004**: The system MUST support Arabic and English, with Arabic as the default for any visitor with no saved choice.
- **FR-005**: The system MUST lay out right-to-left in Arabic and left-to-right in English, mirroring navigation position, arrows, chevrons, the calendar and the week strip.
- **FR-006**: The system MUST provide a language switcher in the header, and it MUST remember the choice across visits.
- **FR-007**: All user-visible text MUST come from translation files with an entry in both languages. Copy MUST be gender-neutral in both languages, and no text is hard-coded in components.
- **FR-007a**: In Arabic, buttons MUST use the verbal noun and not the imperative, and sentences addressing the user MUST use «يمكنك».
- **FR-007d**: Arabic copy MUST avoid singular role nouns for people. It addresses the user through «حسابك» and «ملفك», uses «عملاؤك» only inside sentences, and uses the plural «المختصون» where a role noun is needed. A group noun that implies Sakinah provides the sessions MUST NOT be used.
- **FR-007b**: All Arabic copy MUST follow the approved Arabic copy guide ([arabic-copy-guide.md](arabic-copy-guide.md), approved 2026-12-09), which states the rules in FR-007a, FR-007d and FR-007e with approved examples for buttons, navigation, hints, errors, alerts, status pills and headings. A change to a rule is made in the guide and in this spec together.
- **FR-007e**: Arabic copy MUST NOT make a professional the subject of a sentence; it uses a noun or the passive instead. Arabic copy MUST use «بيان» for the commission statement, and the rejected-receipt status MUST read «إيصال غير مطابق».
- **FR-008**: The system MUST show digits as Western digits in both languages, and the translation files MUST contain no Arabic-Indic digits, checked automatically.
- **FR-009**: Times, codes and handles shown inside Arabic text MUST stay left-to-right.
- **FR-010**: The system MUST report a missing or empty translation in either language as a failure in automated checks.

**Layout shell**

- **FR-011**: The system MUST provide a responsive shell with a header and two navigation sets, one for professionals and one for clients, with entries leading to placeholder pages.
- **FR-012**: From 1280 pixels wide the navigation MUST appear as a sidebar. Below 1280 pixels, down to 360, it MUST become a bottom bar. The header and language switcher MUST collapse into a menu on narrow screens.
- **FR-012a**: The professional navigation has 8 entries: calendar, bookings, clients, professional profile, working hours, referral links, commission and statements, and settings and policies. On mobile its bottom bar MUST show 4 items: calendar, bookings, clients and More. The other 5 entries MUST sit in a More sheet. The client navigation has 5 entries and its bottom bar MUST show all 5.
- **FR-012b**: The active entry MUST be marked in the bottom bar, in the sidebar and inside the More sheet, and the More item MUST show as active when the current page is one of its entries.
- **FR-013**: The shell MUST use the reference widths 360, 768 and 1280 and MUST work at every width in between and above.
- **FR-014**: No shell page or gallery page may scroll horizontally at any width, in either direction.

**Shared components**

- **FR-015**: The system MUST provide buttons in every variant and state the design system defines.
- **FR-016**: The system MUST provide text fields and other form fields with visible labels, hint text, and default, focus, disabled and error states.
- **FR-017**: The system MUST provide a custom dropdown. Browser-native select, date and time pickers MUST NOT be used.
- **FR-018**: The system MUST provide status pills for exactly these seven statuses: awaiting «بانتظار الدفع», review «قيد المراجعة», confirmed «مؤكد», receipt mismatch «إيصال غير مطابق», expired «انتهت المهلة», cancelled «ملغي» and completed «مكتمل». Pills MUST come in four tones (neutral, ok, warn, bad), all shown in the gallery, with colour and text together, never colour alone. «مكتمل» as the label of a full day and «إجازة» belong to the week strip, not to the status pill.
- **FR-019**: The system MUST provide cards and alerts in each tone the design system defines. Alerts MUST also come in a variant with an action button and a variant that cannot be dismissed.
- **FR-020**: The system MUST provide a calendar week strip that starts on Sunday, mirrors with direction and works by touch.
- **FR-020a**: The system MUST provide a checkbox, a radio, a toggle, a textarea with a character counter, a file upload field, a dialog, a stepper, a segmented control, and a table that becomes stacked cards on mobile widths. Each MUST meet FR-021 and show all of its states in the gallery.
- **FR-020b**: The heat month, timeline, star rating and favorite heart are out of scope for this slice.
- **FR-021**: Every component MUST be operable by keyboard and touch, have labelled controls, show a visible focus indicator, and have touch targets of at least 44 pixels. 36 pixels is allowed only as a non-interactive dense row height; every button and every control inside a row keeps a 44-pixel hit area.
- **FR-022**: Where the design system lacks a pattern or a mobile or left-to-right variant a component needs, the gap MUST be recorded and raised for the design system to be updated first, not invented in the component.

**Gallery**

- **FR-023**: The system MUST provide a gallery page that shows every shared component and each of its states, in both languages and both directions, and lets the viewer switch language from the header.
- **FR-023a**: The gallery MUST exist only in development and preview builds. It MUST NOT be deployed to production, and it MUST NOT be indexed by search engines.
- **FR-024**: The gallery MUST NOT contain any booking, billing, account or database feature.

**Validation**

- **FR-025**: The system MUST hold all validation rules in one shared module, each with a message in Arabic and in English, and no other place may define a rule.
- **FR-026**: The module MUST include the rules the brief fixes for this slice's field types: Egyptian mobile number, email, password (at least 8 characters with letters and digits), required values, and a login identifier. Further rules are added by later slices in the same module.
- **FR-026a**: The Egyptian mobile rule MUST accept 11 digits starting 010, 011, 012 or 015, and MUST also accept the same number with the +20 prefix or in the local form with a leading 0, and no other prefix. It MUST convert Arabic digits to Western digits before checking, and MUST produce one normalised form for storage whatever form was typed: `+201XXXXXXXXX`. Users MUST see the local form `01XXXXXXXXX`. Normalisation MUST happen at a single entry point, and the login lookup, the uniqueness check and every stored value MUST use that same normalised form.
- **FR-026b**: The login identifier rule MUST accept either a valid email or a valid Egyptian mobile number, and reject anything else with a message in the current language.
- **FR-027**: Validation messages MUST appear in the language the user currently has selected and use the error styling of the design system.

**Dates and money**

- **FR-028**: The system MUST convert and display stored UTC times in `Africa/Cairo`, resolved by zone name, correct across clock changes.
- **FR-029**: The system MUST store and calculate money only as whole piastres. Conversion to and from pounds MUST be exact, with no floating-point rounding errors.
- **FR-030**: The system MUST display money with Western digits and the currency wording of the current language: the amount followed by «جنيه» in Arabic (for example «135 جنيه») and "EGP" in English.
- **FR-030a**: The money helper MUST also provide a compact variant that writes «ج.م» in Arabic, and it MUST be used only inside the price entry field. English keeps "EGP" in the compact variant.

**Browser support**

- **FR-007c**: The system MUST work in the last two versions of Chrome, Edge, Firefox and Samsung Internet, and in Safari on iOS 16.4 and later. Automated acceptance checks run in Chromium, Firefox and WebKit (with an iPhone profile) as stand-ins; Samsung Internet and real iOS devices are not covered by automated checks.

**Tests**

- **FR-031**: The system MUST include automated tests for every validation rule (valid and invalid, both languages) and for the date and money helpers, including clock-change days, zero, one piastre and large values.

### Key Entities *(include if feature involves data)*

- **Design token**: A named value (colour, type, spacing, radius, size) from the design system. All components reference tokens, never raw values.
- **Translation entry**: A named piece of copy with an Arabic and an English text. Both are required.
- **Validation rule**: A named check on a value, with an Arabic and an English failure message.
- **Money amount**: A whole number of piastres with currency EGP.
- **Calendar day**: A date in Cairo time, derived from a UTC moment.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of shared components appear in the gallery, each with every state the design system defines.
- **SC-002**: The gallery and every shell page show no horizontal page scroll at 360, 768 and 1280 widths, in Arabic and English (12 combinations, counting each page set).
- **SC-003**: A first-time visitor sees Arabic; a returning visitor sees their last chosen language 100% of the time.
- **SC-004**: Switching language changes every visible string and mirrors the layout in under 1 second, with no string left in the previous language.
- **SC-005**: Every visible string has both an Arabic and an English entry; an automated check reports zero missing entries.
- **SC-006**: Every interactive control can be reached and operated by keyboard alone, and every touch target is at least 44 pixels.
- **SC-007**: An automated check fails the build on any hard-coded colour value, and on any arbitrary type-size, spacing, radius or size value not backed by a token, in the product code, and passes with zero. A review of all shared components finds zero patterns absent from the design system.
- **SC-008**: Validation, date and money tests all pass, including clock-change dates, with zero rounding differences on an exhaustive set of whole-pound and piastre conversions.
- **SC-009**: The owner can review the full component set in both languages, directions and widths from one page in a single sitting without developer help.

## Assumptions

- The technology stack is fixed by the brief and the constitution and is chosen in the planning step, not here.
- The design system and the prototype stylesheet are the source for tokens. Where they differ, the design system wins and the difference is noted for the owner.
- The design system does not yet cover left-to-right layouts, mobile variants, a language switcher, or gender-neutral wording (brief section 10). The foundation slice needs these and raised each gap per FR-022; the owner decided all of them on 2026-12-09 (see design-system-gaps.md).
- Arabic and English copy for the gallery is written fresh in neutral wording; prototype Arabic wording is used for reference only.
- The shell navigation lists only entries for slices that exist later and leads to placeholder pages; none is functional.
- The gallery is a reference page for the owner and team. It is available only in development and preview builds.
- The week strip and every calendar start the week on Sunday, as the design system specifies.
- Supported browsers are the last two versions of Chrome, Edge, Firefox and Samsung Internet, and Safari on iOS 16.4 and later. Other browsers are not tested.
- The heat month, timeline, star rating and favorite heart are deferred to the slices that use them.
- Times use the 12-hour format the design system defines (ص and م in Arabic, AM and PM in English) with Western digits, and ranges use an en dash. Money is written with the word «جنيه» after the amount in Arabic (for example «135 جنيه») and as "EGP" in English, everywhere except the price entry field. The compact «ج.م» form is used only inside the price entry field, where the design system specifies it.
- Language choice is stored on the device; no account is needed.
- Out of scope: booking, billing, accounts, authentication, database and any server-stored data.
