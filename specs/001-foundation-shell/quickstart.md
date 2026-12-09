# Quickstart: Validating the Foundation Slice

Run after implementation. No database or secrets are needed.

## Prerequisites

- Node.js current LTS with full ICU (default).
- Dependencies installed from the lockfile.

## Run

1. Start the development server and open `/` (Arabic, right-to-left) and `/en` (English, left-to-right).
2. Open `/gallery`. Every component in [contracts/ui-components.md](contracts/ui-components.md) is shown with all listed states.
3. Resize to 360, 768 and 1280 and switch language. No horizontal scroll; the sidebar shows from 1280, the bottom bar from 360 to 1279.

## Automated checks

1. Unit tests (validation, money, time, navigation, translation parity) all pass.
2. The token check (colours and arbitrary size, spacing and radius values), translation check (including no Arabic-Indic digits) and logical-property check pass, and each fails against its bad-input fixtures.
3. Playwright: gallery and shell at 3 widths by 2 languages: no overflow, correct `dir` and `lang`, 44px targets, axe clean, language persists after reload. The language-memory test picks English, opens a fresh page at `/` and expects English, and an English browser with no saved choice still gets Arabic.
4. Production build: `/gallery` and `/en/gallery` return 404 and the site disallows crawling of non-production deployments.

## Expected outcomes

- `/` shows the product name, the language switcher and one short line, and is `noindex` while `SITE_LAUNCHED` is not `true`.
- After using the switcher the new language is visible within 1 second with no text left in the old language.
- No interactive control is smaller than 44 by 44 pixels, including controls inside table rows.

- First visit with an English browser opens Arabic.
- Mobile `٠١٠١٢٣٤٥٦٧٨`, `+20 101 234 5678` and `01012345678` all normalise to `+201012345678` and show as `01012345678`.
- Piastres 13500 shows `135 جنيه` in Arabic and `EGP 135` in English; the price field shows `135 ج.م`.
- A UTC time during Egyptian summer time and one in winter show the correct, different Cairo hours.
