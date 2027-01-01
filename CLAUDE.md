# CLAUDE.md

Better Calibre keeps EPUBs in an organised folder on this Mac, edits them, and syncs them to KOReader
on a Kindle. It is for one person, and it is meant to be simple, beautiful and delightful. A feature
that makes it less simple needs a strong reason.

## Rules

- **Comments** follow `docs/comments.md`.
- **Commits** have a short imperative subject that says what changed, and a body only when the *why* is
  not obvious from the diff.
- **Never open a real book for writing in a test or a script.** Tests make their own EPUBs. Work on a
  copy of anything from `~/Calibre Library`, the Library or `/Volumes/Kindle`.
- **Open a pull request only by running the `pr` skill.**

Implementation plans go in `docs/temp/` and are deleted when the work ships. The durable reasoning goes
into an ADR first.

## Where things are

- `CONTEXT.md` is the words this app uses. `docs/invariants.md` is what must never break.
  `docs/adr/` is why.
- `docs/design.md`, `docs/react.md` and `docs/typescript.md` are how the code and the pages are written.
  Read `docs/design.md` before you change what the user sees.
- `electron/` is the main process. It does all the work and holds the truth. `electron/preload.ts` is
  the bridge.
- `shared/` is the types both sides use: `domain.ts`, and the channels in `ipc.ts`.
- `src/` is the page. It draws what main says, and sends requests. It reads no file and reaches no
  network.

## Commands

```bash
bun run dev        # the app, with hot reload
bun run test       # the tests, on the Node that is inside Electron
bun run lint
bun run typecheck
bun run format
```

A change to what the user sees is looked at in the running app, in light and dark, with the window
transparent and not. The `pr` skill says how to run it without touching the user's own data.
