<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Sakinah project rules

- Before any work, read these files: CLAUDE.md, brief.md, commission.md, and .specify/memory/constitution.md.
- Do not edit design/, design-system/, or prototype-reference/. They are frozen.
- Testing: run only the unit tests and Chrome e2e (--project=chromium) that relate to the change. Run the full `npm run check` only once, at the end of the whole slice. Exception: if a targeted test shows a regression in earlier stages, run the full check early.
- Work in stages. After each implementation stage: run only that stage's targeted tests, commit, then STOP and wait for the owner's review before starting the next stage.
- Explain decisions and what the owner must do by hand in simple, plain language. The owner is not a frontend developer.
- Never ask the owner to paste secrets. Keys live only in .env.local.
- Never touch the real (non-test) database without an explicit yes from the owner, asked at that moment.
- Ignore phase2.md.
