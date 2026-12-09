# Research: Foundation Shell and Shared Building Blocks

All unknowns from the plan's Technical Context are resolved below, or marked **Owner decision** where they
cannot be resolved without you. Facts about third-party version support are from memory and MUST be
re-verified against each package's release notes when the project is scaffolded (see R-02).

## R-01 Project location

- **Decision**: One Next.js project at the repository root, scans limited to `src/`.
- **Rationale**: The root already holds the live rule files and frozen folders; one deployable needs no `web/` prefix.
- **Alternatives**: A `web/` subfolder (rejected: extra path prefix, no isolation gain since scans are already scoped).

## R-02 Framework and CSS versions against the iOS 16 requirement

- **Decision (owner, 2026-12-09)**: Browser support is Safari on iOS 16.4 and later. Use the current major versions of Next.js, Tailwind CSS and next-intl, and verify each against its release notes at scaffold time: confirm the documented minimum browsers are inside the support matrix (last two versions of Chrome, Edge, Firefox and Samsung Internet; Safari iOS 16.4 and later) and that the logical utilities (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `border-s`, `rounded-s`, `text-start`) exist.
- **Rationale**: Raising the floor from iOS 16 to 16.4 removes the conflict with current majors, which from my memory require Safari 16.4 or later. That memory is unverified, which is why the check is a scaffold step.
- **Consequences**: Tailwind's current major is configured in CSS (an `@theme` block in `src/theme/theme.css`), so there is no separate Tailwind config file for colours. Breakpoints are defined in the same block.
- **If verification fails**: stop and report which package falls outside the matrix; do not pin an older major without asking.
- **Alternatives**: Next.js 15 with Tailwind 3.4 to keep iOS 16.0 (no longer needed).

## R-03 Design tokens

- **Decision**: One file `src/theme/theme.css` holds every colour, type size, spacing, radius, size and elevation value as CSS variables, using the design-system names (`--primary`, `--ink-2`, `--r-card`, `--h-touch`). Tailwind's `@theme` block in the same file exposes the colour names as utilities; `tokens.ts` lists token names for tests only. Components never write a colour value.
- **Rationale**: The design system's own token block uses these names and says to paste it and build from it. A single file makes the colour check trivial: any colour literal outside it fails.
- **Differences found** between the design system and `prototype-reference/sakina.css` (design system wins):
  - Names: prototype `--sk-primary`, `--sk-border`, `--sk-field`, `--sk-ink-2`, `--sk-review-bg` versus design-system `--primary`, `--border`, `--field`, `--ink-2`, `--review-bg`. Same values for these.
  - Prototype has 18 variables and no radius, size, type or elevation tokens; the design system has all of them.
  - The design system has `--ok-bg/--ok-fg`, `--review-fg`, `--idle-fg`, `--clay-*` and `--mint` families the prototype lacks or names differently.
- **Contrast values (approved)**: hint grey `#5F6B65` (5.24:1 on canvas), field edge `#828C86` (3.47:1 on white, 3.28:1 on canvas, 3.04:1 on sand), text on sage `#14281E` (6.10:1). Ratios computed with the WCAG formula.
- **Alternatives**: Tailwind theme values written directly in `tailwind.config.ts` (rejected: second place for colour values).

## R-04 Fonts and icons, self-hosted

- **Decision**: Noto Sans Arabic and Noto Sans as woff2 files in `src/assets/fonts/`, loaded with the framework's local-font support, weights 400, 500 and 600 only (the design system's weights), subset to Arabic plus Latin with `font-display: swap` and preload of the Arabic file. Icons: self-host the Material Symbols Outlined font file, subset to the glyphs used. Revisit inline SVG icons if the subset is still large.
- **Rationale**: User requires self-hosted fonts. The design system also pulls the icon font from Google, which would otherwise be a third-party request. Both fonts are under the SIL Open Font License, which allows self-hosting.
- **Alternatives**: Google-hosted (rejected by you). Variable font with all weights (rejected: larger download for weights the system never uses).
- **Check**: A test fails the build if any `https://fonts.` URL appears in `src/`.

## R-05 Validation module and its messages

