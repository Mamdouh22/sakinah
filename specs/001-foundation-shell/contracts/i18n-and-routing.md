# Contract: Language and Routing

- Locales: `ar` (default, unprefixed: `/`) and `en` (`/en`).
- `Accept-Language` detection is off. A first-time visitor always gets Arabic.
- Cookie `NEXT_LOCALE`: written by the language switcher, one year, `SameSite=Lax`, holds only `ar` or `en`. Anything else is ignored and Arabic is used.
- `<html lang="ar" dir="rtl">` or `<html lang="en" dir="ltr">` is set from the locale.
- Translation files: `messages/ar.json` and `messages/en.json`, same key tree. Keys are used as literals. Both files are required for every key.
- Gender-neutral copy; Arabic follows the approved copy guide (buttons are verbal nouns, sentences use «يمكنك»).
- Routes in this slice: `/` (minimal home page: product name, language switcher, one short line; `noindex` until `SITE_LAUNCHED` is `true`), five client placeholders, eight professional placeholders, `/gallery` (development and preview only; 404 in production; `noindex`).
- The language switcher keeps the current path when it changes language.
