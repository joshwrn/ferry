# better-calibre

A desktop app built with Electron, Vite, React and TypeScript. It runs offline: there is no server.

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
| `bun run lint`      | Runs Biome's linter                              |
| `bun run format`    | Formats with Biome                               |

- `electron/main.ts`: the Electron main process
- `electron/preload.ts`: the bridge, which exposes `window.api` to the page
- `src/`: the React app