- **Decision**: `src/lib/validation/` exposes `validate(ruleName, value)` returning `{ ok: true, value }` (with normalised value where the rule normalises) or `{ ok: false, code }`. Messages are not written in code: each `code` maps to a key in the `validation` namespace of `messages/ar.json` and `messages/en.json`. A unit test asserts every code has a non-empty message in both files, and the translation check covers the rest.
- **Rationale**: Constitution VI wants all rules in one module with messages in both languages; constitution I wants all copy in the translation files. Codes plus a tested key mapping satisfies both without a second message store.
- **Rules in this slice**: required, email, Egyptian mobile, login identifier (email or mobile), password (8 or more characters with letters and digits).
- **Mobile rule detail**: convert Arabic-Indic and extended Arabic-Indic digits to Western; strip spaces and hyphens; accept `01X XXXXXXXX` (X in 0, 1, 2, 5 as the second digit, giving 010, 011, 012, 015) or the same with a `+20` prefix and the leading 0 dropped; no other prefix is accepted (the `0020` form was dropped by the owner on 2026-12-09); output `+201XXXXXXXXX`; display helper returns `01XXXXXXXXX`. One function `normaliseMobile` is the single entry point for login lookup, uniqueness and storage.
- **Alternatives**: Message strings inside the module (rejected: violates principle I).

## R-06 Money and time helpers

- **Money**: Integers only, in piastres. Reject non-integers and values outside the safe integer range. Pounds-to-piastres conversion parses a decimal string, not a float, to avoid rounding error. Display uses `Intl.NumberFormat` with the `latn` numbering system for the grouping and the translated currency word: Arabic `135 جنيه`, English `EGP 135`. Compact variant gives Arabic `135 ج.م`, English `EGP 135`. Show piastres only when non-zero.
- **Time**: Stored as UTC instants (ISO strings or epoch ms). Display via `Intl.DateTimeFormat` with `timeZone: "Africa/Cairo"` and the `latn` numbering system, so the platform's tz database handles daylight saving. No date library. Date `الثلاثاء 10 نوفمبر`, time 12-hour `10:00 ص` / `10:00 AM`, range with an en dash. Time and code spans are wrapped LTR by a small `Ltr` component (FR-009).
- **Week helpers**: Cairo calendar day from a UTC instant, Sunday-start week, next and previous week. All computed on Cairo calendar days, never by adding 24 hours (clock-change days are 23 or 25 hours).
- **Rationale**: Egypt observes daylight saving (last Friday of April to last Thursday of October) so a fixed offset is wrong. The platform tz database is correct and needs no dependency.
- **Risk**: Tests rely on full ICU data in Node. Node ships it by default; a test asserts it is present.
- **Alternatives**: `date-fns-tz` or Temporal polyfill (rejected: extra dependency for what `Intl` already does; revisit if browsers in the support matrix show formatting differences, which Playwright on three engines would reveal).

## R-07 Translation completeness check

- **Decision**: `scripts/check-translations.mjs` fails when: a key exists in one file and not the other; any value is empty; placeholder variables differ between languages; a key is used in `src/` (static `t("…")` calls) but missing; a key is defined but unused; and any Arabic-Indic or Eastern Arabic-Indic digit in a value of either file (FR-008). Runs in CI and as a Vitest test.
- **Scope of the unused-key rule (owner, 2026-12-09)**: it applies only to namespaces this slice owns: `common`, `shell`, `nav`, `ui`, `gallery` and `validation`. The list lives in one config constant in the script. Keys in other namespaces, which later slices add, are still checked for presence in both languages, non-empty values and matching placeholders, but are never reported as unused.
- **Rationale**: Spec FR-010 and SC-005. Runtime fallback is disabled in development so a missing key throws instead of showing a key or another language (edge case in spec).
- **Limit**: Dynamically built keys cannot be checked statically; the plan forbids them (keys are literals or members of a typed map).

## R-08 Hard-coded colour and physical-direction checks

- **Token check**: `scripts/check-tokens.mjs` scans `src/` except `src/theme/theme.css` and fails on hex literals, `rgb()`, `rgba()`, `hsl()`, `hwb()`, `oklch()`, `color()`, named CSS colours in style contexts, and Tailwind arbitrary colour classes (`bg-[#…]`, `text-[rgb(…)]`). It also fails on arbitrary type-size, spacing, radius and size classes not backed by a token (`text-[17px]`, `p-[13px]`, `rounded-[18px]`, `h-[38px]`), so FR-002 is enforced for all token groups, not only colour. Allowed: `var(--…)` and Tailwind classes whose names come from the token map. It has a test file with passing and failing fixtures so the check itself is tested.
- **Logical-property check**: `scripts/check-logical-props.mjs` fails on `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`, `text-right`, `border-l`, `border-r`, `rounded-l`, `rounded-r`, `float-left/right`. Allowed in the `Ltr` helper only via an explicit comment marker.
- **Rationale**: SC-007 requires the colour check to be automated. The logical check is a cheap extra that protects the one-layout-two-directions approach.

