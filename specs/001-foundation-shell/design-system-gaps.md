# Design-System Gaps for the Foundation Slice

**Status**: All 25 gaps approved by the owner on 2026-12-09, with the changes noted in G10 and G19. The Arabic copy guide ([arabic-copy-guide.md](arabic-copy-guide.md)) is still waiting for review; no Arabic copy is written until it is approved.

**Source read**: `design-system/sakina-design-system.html` (all sections), `prototype-reference/sakina.css`,
`design/screens-index.md`, brief sections 1, 10, 13, 15.

**Why this file exists**: Constitution VII says a new pattern is added to the design system first.
`design-system/` is a frozen snapshot that must not be edited (CLAUDE.md). So each gap is decided
here, and approved values go into the theme file. The frozen snapshot is not touched.

Each gap has the approved answer.

## A. Missing for direction and screen size

| # | Gap | What the design system says now | Proposed answer |
|---|-----|---------------------------------|-----------------|
| G1 | Left-to-right layout | "Pages are dir=rtl". Arrow rule is stated for RTL only: right arrow goes back, left goes forward | Mirror everything through logical properties. Rule in both directions: back points toward the start edge, forward toward the end edge. Mirror chevrons, arrows, the week-strip arrows and the stepper. Do not mirror the logo, play icons, or icons that depict real objects (see G17) |
| G2 | Breakpoints, grid and per-breakpoint spacing | Only a 1280 board. Sidebars 260 and 240 wide, main padding 36/44 and 32/36, public gutter 48 | Three tiers: mobile 360 to 767, tablet 768 to 1279, desktop 1280 and up. Mobile gutter 16, tablet 24, desktop as now. Sidebar visible from 1280; tablet uses the bottom bar too (see G3). Content max 1200 stays |
| G3 | Mobile variants of navigation | Sidebars only | Bottom bar from 360 to 1279 (approved). Client bar: 5 items. Professional bar: calendar, bookings, clients, More, with the other 5 in a More sheet. Active item uses the same white-pill-on-tint treatment, with a top indicator. Bar height 64 plus safe-area inset |
| G4 | Header on narrow screens | Public header with logo, sign in and an "English" placeholder | Below 768 the header holds logo and a menu button. The menu holds links and the language switcher. Menu opens as a full-width sheet from the top |
| G5 | Table on mobile | Tables (`.t`) with a dense 36px variant | Below 768 each row becomes a stacked card: first column as the card title, other cells as label/value pairs. Same component, one markup |
| G6 | Week strip at 360 | Seven tiles of 16px radius with weekday, number and a slots pill | Below 768 the strip scrolls inside its own container, snapping to tiles, with the selected day kept in view. Page itself never scrolls sideways. Tile minimum 44 wide. Pill text shortens to the number only |
| G7 | Dialog on mobile | Centered dialog, 28px radius | Below 768 a bottom sheet with 28px top radius, drag handle, full width, max height 90% with inner scroll. Same sheet component serves the More sheet |

## B. Language switcher and copy

| # | Gap | What the design system says now | Proposed answer |
|---|-----|---------------------------------|-----------------|
| G8 | Language switcher | A placeholder "English" button in each public header (and says it does nothing) | A two-option segmented control "العربية / English" labelled in each language's own name. In the header at 768 and up, inside the menu below 768, and a larger variant for account settings later. Sets a cookie and keeps the current page |
| G9 | Feminine Arabic copy | Writing section and the button "Do" rule require the feminine imperative (احجزي، اختاري…). Alert and sidebar samples use feminine forms and العميلة | Rewrite the Writing section rules in the Arabic copy guide: buttons use the verbal noun (حجز جلسة), sentences use «يمكنك». The guide is a deliverable you approve before any Arabic copy is written (FR-007b). The gallery copy is written only after approval |
| G10 | Role wording | Placeholders `[اسم الأخصائية]` and "أخصائي" appear in samples | Approved with a change: avoid singular role nouns in neutral Arabic. Address the user with «حسابك»، «ملفك»، «عملاؤك», and use plurals where a role noun is needed. Role-neutral placeholders, with an English counterpart for each |

## C. Components the design system does not specify

