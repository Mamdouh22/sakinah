# Contract: Money and Time Helpers

## Money (`src/lib/money.ts`)

- `piastres` are safe integers. Non-integers throw.
- `poundsToPiastres(text)` parses a decimal string such as `"135"` or `"135.50"` into piastres. No floating point.
- `formatMoney(piastres, locale)`: Arabic `135 جنيه`, English `EGP 135`; piastres shown only when non-zero (`135.50`). Western digits.
- `formatMoneyCompact(piastres, locale)`: Arabic `135 ج.م`, English `EGP 135`. Used only in the price entry field.
- `addMoney`, `subtractMoney`, `percentOf(piastres, rate)` (rounds half up to whole piastres, documented) are provided only if the gallery needs them; billing arrives in a later slice.

## Time (`src/lib/time.ts`)

- Inputs are UTC instants. Output is always in `Africa/Cairo`, resolved by zone name.
- `cairoDay(instant)` returns the Cairo calendar day.
- `formatDate(instant, locale)`: `الثلاثاء 10 نوفمبر` / `Tuesday, 10 November`.
- `formatTime(instant, locale)`: `10:00 ص` / `10:00 AM`.
- `formatTimeRange(start, end, locale)`: en dash between times.
- `weekOf(instant)`: seven Cairo calendar days starting Sunday.
- `shiftWeek(day, n)`: by calendar days, never by 24-hour blocks.
- All numerals Western. Time and code fragments are wrapped LTR by the `Ltr` component when placed in Arabic text.

## Guarantees (tested)

- Correct Cairo local time in winter and summer, and on both clock-change days.
- Week, month and year boundaries.
- Zero, one piastre and very large amounts; every whole pound from 0 to 100000 round-trips exactly.
