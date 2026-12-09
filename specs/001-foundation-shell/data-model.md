# Data Model: Foundation Shell

This slice has no database and stores nothing server-side. These are the shapes the code works with.

## Design token
- `name`: string, design-system name (for example `primary`, `ink-2`, `r-card`, `h-touch`)
- `group`: color | status | type | space | radius | size | elevation
- `value`: CSS value, written only in `src/theme/theme.css`
- Rule: referenced by name everywhere else. A colour literal outside the theme file fails the build.

## Locale
- `code`: `ar` | `en`
- `dir`: `rtl` | `ltr` (derived from code)
- Default: `ar`. Stored on the device in a cookie; unsupported value falls back to `ar`.

## Translation entry
- `key`: dotted path, literal in code
- `ar`: non-empty string
- `en`: non-empty string
- Constraint: both required; placeholder variables identical in both.

## Validation rule
- `name`: required | email | mobile | loginIdentifier | password
- `check(value)`: returns `{ ok: true, value }` or `{ ok: false, code }`
- `code`: key into the `validation` namespace of the translation files
- Mobile rule normalised output: `+201XXXXXXXXX`. Display form: `01XXXXXXXXX`.

## Money amount
- `piastres`: safe integer. Currency EGP. 100 piastres = 1 pound.
- Negative only for a reversal entry in a later slice; allowed by the helper, displayed with a sign.

## Cairo calendar day
- `date`: year, month, day in `Africa/Cairo`, derived from a UTC instant
- `weekStart`: Sunday
- A day is 23, 24 or 25 hours on clock-change days.

## Navigation entry
- `id`, `icon`, `labelKey`, `href`, `area` (client | professional), `placement` (bar | more | sidebarOnly)
- Client: 5 entries, all on the bar. Professional: 8 entries; calendar, bookings and clients on the bar, five in More.
- Active when the current route matches the entry; More is active when the current route is any of its entries.

## Component state (gallery)
- A component, a state name (default, hover, focus, disabled, error, loading, selected…), and the props that produce it. The gallery renders every state from one list so the Playwright test and the page cannot drift apart.
