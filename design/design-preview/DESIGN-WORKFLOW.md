# How to work with the design, from VSCode

## Install (one step)

Put `support.js` (next to this file) into:

```
C:\sakina\docs\handoff\design\screens\support.js
```

Then double-click any `.dc.html` in that folder. It opens in the browser and renders fully — no server, no build step, no internet needed except for the fonts and icons.

`support.js` is the design canvas's preview runtime. It is for looking at the design only. It is never part of the product you ship.

## Which copy is the source of truth

There are two copies of this design and they will drift apart if you are not deliberate.

| Copy | Where | What it is for |
|---|---|---|
| **Canvas** | The Design artifact on claude.ai | Visual editing, trying layout ideas, the version Claude edits in chat |
| **Snapshot** | `docs/handoff/design/screens/` in your repo | Read-only reference for Claude Code while it builds |

**Rule: never edit the snapshot by hand.** If you edit a `.dc.html` in VSCode, the canvas does not know, and the next time you re-export you silently lose the edit. Treat `docs/handoff/` as frozen — a dated photograph of the design, not a working file.

When the design genuinely changes on the canvas, replace the whole snapshot folder and commit it as one change:

```powershell
git add docs/handoff
git commit -m "Refresh design snapshot from canvas (version X)"
```

That way `git log` tells you exactly which canvas version each piece of code was built from.

## Where a change belongs, once building has started

This is the part that keeps the project organised. The answer depends on what kind of change it is.

**A rule that applies everywhere** — a colour, spacing, a component's behaviour, button wording style, how errors are shown. This goes into the design system first, then into the code that implements it. Once you have real code, the design tokens live in the code (a theme or CSS variables file) and `sakina-design-system.html` is the document that explains them. Do not change a colour in one screen; change the token.

**A change to one screen that is not built yet** — change it on the canvas while it is still cheap, then refresh the snapshot. Visual iteration is much faster there than in code.

**A change to one screen that is already built** — change the real component. Do not go back and edit the `.dc.html`. The built screen is now the truth for that screen, and the snapshot is only history. If the change is significant, say so in that slice's `spec.md` so the reason survives.

**A change to a rule or a flow** — booking states, hold duration, who can cancel, commission. This belongs in `brief.md` (and `commission.md`), not in the design at all. The design shows those rules; it does not define them.

## Using Claude Code with the design

Claude Code reads `.dc.html` files as text perfectly well. All the copy, spacing, states, and structure are in them. What it cannot do is see them, so pair the file reference with a screenshot when the layout matters.

A good prompt during a slice looks like this:

> Build the reservation screen. Match `docs/handoff/design/screens/reserve-web.dc.html` for layout, copy and validation states, and use the tokens and components from the design system. The Arabic copy in that file is the old feminine-form version — rewrite it gender-neutral per `brief.md` section 1, and add the English version.

Three things to tell it once, in `CLAUDE.md` at the repo root, so you never repeat them:

```markdown
# Sakina

- `docs/handoff/` is a frozen reference snapshot. Never edit anything inside it.
- `docs/handoff/design/screens/*.dc.html` are design canvas files, not shippable web pages.
  Read them for layout, copy, and states. Never copy their markup or scripts into the product.
- `docs/handoff/prototype-reference/` is throwaway demo code. Use it for business rules and
  Arabic wording only. Never import from it.
- Design tokens live in <your theme file> and must match the design system. Never hard-code a colour.
```

## Keeping the project organised

Git is the spine. One branch per Spec Kit slice, named after it:

```powershell
git checkout -b slice-2-availability
```

Commit after each Spec Kit step, not just at the end — after `/speckit.specify`, after `/speckit.plan`, after `/speckit.tasks`, and then as `/speckit.implement` works. The specs are as much a deliverable as the code, and committing them separately means you can see what changed in the thinking, not only in the code.

Merge a slice only when its checklist passes, then start the next branch from the updated main.
