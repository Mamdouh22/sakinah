# Implementation Plan: Foundation Shell and Shared Building Blocks

**Branch**: `001-foundation-shell` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-foundation-shell/spec.md`

## Summary

Build the empty but complete frame every later slice drops into: a Next.js app with design tokens
taken from the design system, Arabic-first bilingual routing with a remembered language switch,
a responsive shell (header, client and professional navigation, bottom bar and More sheet on
mobile), the shared component set, one shared validation module, and Africa/Cairo time and
integer-piastre money helpers. A development-and-preview-only gallery shows every component in
both languages and directions at 360, 768 and 1280 widths. Vitest covers the helpers and
validation; Playwright covers the gallery and shell; two build-failing checks cover hard-coded
colours and missing translations. No database, authentication, API or other server feature.

The design system has gaps this slice needs filled (left-to-right layouts, mobile variants, the
language switcher, gender-neutral wording, several components, and unresolved contrast audit
findings). They are listed in [design-system-gaps.md](design-system-gaps.md) and the owner decides
each one before the component that depends on it is built.

## Technical Context

**Language/Version**: TypeScript (strict), Node.js current LTS

**Primary Dependencies**: Next.js (App Router), React, Tailwind CSS with logical-property
utilities, next-intl, self-hosted Noto Sans Arabic, Noto Sans and an icon font. Exact versions
are the current majors, verified against release notes at scaffold time (R-02).

**Storage**: N/A. Language choice is a cookie. No database.

**Testing**: Vitest (validation, money, time, translation and nav-config checks); Playwright with
`@axe-core/playwright` (gallery and shell at 360/768/1280 in Arabic and English, overflow and
touch-target checks); two Node check scripts run in CI (colours, translations).

**Target Platform**: Browsers: last two versions of Chrome, Edge, Firefox and Samsung Internet;
Safari on iOS 16.4 and later. Hosted on Vercel; gallery excluded from production.

**Project Type**: Web application (single Next.js project at the repository root, no separate
backend in this slice).

**Performance Goals**: Language switch visible in under 1 second (SC-004). No other target set by
the spec; fonts are preloaded and subset to avoid layout shift.

**Constraints**: Self-hosted fonts only; no third-party network requests at runtime; no horizontal
page scroll at any width; 44px minimum touch targets; Western digits in both languages; no
hard-coded colour outside the theme file; no copy outside translation files.

**Scale/Scope**: About 25 shared components, 2 shell layouts, 1 gallery, a placeholder page per
navigation entry (5 client, 8 professional), 2 locales.

## Constitution Check

*GATE: Passed before Phase 0, re-checked after Phase 1.*

| Principle | Status | How the plan meets it |
|---|---|---|
| I. Bilingual, RTL-first | Pass | next-intl, Arabic default with browser language detection off, logical-property utilities only, Western digits via the `latn` numbering system, translation-key check (R-07), physical-direction utility check (R-08) |
| II. Responsive | Pass | Breakpoints 360/768/1280, shell variants, Playwright overflow assertion at all three widths in both locales |
| III. Money, time, ledger | Pass (partly out of scope) | Money helper takes and returns integer piastres; time helper converts UTC to `Africa/Cairo` by zone name. The ledger is not built in this slice |
| IV. Confirmed sessions protected | N/A | No booking or billing feature in this slice |
| V. Private by default | N/A | No data, documents or authorisation in this slice |
| VI. One validation module | Pass | `src/lib/validation/` is the only place rules are defined; messages live in the translation files under one namespace and a test asserts every rule code has both languages (R-05) |
| VII. Design-system only | Pass (decided 2026-12-09) | New patterns are required (gaps G1 to G25) but `design-system/` is frozen. Per R-09 the owner approved the gaps in `design-system-gaps.md`; approved values enter the theme file and the frozen snapshot is not edited |
| VIII. Accessible | Pass (decided 2026-12-09) | 36px is a non-interactive row height only; every control keeps a 44px hit area.  The design system's own audit shows contrast failures (hint grey 4.4:1, field edge 1.7:1, white on sage 2.6:1). Owner approved hint grey #5F6B65, field edge #828C86 and text on sage #14281E (G19). axe checks run in Playwright |
| IX. Business rules tested | Pass | This slice has no booking rules; validation, money and time rules are tested. Test harness is in place for later slices |
| X. Rules change at the source | Pass | The mobile and login-identifier rules come from the spec and brief; no rule is invented in code |

No unjustified violations. Principle VII and VIII are not violations, they are decisions the
owner must take before the affected components are built (see the gap list).

## Project Structure

### Documentation (this feature)

```text
specs/001-foundation-shell/
├── plan.md                    # This file
├── research.md                # Phase 0
├── design-system-gaps.md      # Phase 0, approved 2026-12-09
├── arabic-copy-guide.md       # Phase 0, draft awaiting owner review
├── data-model.md              # Phase 1
├── quickstart.md              # Phase 1
├── contracts/                 # Phase 1
│   ├── i18n-and-routing.md
│   ├── validation-module.md
│   ├── money-time-helpers.md
│   └── ui-components.md
├── checklists/requirements.md
└── tasks.md                   # Phase 2 (/speckit-tasks, not created here)
```

### Source Code (repository root)

The app sits at the repository root beside the live rule files and the frozen reference folders.
Tailwind and lint scans are limited to `src/` so the frozen folders are never read as source.

```text
package.json  tsconfig.json  next.config.ts  postcss.config.mjs
vitest.config.ts  playwright.config.ts  eslint.config.mjs  .env.example  .github/workflows/ci.yml
brief.md  commission.md                       # live rule files (unchanged)
design/  design-system/  prototype-reference/ # frozen (never edited, never imported)