## R-09 Where design-system gaps get decided (Owner decision)

- **Decision (proposed)**: Gaps are decided in `design-system-gaps.md` by the owner. Approved values and patterns enter the theme file and the component library, and the frozen `design-system/` snapshot stays untouched. Once the owner wants the design system itself updated, that is a separate step done outside this repository's frozen folder.
- **Rationale**: CLAUDE.md freezes `design-system/`; constitution VII says new patterns go to the design system first. This keeps both rules.

## R-10 Language routing and remembered choice

- **Decision**: Locale-prefixed routes with the default locale unprefixed: Arabic at `/`, English at `/en`. The browser's `Accept-Language` is never read, so a visitor with an English browser still gets Arabic. The switcher writes a cookie (one year, `SameSite=Lax`, no personal data) and the middleware reads it on the next visit. An unreadable or unsupported cookie value falls back to Arabic.
- **Open point to verify when the routing is built**: next-intl's option that turns off locale detection may also stop it reading the locale cookie. I do not know which, and the answer depends on the installed version. The e2e test in R-13 settles it. If the cookie is ignored with detection off, the middleware does its own step before next-intl: read the cookie, and when the request has no locale prefix and the cookie says `en`, redirect to `/en`; never look at `Accept-Language`. The switcher then also sets the cookie when switching back to Arabic, so `/` keeps meaning "your last choice".
- **Rationale**: Spec FR-004 and FR-006; brief section 15. Prefixed routes make each language linkable and indexable later.
- **Alternatives**: Cookie only with no prefix (rejected: same URL serves two languages, which breaks sharing and later indexing). Always-prefixed (rejected: `/ar` noise for the default language; reversible later).

## R-11 Layout and direction

- **Decision**: `<html lang dir>` set from the locale in the root layout. Logical utilities only. Breakpoints are defined in the `@theme` block of `theme.css`: 360 is the base, `md` 768, `xl` 1280, with the sidebar from `xl` (1280) and the bottom bar below it, from 360 to 1279 (owner, 2026-12-09). Sidebar sits at the inline start with no direction-specific code.
- **Rationale**: Gap list G1 to G3.

## R-12 Gallery gate

- **Decision**: The gallery route calls not-found unless the hosting environment variable says development or preview; `robots.ts` disallows all paths outside production; the gallery sets `noindex, nofollow` meta and an `X-Robots-Tag` header. A Playwright test run against a production-mode build asserts a 404 on `/gallery` and `/en/gallery`.
- **Launch gate**: A build-time flag `SITE_LAUNCHED` (default `false`, in `.env.example`) controls indexing of the production site. While it is not `true`, `robots.ts` disallows every path and every page carries `noindex`, including the minimal home page. Setting it to `true` is a deliberate launch step, not part of this slice.
- **Rationale**: FR-001 and FR-023a.
- **Alternatives**: Excluding the route from the production build entirely (a later hardening step; the runtime gate plus the test is enough for this slice).

## R-13 Testing approach

- **Vitest**: validation (every rule, valid and invalid, both languages through message-key coverage), money (zero, one piastre, large, exhaustive whole-pound conversion, rejects floats), time (Cairo conversion, summer and winter, days either side of both clock changes, week boundaries, month and year boundaries), nav config (5 client entries, 8 professional entries, 3+More split), translations.
- **Playwright**: gallery and one page per shell, at 360, 768 and 1280, in Arabic and English (6 combinations). Assertions: mirroring is correct (sidebar side, week-strip order and arrows, chevrons toward the start edge), long-label states do not clip, language switch completes within 1 second with no leftover previous-language text (SC-004), no horizontal overflow (`scrollWidth <= clientWidth`), `dir` and `lang` correct, bottom bar versus sidebar by width, every interactive element at least 44 by 44, axe-core accessibility with no violations, language switch persists across reload, gallery 404 in production mode.
- **Language memory test** (`tests/e2e/language-memory.spec.ts`): (1) a fresh context sending `Accept-Language: en` opens `/` in Arabic; (2) the same context picks English with the switcher and lands on `/en`, with the cookie set to `en`; (3) a new page in that context at `/` opens in English (`lang="en"`, `dir="ltr"`); (4) a fresh context with no cookie and English browser language still opens `/` in Arabic; (5) a cookie holding an unsupported value opens Arabic. Step 3 is the one that verifies the cookie is read with `Accept-Language` ignored. If it fails, fix the routing as described in R-10 before moving on.
- **Browser coverage**: Chromium (covers Chrome, Edge), Firefox, and WebKit with an iPhone device profile (approximates Safari iOS). Samsung Internet is Chromium-based and is not tested separately; real Samsung and iOS 16.0 devices are not available in CI, so that limit is stated rather than hidden.
- **Rationale**: Spec SC-002, SC-006, SC-008, and the browser matrix.

