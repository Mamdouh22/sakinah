# Contract: Shared UI Components

Every component: uses theme tokens only, logical-property utilities only, text from translation keys passed by the caller, visible focus, 44px minimum target, labelled for assistive technology, works by keyboard and touch, mirrors with direction.

| Component | Key props | States shown in the gallery |
|-----------|-----------|-----------------------------|
| Button | variant (primary, ghost, clay-outline, clay-filled), size (52, 44, 36), icon, loading, disabled; renders a link when given `href` | default, hover, focus, disabled, loading |
| Field (text) | label, hint, error, required, disabled | default, focus, filled, error, disabled |
| Dropdown | label, options, value, error; roving focus, type-ahead, Escape closes | closed, open, selected, error, disabled, long list, empty |
| Checkbox, Radio, Toggle | label, checked, disabled, error | unchecked, checked, focus, disabled, error |
| Textarea | label, max, error; counter `n / max` | default, near limit, at limit, error |
| FileUpload | label, hint, accept, maxSize; shows name, size, remove | empty, selected, error, disabled |
| Dialog | title, actions; bottom sheet below 768 | open, with destructive action, scrolling content |
| Stepper | steps, current | done, current, upcoming; horizontal and vertical |
| SegmentedControl | options, value | two options, three options, disabled |
| StatusPill | status, size (26, 34) | every status the design system defines |
| Card | tone (white, info, hero) | each tone |
| Alert | tone, icon, title, text, action, dismissible | each tone, with action, cannot be dismissed |
| Table | columns, rows; stacked cards below 768 | desktop, mobile |
| WeekStrip | days, selected, onSelect; Sunday start | selected, full, day off, past, today, first week (previous disabled) |
| Shell: Header, HeaderMenu, LanguageSwitcher | locale | desktop, mobile menu |
| Shell: Sidebar, BottomBar, MoreSheet | entries, active | client, professional, More open |

Gaps that must be approved before a component is built: see [design-system-gaps.md](../design-system-gaps.md).
