# Better Calibre

A Mac app that keeps EPUBs in an organised folder, edits them, and syncs them to KOReader on a Kindle.
It is built with Electron, Vite, React and TypeScript, and it runs offline: there is no server.

```bash
bun install
bun run dev
```

| Command             | What it does                                     |
| ------------------- | ------------------------------------------------ |
| `bun run dev`       | Runs the app with hot reload                     |
| `bun run build`     | Typechecks, then builds `dist/`, `dist-electron/` |
| `bun run start`     | Runs the last build                              |
| `bun run dist`      | Builds, then packages the app into `release/`    |
| `bun run typecheck` | Typechecks everything                            |
| `bun run test`      | Runs the tests, on Electron's own Node           |
| `bun run lint`      | Runs Biome's linter                              |
| `bun run format`    | Formats with Biome                               |

- `electron/`: the main process, which does all the work
- `shared/`: the types and channels that both sides use
- `src/`: the React app
- `docs/`: how it looks, how it is written, and what must not break