## R-14 Server features

- **Decision**: None, except the locale middleware (see plan Complexity Tracking). No API routes, no database client, no auth libraries, no environment secrets.

## R-02 Verification (2026-12-09, at scaffold)

Installed versions and their documented browser minimums, checked against the support matrix
(last two versions of Chrome, Edge, Firefox and Samsung Internet; Safari on iOS 16.4 and later):

| Package | Installed | Documented minimum browsers | Inside the matrix? |
|---|---|---|---|
| next | 16.5.1 | Chrome 111, Edge 111, Firefox 111, Safari 16.4 (read from the package's own build targets) | Yes |
| tailwindcss, @tailwindcss/postcss | 4.3.5 | Chrome 111, Firefox 128, Safari 16.4 (tailwindcss.com/docs/compatibility) | Yes |
| react, react-dom | 19.3.1 | no declared floor beyond the above | Yes |
| next-intl | 4.17.1 | no `browserslist` declared; runs on the browsers Next.js supports | Yes |

Logical utilities (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `border-s`, `rounded-s`) are part of Tailwind 4.

Deviations from "current major":
- **Vitest 3.2.7, not the current 5.x.** Vitest 5 needs Node 22.12 or later; this machine has Node 20.10.0. `npm audit` reports advisories against `tinypool` (a Vitest dependency, test runner only, not shipped). Upgrading Node and Vitest clears them.
- **TypeScript 6.0.3** is what the registry served as latest at install; no compatibility problems were found.
- **Next.js 16 renamed middleware to `proxy`.** The locale routing file is `src/proxy.ts`, not `src/middleware.ts`.

## R-10 Outcome (2026-12-09, language-memory test, Chrome 158)

Run before any fix, against next-intl 4.17.1 with `localeDetection: false`:

| Step | Result |
|------|--------|
| 1. Fresh context, `Accept-Language: en`, `/` | Arabic. Passed |
| 2. Switcher to English | Lands on `/en`, cookie `NEXT_LOCALE=en` set. Passed |
| 3. New page, same context, `/` | **Failed.** Opened in Arabic (`lang="ar"`) although the cookie said `en` |
| 4. Fresh context, English browser, no cookie | Arabic. Passed |
| 5. Cookie with unsupported value | Arabic. Passed |

**Finding:** with locale detection off, next-intl does not read the `NEXT_LOCALE` cookie. The cookie was set correctly and ignored on the next visit.

**Change:** `src/proxy.ts` now reads the cookie itself before next-intl runs. An unprefixed request whose cookie says `en` is redirected (307) to the same path under `/en`. `Accept-Language` is never read. The switcher also writes the cookie when switching back to Arabic, so `/` keeps meaning "your last choice". After the change all five steps and the extra Arabic-return test pass.

## R-02 follow-up: Tailwind pin (2026-12-09)

Tailwind 4.3.5 depends on `magic-string` 1.x, which is ES-module only; on Node 20.10.0 the CSS build fails with `require() of ES Module`. Pinned `tailwindcss` and `@tailwindcss/postcss` to exactly 4.3.3 (the last release on `magic-string` 0.30). Moving to Node 20.19 or 22.12 or later lifts the pin.

### Pins lifted (2026-12-10)

Node upgraded to 26.15.0. The Tailwind pin and the Vitest 3 pin are removed: `tailwindcss` and `@tailwindcss/postcss` are 4.3.5, `vitest` is 5.1.2, and `engines.node` is `>=22.12.0` (Vitest 5's floor). `npm audit` reports 0 vulnerabilities. Newer ICU data drops the comma in the English date («Tuesday 10 November»), so `time.test.ts` accepts both forms. Vitest 5 fails to load test files when started from Git Bash (the working directory is spelled `/c/...`); run `npm` from PowerShell or cmd on this machine.
