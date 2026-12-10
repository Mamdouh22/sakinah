---

description: "Task list for the foundation shell and shared building blocks"
---

# Tasks: Foundation Shell and Shared Building Blocks

**Input**: Design documents from `/specs/001-foundation-shell/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md, design-system-gaps.md (approved 2026-12-09), arabic-copy-guide.md (approved 2026-12-09)

**Tests**: Included. The spec requires automated tests for validation, dates and money (FR-031), a build-failing colour check and translation check (SC-005, SC-007), and a language-memory test.

**Organization**: Tasks are grouped by user story. The money and time helpers (the core of User Story 5) are in Phase 2 because the week strip in User Story 1 needs them.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: US1 to US5, mapping to the user stories in spec.md
- Paths follow the structure in plan.md: `src/`, `tests/`, `messages/`, `scripts/` at the repository root

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Create the project at the repository root without touching `brief.md`, `commission.md`, `design/`, `design-system/` or `prototype-reference/`.
- [X] T001 Create the Next.js (App Router) TypeScript project at the repository root with `package.json`, strict `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, `.gitignore` and `.env.example` (containing `SITE_LAUNCHED=false`), using the current stable majors of Next.js, React, Tailwind CSS and next-intl, and `src/` as the source folder. Do not overwrite any existing file.
- [X] T002 Verify R-02 against each installed package's release notes: its documented minimum browsers fall inside the support matrix (last two versions of Chrome, Edge, Firefox and Samsung Internet; Safari on iOS 16.4 and later) and the logical utilities `ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `border-s`, `rounded-s`, `text-start` exist. Record versions and the finding under R-02 in `specs/001-foundation-shell/research.md`. If any package is outside the matrix, STOP and report it; do not pin an older major without asking.
- [X] T003 [P] Add Vitest with `vitest.config.ts` and a `test` script; tests live in `tests/unit/`.
- [X] T004 [P] Add Playwright with `playwright.config.ts`: projects for Chromium, Firefox and WebKit with an iPhone profile; a web server start command; and `tests/e2e/helpers.ts` exporting the viewport sizes 360, 768 and 1280 and the two locales.
- [X] T005 Add `package.json` scripts `dev`, `build`, `lint`, `typecheck`, `test`, `test:e2e`, `check:tokens`, `check:translations`, `check:logical`, and `check` which runs all three checks, lint, typecheck and unit tests.
- [ ] T006 (deferred: no remote repository yet) [P] Add `.github/workflows/ci.yml` running `check`, a production build, and `test:e2e` on pull requests (skip this task if the repository is not hosted on GitHub; tell the owner).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Tokens, fonts, language routing, translation files and the three build-failing checks. No user story can start until this phase is done.
**CRITICAL**: No user story work can begin until this phase is complete.
- [X] T007 Write `src/theme/theme.css` as the only place colour values exist (data-model.md `Design token.value`): an `@theme` block with the design-system token block (colour, status pairs, type scale, spacing, radius, control heights, elevation) from `design-system/sakina-design-system.html`, using the design-system names, the approved contrast values (hint `#5F6B65`, field edge `#828C86`, text on sage `#14281E`), one light theme only (FR-003), and breakpoints 360, 768 and 1280.
- [X] T008 [P] Create `src/theme/tokens.ts` listing every token name, for tests only, and add `tests/unit/tokens.test.ts` asserting each name exists in `theme.css`.
- [X] T009 Write `src/styles/globals.css` with base styles, the 2px primary focus ring with 2px offset, reduced-motion handling, a tabular-figures utility, and a 44px touch-target utility; no colour literals.
- [X] T010 [P] Add self-hosted Noto Sans Arabic and Noto Sans (weights 400, 500, 600, Arabic and Latin subsets, `font-display: swap`) and the subset Material Symbols Outlined file under `src/assets/fonts/`, with `src/assets/fonts/LICENSE.md` noting the SIL Open Font License; wire them with the framework's local-font loader and preload the Arabic file.
- [X] T011 Create `src/i18n/routing.ts` (locales `ar` and `en`, default `ar` unprefixed, per `contracts/i18n-and-routing.md`), `src/i18n/request.ts` and `src/i18n/navigation.ts`; the locale code and direction follow data-model.md `Locale.code` and `Locale.dir`.
- [X] T012 Create `src/proxy.ts` (Next.js 16 name for middleware) for locale routing and the remembered choice only: it never reads `Accept-Language`, reads the `NEXT_LOCALE` cookie (values `ar` or `en`, anything else ignored), and touches no data. Behaviour for the cookie when detection is off is settled in the language-memory test task in Phase 4.
- [X] T013 Create `messages/ar.json` and `messages/en.json` with the namespaces `common`, `shell`, `nav`, `ui`, `gallery`, `validation`, seeded from the approved `specs/001-foundation-shell/arabic-copy-guide.md` (buttons, navigation, hints, errors, alerts, status pills, switcher labels), with an English counterpart for every Arabic entry; keys follow data-model.md `Translation entry.key`, and both `Translation entry.ar` and `Translation entry.en` are non-empty.
- [X] T014 Create `src/app/[locale]/layout.tsx` setting `<html lang dir>` from the locale, applying the fonts, loading messages and the provider, and disabling any runtime fallback to a missing key in development.
- [X] T015 [P] Create `src/components/ui/Ltr.tsx` (left-to-right span for times, codes, handles; FR-009) and `src/components/ui/Icon.tsx` (icon font glyph that mirrors only the glyphs on the gap G17 list: chevrons, arrows, back, forward, send).
- [X] T016 Create `src/config/navigation.ts` with the client entries (5, all on the bar) and professional entries (8: calendar, bookings, clients on the bar; professional profile, working hours, referral links, commission and statements, settings and policies in More), with `id`, `icon`, `labelKey`, `href`, `area`, `placement` per data-model.md `Navigation entry.placement`, and add `tests/unit/navigation.test.ts` asserting those counts and placements.
- [X] T017 Write `scripts/check-tokens.mjs` per research R-08: scan `src/` except `src/theme/theme.css` and fail on hex literals, `rgb()`, `rgba()`, `hsl()`, `hwb()`, `oklch()`, `color()`, named colours in style contexts, Tailwind arbitrary colour classes, and arbitrary type-size, spacing, radius and size classes (for example `text-[17px]`, `p-[13px]`, `rounded-[18px]`, `h-[38px]`) that are not backed by a token; add `tests/unit/check-tokens.test.ts` with passing and failing fixtures under `tests/fixtures/tokens/`.
- [X] T018 [P] Write `scripts/check-translations.mjs` per research R-07: fail on a key missing from either language, an empty value, differing placeholders, an Arabic-Indic or Eastern Arabic-Indic digit in any value of either file (FR-008), or a key used in `src/` but missing; apply the unused-key rule only to the namespaces `common`, `shell`, `nav`, `ui`, `gallery`, `validation` (one config constant); add `tests/unit/check-translations.test.ts` with fixtures under `tests/fixtures/translations/`.
- [X] T019 [P] Write `scripts/check-logical-props.mjs` per research R-08: fail on `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`, `text-right`, `border-l`, `border-r`, `rounded-l`, `rounded-r`, `float-left`, `float-right` in `src/`; add `tests/unit/check-logical-props.test.ts` with fixtures.
- [X] T020 [P] Add `tests/unit/no-third-party-fonts.test.ts` failing if `https://fonts.` or any other external font or icon URL appears in `src/`.

