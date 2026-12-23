# Design system gaps: Availability (slice 004)

**Status: PROPOSED. Waiting for the owner's decision. Nothing in this file is approved yet, and `WeekGrid.tsx` (T030)
is not built until it is.** Numbering continues from slice 003's G40 to G49.

Source of the gap: `design/screens/admin-availability.dc.html` shows the week grid (seven day columns, with
time-labelled slot blocks placed by their start time) at one 1280px preview width only. The design system's own calendar
patterns ("week strip", "heat month") are a simple day picker, not this dense hourly grid. Neither gives a 360 or 768
variant. Constitution II asks for every screen at 360, 768 and 1280, and names single-day calendar views as its example.

| # | Gap | What the designs show now | Proposed answer (for the owner to approve or change) |
|---|-----|---------------------------|------------------------------------------------------|
| G50 | Week grid at 360 and 768 | Seven columns of absolutely positioned, time-labelled slot blocks, at 1280 only | **360**: a one-day agenda. A day strip of seven day buttons (44px, the "week strip" pattern) picks the day; below it that day's slots are a vertical list, one row per slot (time range, duration, state label), each row a 44px-tall button that opens the detail panel. An "Add time" button opens the add form. **768 and 1280**: the full seven-column grid. At 768 the grid scrolls sideways inside its card if the columns get narrower than 96px, with the time labels staying put. State is shown by icon plus label as well as colour (open, blocked, booked), never colour alone. The detail panel is a bottom sheet at 360 and a side panel from 768 up, closes with Escape, and returns focus to the cell or row that opened it |

## What the owner must do

Approve G50 as written, or say what to change. Until then T030 to T034 stay unbuilt. This is a design decision, not a code
change, and it is recorded here so it is not made silently in code.
