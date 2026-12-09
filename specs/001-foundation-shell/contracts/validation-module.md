# Contract: Validation Module

Location: `src/lib/validation/`. The only place validation rules are defined.

## API

- `validate(rule, value)` returns `{ ok: true, value }` or `{ ok: false, code }`.
  `value` in the success case is the normalised value (for example the mobile in `+201XXXXXXXXX`).
- `rules`: `required`, `email`, `mobile`, `loginIdentifier`, `password`.
- `normaliseMobile(input)` returns `+201XXXXXXXXX` or `null`. Single entry point for login lookup, uniqueness check and storage.
- `displayMobile(normalised)` returns `01XXXXXXXXX`.
- `messageKey(code)` returns the key in the `validation` namespace of the translation files.

## Rules

| Rule | Passes | Fails with code |
|------|--------|-----------------|
| required | non-empty after trim | `required` |
| email | one `@`, non-empty local part and dotted domain, no spaces | `email.invalid` |
| mobile | 11 digits starting 010, 011, 012 or 015; also with the `+20` prefix and the leading 0 dropped; no other prefix (so `0020…` fails); Arabic digits converted first | `mobile.invalid` |
| loginIdentifier | valid email or valid mobile | `loginIdentifier.invalid` |
| password | 8 or more characters with at least one letter and one digit | `password.tooShort`, `password.needsLetterAndDigit` |

## Guarantees

- Every code has a non-empty message in `messages/ar.json` and `messages/en.json` (tested).
- Rules are pure functions with no locale argument; the message is chosen by the caller from the current language.
- Errors appear after the field is left or on submit, never on the first keystroke (design-system rule, enforced by the Field component, not the module).
