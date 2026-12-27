Sakinah

* `brief.md` and `commission.md` are the live product rules. Read them before asking about a rule. Change them only when the owner decides a rule changes, never silently in code.
* `design/`, `design-system/` and `prototype-reference/` are frozen reference snapshots. Never edit them.
* `design/screens/*.dc.html` are design canvas files, not shippable pages. Read them for layout, copy and states. Never copy their markup or scripts into the product.
* `prototype-reference/` is throwaway demo code. Use it for business rules and Arabic wording only. Never import from it.
* Design tokens live in the theme file once it exists and must match `design-system/`. Never hard-code a colour.
* Arabic is the default language. All copy comes from translation files, in Arabic and English, gender-neutral.

Testing

* Day to day: run unit tests and the Chrome e2e project only, and only the tests related to the change.
* Firefox and WebKit run once, before a release, or when the owner explicitly asks.
* Per stage of a slice (in the Spec Kit stages workflow): run only the targeted unit and e2e tests for what that stage touched, before that stage's own commit. Do not run the full `npm run check` at every stage.
* Full check (`npm run check`: design tokens, translations, logical-properties, lint, typecheck, all unit tests) runs only once, at the end of the entire slice — the final stage's gate before the slice is considered done. The script does not run e2e; run the targeted Chromium e2e tests separately at the end of the slice (`--project=chromium`).
* Exception: if a targeted test reveals something that looks like a regression affecting earlier stages, run the full check early to localize it. This rule is about skipping the routine repeat, not skipping real debugging.

Working with the owner

* The owner is a solo builder with no frontend experience. Explain decisions in plain, simple language, one step at a time, and say clearly what the owner must do by hand.
* Never ask the owner to paste secrets (keys, passwords, tokens). Keys live only in `.env.local`, which git ignores. If a secret was pasted somewhere, say so and recommend rotating it.
* Testing: unit tests and Chrome-only e2e (`--project=chromium`), and only the tests related to the change. See Testing above.
* Stop after each implementation stage and wait for the owner's review. Commit after each stage.