messages/
├── ar.json                    # source language; every key required
└── en.json

scripts/
├── check-tokens.mjs           # fails on hard-coded colours and arbitrary size/spacing/radius values outside the theme file
├── check-translations.mjs     # fails on missing, empty, unused or mismatched keys
└── check-logical-props.mjs    # fails on physical-direction utilities (ml-, pl-, left-, text-left)

src/
├── middleware.ts              # locale routing and remembered choice only; no data
├── i18n/
│   ├── locale-cookie.ts       # parse and build the language cookie
│   ├── routing.ts             # locales [ar, en], default ar, Accept-Language never read
│   ├── request.ts
│   └── navigation.ts          # locale-aware Link, usePathname, useRouter
├── theme/
│   ├── theme.css              # the ONLY place colour values are written (CSS variables)
│   └── tokens.ts              # token names for tests
├── styles/
│   └── globals.css
├── assets/fonts/              # Noto Sans Arabic, Noto Sans, icon font (woff2, OFL) and LICENSE.md
├── app/
│   ├── robots.ts              # disallows everything unless production and SITE_LAUNCHED=true
│   └── [locale]/
│       ├── layout.tsx         # lang, dir, fonts, provider
│       ├── page.tsx           # minimal home: name, language switcher, one short line; noindex until launch
│       ├── (client)/          # client shell; 5 placeholder pages
│       ├── (professional)/    # professional shell; 8 placeholder pages
│       └── gallery/           # dev and preview only; production returns not-found
├── components/
│   ├── ui/                    # Button, Field, Dropdown, Checkbox, Radio, Toggle, Textarea,
│   │                          # FileUpload, Dialog, Stepper, SegmentedControl, Table, StatusPill,
│   │                          # Card, Alert, WeekStrip
│   ├── shell/                 # Header, HeaderMenu, LanguageSwitcher, Sidebar, BottomBar,
│   │                          # MoreSheet, ClientShell, ProfessionalShell
│   └── gallery/               # Section, StateGrid, DirectionFrame
├── config/
│   └── navigation.ts          # client (5) and professional (8) entries, bar and More split
└── lib/
    ├── validation/            # index.ts, rules/*.ts, codes.ts, normalise-phone.ts
    ├── money.ts               # piastres <-> display; compact variant for the price field
    ├── time.ts                # UTC -> Africa/Cairo; date, time, range formatting; week helpers
    └── gallery-gate.ts        # dev/preview detection

tests/
├── fixtures/                  # bad and good inputs for the three check scripts
├── unit/                      # validation, money, time, nav config, translation parity, check scripts
└── e2e/                       # gallery and shell: widths, locales, overflow, axe, targets; language-memory.spec.ts
```

**Structure Decision**: One Next.js project at the repository root. A separate `web/` folder was
rejected because the rule files and frozen folders already define the root, and a second level
adds a path prefix to every command with no benefit for a single deployable.

## Complexity Tracking

| Item | Why Needed | Simpler Alternative Rejected Because |
|------|-----------|-------------------------------------|
| Middleware in a "no server features" slice | next-intl needs it to route by locale and remember the choice in a cookie | Client-side locale switching would flash the wrong language and break the remembered-choice rule (FR-006). It touches no data |
| Third check script (`check-logical-props`) | Logical properties are what make one layout serve both directions; physical utilities silently break RTL | Relying on review misses it. Owner decided to keep it |
