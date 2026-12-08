# Sakina handoff package

Everything Claude Code needs to start building Sakina with Spec Kit. Created 12 November 2026, brief updated 22 November 2026 (bilingual, gender-neutral copy, gender at client sign-up), from the latest published design (canvas version 1794479713-24c3) and Design System (version 6).

```
brief.md                         Start here. Product, flows, rules, open questions, feature slices.
design/
  screens/                       58 screens as design source files (*.dc.html)
  screens-index.md               Screen list grouped like the canvas
  canvas.json                    Canvas layout and screen titles
design-system/
  sakina-design-system.html      The Design System page. Open it in a browser.
prototype-reference/
  sakina.css                     Design tokens and shared styles (--sk-* variables)
  sakina-store.js                Demo logic and every validation rule. Reference only, do not ship.
```

## How to use it with Spec Kit

1. Create the project folder, copy this whole folder into it as `docs/handoff/`, and run `specify init`.
2. Tell Claude Code once: "Read `docs/handoff/brief.md` and `docs/handoff/design-system/sakina-design-system.html` before every Spec Kit step."
3. Run `/speckit.constitution` using brief.md section 14.
4. For each slice in brief.md section 13, run `/speckit.specify`, `/speckit.clarify`, `/speckit.plan`, `/speckit.tasks`, then `/speckit.implement`.
5. In each `/speckit.specify`, name the screens it covers, for example: "Covers `reserve-web`, `reserve-account-web`, `pay-web`, `pay-account-web`".

## Things to know
- The `.dc.html` screen files use the design tool's own format, so they do not open as normal web pages. Claude Code reads them as text: the markup, copy, spacing and states are all in them. For a visual reference, export screenshots from the canvas and add them to `design/screenshots/`.
- The Design System page loads icons and fonts from Google Fonts, so open it with an internet connection.
- The `[square brackets]` text in the screens are placeholders for content the business or therapist provides.