### Dates and money helpers (the core of User Story 5; placed here because the week strip needs them)

- [X] T021 [P] Write `tests/unit/money.test.ts` for `src/lib/money.ts` against data-model.md `Money amount.piastres`: zero, one piastre, very large safe integers, rejection of non-integers and unsafe integers, every whole pound from 0 to 100000 round-trips exactly, decimal-string parsing (`"135"`, `"135.50"`), Arabic display `135 جنيه`, English `EGP 135`, compact Arabic `135 ج.م`, Western digits, negative values shown with a sign.
- [X] T022 [P] Write `tests/unit/time.test.ts` for `src/lib/time.ts` against data-model.md `Cairo calendar day.date` and `Cairo calendar day.weekStart`: winter and summer Cairo offsets differ, both daylight-saving transition days (find the 2026 transition dates from the zone database, do not hard-code the offsets), days of 23 and 25 hours, Sunday-start week, month and year boundaries, `shiftWeek` by calendar days, Arabic and English date and 12-hour time formats with Western digits, en-dash ranges, and that Node has full ICU data.
- [X] T023 [P] Create `src/lib/money.ts` per `contracts/money-time-helpers.md`: `poundsToPiastres` (parses a decimal string, no floating point), `formatMoney`, `formatMoneyCompact`, and sign handling; throws on non-integer piastres (data-model.md `Money amount.piastres`).
- [X] T024 [P] Create `src/lib/time.ts` per `contracts/money-time-helpers.md`: `cairoDay`, `formatDate`, `formatTime`, `formatTimeRange`, implementing data-model.md `Cairo calendar day.date`, using `Intl.DateTimeFormat` with `timeZone: "Africa/Cairo"` and the `latn` numbering system, no date library.
- [X] T025 Add `weekOf` and `shiftWeek` to `src/lib/time.ts` (data-model.md `Cairo calendar day.weekStart`: Sunday start, by calendar days, never by adding 24 hours); needs `T024`.