| # | Component | Status in design system | Proposed answer |
|---|-----------|-------------------------|-----------------|
| G11 | Checkbox, radio, toggle | Not specified. A chip with `aria-pressed` and `sk-seg` exist | 24px visual, 44px hit area. Checked uses primary fill with white mark. Focus 2px primary ring offset 2px. Error uses clay-deep edge. Toggle is 52 by 32 with a labelled on/off text, never colour alone |
| G12 | Textarea with character counter | Not specified | Same edge, radius 16 and states as text field. Counter sits at the end edge below the field as `n / max`, turns clay-deep at the limit, and is announced politely to screen readers |
| G13 | File upload field | A "رفع صورة" compact button exists. No field | Dashed 1px field edge, icon, label, hint with accepted types and size, then filename, size, remove and error states. Native input stays for keyboard and assistive tech, wrapped in the labelled field |
| G14 | Stepper | Used on status screens (`pstep`, dots) but no spec | Vertical on mobile and horizontal on desktop. States done, current, upcoming. Mirrors with direction. Dots are 28 with a check icon; current dot has a primary ring |
| G15 | Segmented control | `sk-seg` is mentioned for two or three modes with no spec | Full-round container on sand, selected segment white with border and deep text. 44px high. Arrow keys move between segments |
| G16 | Alert action button | Alerts are icon, title and text. A non-dismissible banner is described only for the payment notice | Variant with an action button at the end edge (wraps below on mobile). Variant with no close button and a different role when it carries a blocking message. Dismissible is the default only if a close button is present |
| G17 | Icon mirroring list | Not stated | Mirror: chevrons, arrows, back, forward, send. Do not mirror: check, close, search, calendar, favorite, upload, logo |
| G18 | Interactive states | Fields have default, focus, error, disabled. Buttons and chips have none stated | Define hover, active, focus-visible, disabled and loading for buttons, chips, nav items, week-strip tiles and pills. Focus ring: 2px primary outside the edge with 2px offset on all controls |

## D. Tokens, contrast and fonts

| # | Gap | Finding | Proposed answer |
|---|-----|---------|-----------------|
| G19 | Contrast failures in the system's own audit | Hint grey `#6B7770` is 4.4:1 on the canvas, field edge `#C2C8C2` is 1.7:1 on white, white text on sage `#8FA89B` is 2.6:1. The audit has not been applied | Adopt the audit's values as the approved tokens: hint `#5F6B65`, field edge `#828C86` (3.47:1 on white, 3.28:1 on canvas, 3.04:1 on sand), text on sage `#14281E` (6.10:1). The field edge was changed by the owner from the audit's `#8A948E`; hint grey is 5.24:1 on canvas. Constitution VIII requires contrast per the design system; this keeps the system and the rule consistent. Check by axe in Playwright |
| G20 | Near-duplicate and drifting values | Clay inks in three shades, clay tints in three, two mint values. Radii 10 to 20 and heights 34 to 48 in use | One token per family as in the system's token block. Radius 12, 16, 24, 28 and full only. Control heights 44 and 52 only. 36 is a non-interactive dense row height; every control inside a row, and every button, keeps a 44px hit area (owner, 2026-12-09) |
| G21 | Two token vocabularies | DS uses `--primary`, `--ink-2`, `--r-card`; the prototype uses `--sk-primary`, `--sk-border`. The DS lists no `--sk-` prefix and some values differ in name only | The design system names win. The theme file uses the DS names. Differences are listed in `research.md` R-03 |
| G22 | Fonts and icons loaded from Google | DS loads Noto fonts and Material Symbols from Google Fonts. Your plan self-hosts the Noto fonts | Self-host the Noto fonts and also the icon font (or inline SVG icons), since a Google icon request would break the no-third-party rule. Choice and weight in R-04 |
| G23 | Time zone label | DS shows "Africa/Cairo (UTC+02:00)" | Egypt observes daylight saving time, so a fixed offset is wrong for part of the year. Show the zone name only, or the live offset computed from the date. Constitution III forbids a fixed offset |
| G24 | Money wording | DS says currency written «ج.م» only where a therapist enters a price | Matches the spec: «جنيه» everywhere else in Arabic, "EGP" in English. Compact `ج.م` variant only in the price field |
| G25 | Tabular figures | Required in tables and timelines, no font-feature rule given | Enable tabular numerals in table, timeline, week-strip and money contexts if the self-hosted fonts provide them |

## Decisions recorded (2026-12-09)

1. Bottom bar from 360 to 1279; sidebar from 1280.
2. G19 approved with field edge `#828C86`.
3. All other proposals approved. G10 changed as above.
4. Copy guide drafted, awaiting review.

## Found while building the gallery (2026-12-09)

Patterns the design system does not specify. I chose the smallest behaviour that fits the approved rules and did not invent a new visual pattern. The owner confirms or changes each.

| # | Pattern | Design system | What I did | Owner to confirm |
|---|---------|---------------|------------|------------------|
| G26 | Dropdown with no options | Not specified | The open list shows one disabled, non-selectable row with the caption «لا توجد خيارات» / "No options", 44px high, same text colour as a disabled field | Wording and whether an empty dropdown should be disabled instead |
| G27 | Dropdown option longer than the field | Not specified | The option wraps onto several lines inside the list; the list keeps its four-row height and scrolls; the closed field also wraps | Whether long options should truncate with an ellipsis instead |
| G28 | Toggle on/off text | Not specified; colour alone is not allowed | Visible text beside the switch: «مفعّل» / «متوقف» and "On" / "Off" | Wording |
| G29 | Loading state on a button | Not specified | The label changes to a progress wording («جارٍ الحفظ» / "Saving"), the button keeps its size and is not pressable | Wording and whether a spinner icon is wanted |