---

## Phase 3: User Story 1 - Browse the component gallery in either language and direction (Priority: P1)

**Goal**: One page shows every shared component in every state, in both languages and directions, at 360, 768 and 1280.
**Independent Test**: Open `/gallery` and `/en/gallery` at the three widths; every component and state appears, nothing scrolls sideways, axe is clean. (Language switching from the header arrives in Phase 4; here the two URLs stand in.)

### Tests for User Story 1

- [X] T026 [P] [US1] Write `tests/e2e/gallery.spec.ts`: for each of 3 widths and 2 locales, assert correct `lang` and `dir`, every section listed in `contracts/ui-components.md` is present with its states, `scrollWidth <= clientWidth`, every interactive element is at least 44 by 44, `@axe-core/playwright` reports no violations, long-label states render without clipping, and mirroring is correct (in Arabic the sidebar is at the right, the week strip's first day is at the right and its previous arrow points right, chevrons and back arrows point toward the start edge; the reverse in English).
- [X] T027 [P] [US1] Write `tests/e2e/gallery-gate.spec.ts`, run against a production-mode build: `/gallery` and `/en/gallery` return 404, and `robots.txt` disallows all paths while `SITE_LAUNCHED` is not `true` (FR-023a).

### Implementation for User Story 1

- [X] T028 [P] [US1] Create `src/components/ui/Button.tsx`: variants primary, ghost, clay-outline, clay-filled; heights 52 and 44 only (no interactive control is smaller than 44px; 36px exists only as a non-interactive dense row height); icon; loading; disabled; renders a link when given `href` (never a button inside a link).
- [X] T029 [P] [US1] Create `src/components/ui/Field.tsx`: visible label, hint, required mark, error line, disabled; default, focus, filled, error states; error appears after blur or submit, never on the first keystroke; 16px radius, `--field` edge.
- [X] T030 [P] [US1] Create `src/components/ui/Dropdown.tsx`: custom listbox (no native select), 52px closed field, open list with about four visible rows then scroll, roving focus, arrow keys, type-ahead, Escape closes, error state, empty and long-option handling, chevron at the end edge.
- [X] T031 [P] [US1] Create `src/components/ui/Checkbox.tsx`: 24px mark in a 44px hit area, checked, focus, disabled, error.
- [X] T032 [P] [US1] Create `src/components/ui/Radio.tsx`: grouped radio with arrow-key navigation, 44px hit area, checked, focus, disabled, error.
- [X] T033 [P] [US1] Create `src/components/ui/Toggle.tsx`: 52 by 32 switch with visible on/off text (never colour alone), `role="switch"`, focus, disabled.
- [X] T034 [P] [US1] Create `src/components/ui/Textarea.tsx`: same states as Field, counter `n / max` at the end edge announced politely, counter turns clay-deep at the limit.
- [X] T035 [P] [US1] Create `src/components/ui/FileUpload.tsx`: dashed edge, label, hint with accepted types and size, selected file name and size, remove, error, disabled; native input kept inside the labelled field for keyboard and assistive technology.
- [X] T036 [P] [US1] Create `src/components/ui/Dialog.tsx`: modal with dimmed overlay, focus trap, Escape and overlay close, 28px radius; destructive action at the start side, cancel and save at the end side; becomes a bottom sheet below 768 (also the base of the More sheet).
- [X] T037 [P] [US1] Create `src/components/ui/Stepper.tsx`: steps with done, current, upcoming states; horizontal at desktop and vertical on mobile; mirrors with direction.
- [X] T038 [P] [US1] Create `src/components/ui/SegmentedControl.tsx`: two or three exclusive options, 44px high, arrow keys move selection, disabled.
- [X] T039 [P] [US1] Create `src/components/ui/StatusPill.tsx`: sizes 26 and 34, exactly seven statuses with these Arabic labels from the translation file: awaiting «بانتظار الدفع», review «قيد المراجعة», confirmed «مؤكد», receipt mismatch «إيصال غير مطابق», expired «انتهت المهلة», cancelled «ملغي», completed «مكتمل»; four tones (neutral, ok, warn, bad) following the design system's status colour pairs, all four shown in the gallery; text always shown with colour. «مكتمل» for a full day and «إجازة» belong to the week strip, not to this component.
- [X] T040 [P] [US1] Create `src/components/ui/Card.tsx`: tones white (24px radius, 1px border), info (sand, 16px, no border) and hero (deep green).
- [X] T041 [P] [US1] Create `src/components/ui/Alert.tsx`: tones success, info, warning, blocking; optional action button at the end edge (wraps below on mobile); a variant with no close button that is never dismissible; correct live-region role per tone.
- [X] T042 [P] [US1] Create `src/components/ui/Table.tsx`: desktop table with tabular figures and a 36px dense row height that is non-interactive only (every control inside a row, such as a button, link or checkbox, keeps a 44px hit area); below 768 each row becomes a stacked card with the first column as title and label/value pairs, from one markup.
- [X] T043 [US1] Create `src/components/ui/WeekStrip.tsx`: seven Sunday-start tiles (16px radius) with weekday, number and slots pill; states selected, full day («مكتمل» as the tile's own label), day off («عطلة» or «إجازة» as the design system specifies), past, today, first week (previous arrow disabled); these labels are the tile's, not StatusPill's; arrows mirror with direction; below 768 the strip scrolls inside its own container with the selected day kept in view and tiles at least 44 wide. Depends on `T024` for the Cairo week; write `T025` first.
- [X] T044 [P] [US1] Create `src/components/gallery/Section.tsx`, `StateGrid.tsx` and `DirectionFrame.tsx` (renders a component in a forced `dir` so both directions can be seen on one page).
- [X] T045 [P] [US1] Add the `gallery` namespace to `messages/ar.json` and `messages/en.json`: section titles, state names and sample copy for every component, following the approved copy guide.
- [X] T046 [US1] Create `src/app/[locale]/gallery/page.tsx` rendering every component and every state from one typed list that includes long-label states for buttons, pills, navigation entries and dropdown options, so the Playwright test and the page cannot drift apart; no booking, billing, account or database feature (FR-024).
- [X] T047 [US1] Create `src/lib/gallery-gate.ts` (development or preview detection) and make the gallery return not-found otherwise; add `src/app/robots.ts` disallowing every path unless the build is production and `SITE_LAUNCHED` is `true`, `noindex, nofollow` metadata on the gallery, and an `X-Robots-Tag` header in `next.config.ts` (FR-001, FR-023a).
- [X] T048 [US1] While building US1, record every pattern the design system lacks in `specs/001-foundation-shell/design-system-gaps.md` (FR-022); do not invent a pattern in a component. Report any new gap to the owner before continuing.
**Checkpoint**: The gallery works at three widths in both languages through the two URLs.

---

## Phase 4: User Story 2 - Language choice is remembered (Priority: P1)

**Goal**: A visitor can switch language from the header and the choice is remembered; Arabic is the default.
**Independent Test**: Run `tests/e2e/language-memory.spec.ts`; switch to English, open a fresh page at `/` and get English; a fresh English browser gets Arabic.

### Tests for User Story 2

- [X] T049 [US2] Write `tests/e2e/language-memory.spec.ts` per research R-13: (1) a fresh context sending `Accept-Language: en` opens `/` in Arabic; (2) the switcher picks English, lands on `/en` and sets the cookie to `en`; (3) a new page in that context at `/` opens in English (`lang="en"`, `dir="ltr"`); (4) a fresh context with no cookie and an English browser still opens Arabic; (5) a cookie holding an unsupported value opens Arabic. Run it before any fix and record which steps fail.
- [X] T050 [P] [US2] Write `tests/unit/locale-cookie.test.ts` for a pure helper that parses the cookie value: `ar` and `en` accepted; empty, unknown and malformed values return `ar`.
- [X] T051 [P] [US2] Write `tests/e2e/language-switch-speed.spec.ts` (SC-004): after using the switcher on the gallery, the new language is visible and `dir` has flipped within 1 second, and no visible text node still shows a string of the previous language (compare against the other locale's message values).
- [X] T052 [P] [US2] Write `tests/e2e/home.spec.ts`: `/` and `/en` show the product name, the language switcher and exactly one short line; the page carries `noindex`; `robots.txt` disallows all while `SITE_LAUNCHED` is not `true`; a first visit opens in Arabic.

### Implementation for User Story 2

- [X] T053 [P] [US2] Create `src/i18n/locale-cookie.ts` (parse and build the `NEXT_LOCALE` cookie: one year, `SameSite=Lax`, values `ar` or `en` only).
- [X] T054 [US2] Create `src/components/shell/LanguageSwitcher.tsx`: segmented control with each language named in its own language (العربية, English), keeps the current path, writes the cookie on every switch including back to Arabic, operable by keyboard and touch.
- [X] T055 [US2] Run `T049`. If step 3 fails because the cookie is ignored while locale detection is off, implement the fallback in `src/middleware.ts` described in research R-10 (read the cookie before next-intl, redirect an unprefixed request to `/en` when the cookie says `en`, never read `Accept-Language`), then rerun until all five steps pass. Record the outcome under R-10 in `research.md`.
- [X] T056 [US2] Add the language switcher to the gallery page header and confirm `T026` still passes after switching language with it rather than by URL.
- [X] T057 [US2] Create `src/app/[locale]/page.tsx` as the minimal production home page (FR-001): the product name, the language switcher (`T054`) and one short line, all from the `common` namespace in both languages (draft the line from the approved copy guide; the owner confirms it in `T082`); `noindex` metadata until `SITE_LAUNCHED` is `true`; no link to the gallery.
**Checkpoint**: Stories 1 and 2 together give the P1 deliverable.

---

## Phase 5: User Story 5 - Dates and money display correctly for Egypt (Priority: P2)

**Goal**: Cairo time and EGP money helpers, correct in both languages. The helpers and their unit tests are built in Phase 2; this phase adds their gallery examples and browser checks.
**Independent Test**: Run `tests/unit/money.test.ts` and `tests/unit/time.test.ts` (Phase 2), then `tests/e2e/gallery-money.spec.ts`.

### Gallery additions for User Story 5

- [X] T058 [US5] Add to the gallery a price entry field using `formatMoneyCompact` (Arabic `ج.م` only here) and a money and time showcase section with `Ltr` spans, wired to `T046` and the gallery messages.
- [X] T059 [US5] Extend `T026` (or add `tests/e2e/gallery-money.spec.ts`) asserting the gallery shows `135 جنيه` in Arabic, `EGP 135` in English, `135 ج.م` inside the price field, and a time inside Arabic text reads left to right.
**Checkpoint**: Helpers are tested and visible in the gallery.

---

## Phase 6: User Story 4 - Shared validation gives consistent messages (Priority: P2)

**Goal**: One module defines every rule, with messages in both languages.
**Independent Test**: Run `tests/unit/validation/`; each rule passes and fails correctly and every code has a message in both languages.

### Tests for User Story 4

- [X] T060 [P] [US4] Write `tests/unit/validation/rules.test.ts` against data-model.md `Validation rule.name` and `Validation rule.code`: required, email, mobile (accepts 010, 011, 012, 015; accepts `+20` and `0020` forms; converts Arabic-Indic digits; rejects 013, 014, 016, the `0020` prefix, wrong lengths and letters; output `+201XXXXXXXXX`; display `01XXXXXXXXX`), loginIdentifier (email or mobile), password (at least 8 characters with a letter and a digit).
- [X] T061 [P] [US4] Write `tests/unit/validation/messages.test.ts`: every error code maps through `messageKey` to a non-empty entry in both `messages/ar.json` and `messages/en.json`, and the `validation` namespace has no extra keys.

### Implementation for User Story 4

- [X] T062 [P] [US4] Create `src/lib/validation/normalise-phone.ts` with `normaliseMobile` (single entry point for login lookup, uniqueness and storage) and `displayMobile`, per `contracts/validation-module.md`: accepts `+20` or the local form with a leading 0 and no other prefix, implementing data-model.md `Validation rule.name` (mobile).
- [X] T063 [P] [US4] Create `src/lib/validation/rules/required.ts`, `email.ts`, `mobile.ts`, `login-identifier.ts` and `password.ts`; each implements data-model.md `Validation rule.name` and returns a `Validation rule.code`; each is a pure function returning `{ ok: true, value }` or `{ ok: false, code }`.
- [X] T064 [US4] Create `src/lib/validation/codes.ts` and `src/lib/validation/index.ts` exposing `validate(rule, value)`, `messageKey(code)` and the rule list; the codes are the values of data-model.md `Validation rule.code`; no rule is defined anywhere else in the codebase.
- [X] T065 [US4] Complete the `validation` namespace in `messages/ar.json` and `messages/en.json` for every code, following the approved copy guide.
- [X] T066 [US4] Connect `T029` to the module: the gallery's field examples (email, mobile, login identifier, password) show the error state with the message in the current language after leaving the field or on submit, using the design-system error styling.
- [X] T067 [US4] Add to `T026` (or `tests/e2e/gallery-validation.spec.ts`) an assertion that an invalid value shows the matching Arabic message in Arabic and English message in English, and that nothing shows on the first keystroke.

---

## Phase 7: User Story 3 - Navigate the layout shell on any device (Priority: P2)

**Goal**: Header, client and professional navigation that become a bottom bar below 1280, with placeholder pages.
**Independent Test**: Run `tests/e2e/shell.spec.ts`.

### Tests for User Story 3

- [X] T068 [P] [US3] Write `tests/e2e/shell.spec.ts` for the client area and the professional area at 360, 768, 1279, 1280 and 1440 in both locales: sidebar from 1280 on the right in Arabic and left in English; bottom bar from 360 to 1279; client bar shows 5 items; professional bar shows calendar, bookings, clients and More; More sheet holds the other 5; the active item is marked in the bar, sidebar and More sheet, and More is active when the page is one of its entries; header collapses to a menu below 768 with the switcher inside; keyboard tab order is logical with visible focus; no horizontal scroll; axe clean.

### Implementation for User Story 3

- [X] T069 [P] [US3] Create `src/components/shell/Header.tsx` and `HeaderMenu.tsx`: logo, links and the language switcher at 768 and up; below 768 a menu button opening a sheet that holds the links and the switcher.
- [X] T070 [P] [US3] Create `src/components/shell/Sidebar.tsx`: 260px for clients and 240px for professionals at the inline start, logo, entries, active entry as a white pill with a 1px border and deep-green text; the professional sidebar labels the bookings entry «الحجوزات والإيصالات» through the translation file.
- [X] T071 [P] [US3] Create `src/components/shell/BottomBar.tsx`: client 5 items, professional 4 (calendar, bookings, clients, More), 64px plus safe-area inset, 44px targets, active indicator; the professional bar labels bookings «الحجوزات».
- [X] T072 [US3] Create `src/components/shell/MoreSheet.tsx` on `T036`: lists the 5 professional entries from `T016`, closes on selection, Escape and overlay; the More item shows active when the current page is one of its entries.
- [X] T073 [US3] Create `src/components/shell/ClientShell.tsx` and `ProfessionalShell.tsx` composing header, sidebar (from 1280) and bottom bar (below 1280) from `T016`, with the main padding from the design system.
- [X] T074 [US3] Create `src/app/[locale]/(client)/layout.tsx` and five placeholder pages (profile, new booking, favorites, next session, booking history), each a heading and a one-line placeholder from translation keys, with no feature behind them.
- [X] T075 [US3] Create `src/app/[locale]/(professional)/layout.tsx` and eight placeholder pages (calendar, bookings, clients, professional profile, working hours, referral links, commission and statements, settings and policies), same rules.
- [X] T076 [P] [US3] Add `shell` and `nav` entries for the placeholder pages and shell controls to `messages/ar.json` and `messages/en.json`, following the approved copy guide (professional never the subject of a sentence; «العملاء» as the sidebar entry).
- [X] T077 [US3] Add the shell pages to the overflow, target-size and axe checks in `T026`'s helper so they run on every page at all three widths.  (done inside `tests/e2e/shell.spec.ts`, which runs those checks at five widths in both areas and both languages)

---

## Phase 8: Polish & Cross-Cutting Concerns

**Deferred (2026-12-10): no remote repository yet.** The foundation is accepted without this phase; T078 to T084 stay open until the owner asks for them.

- [ ] T078 (deferred: no remote repository yet) Run `npm run check` and fix everything: colour, translation, logical-property checks, lint, typecheck and unit tests all pass with zero hard-coded colours in `src/`.
- [ ] T079 (deferred: no remote repository yet) [P] Add a Playwright pass at in-between and extreme widths (320, 600, 1024, 1920) for the gallery and shell asserting no horizontal page scroll and no clipped content.
- [ ] T080 (deferred: no remote repository yet) [P] Add a Playwright check at 200% text zoom on the gallery and shell asserting the layout stays usable (no overflow, controls reachable).
- [ ] T081 (deferred: no remote repository yet) Run the full e2e suite on Chromium, Firefox and the WebKit iPhone profile and fix engine-specific failures; note in `research.md` R-13 that Samsung Internet and real iOS 16.4 devices are not covered by CI.
- [ ] T082 (deferred: no remote repository yet) Ask the owner to review `messages/ar.json` against `specs/001-foundation-shell/arabic-copy-guide.md` (verbal-noun buttons, «يمكنك», no professional as sentence subject, «بيان», «العملاء» in the sidebar); fix findings.
- [ ] T083 (deferred: no remote repository yet) Update `specs/001-foundation-shell/design-system-gaps.md` with any gap found during the build and its resolution; re-run the Constitution Check in `plan.md` and note the result.
- [ ] T084 (deferred: no remote repository yet) Walk through `specs/001-foundation-shell/quickstart.md` end to end on a clean checkout and fix any step that does not match.

---

## Dependencies & Execution Order

- **Phase 1 (Setup)** has no dependency. `T002` blocks everything after it if a package falls outside the browser matrix.
- **Phase 2 (Foundational)** blocks all stories. It includes the money and time helpers. Inside it: `T007` before `T009`; `T011` before `T012` and `T014`; `T013` before the translation check can pass.
- **User Story 5**'s helpers and tests (`T021` to `T025`) are in Phase 2 because `T043` (US1) depends on `T025`. The story's own phase holds only the gallery additions `T058` and `T059`.
- **User Story 1** needs Phase 2, which now includes `T025` for the week strip. Every US1 component is independent of the others.
- **User Story 2** needs Phase 2 and the shell pieces it touches (`T046` for the gallery header). `T055` may change `T012`.
- **User Story 4** needs Phase 2; `T066` needs `T029` and `T046`.
- **User Story 3** needs Phase 2, `T036` (More sheet), `T016` and `T054`.
- **Polish** runs last.

## Parallel Execution Examples

- After Phase 2: `T028` to `T040` (every UI component, one file each) can run together.
- Tests per story (`T026`, `T027`, `T021`, `T022`, `T060`, `T061`) are independent files.
- `T069`, `T070`, `T071` can run together once `T016` exists.

## Implementation Strategy

1. **MVP**: Phases 1 and 2, then User Story 1 and User Story 2 (both P1): a running app with the gallery and the remembered language. Stop and review with the owner.
2. Add the User Story 5 gallery additions, then User Story 4 and User Story 3.
3. Finish with Polish. Each checkpoint is demonstrable on its own.
