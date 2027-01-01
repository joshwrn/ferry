import path from "node:path"

import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import electron from "vite-plugin-electron/simple"
import { defineConfig } from "vitest/config"

const alias = {
  "@": path.join(import.meta.dirname, "src"),
  "@shared": path.join(import.meta.dirname, "shared"),
}

/** The app's own plugins start Electron, so a test run must not load them. */
const appPlugins = process.env.VITEST
  ? []
  : [
      tailwindcss(),
      electron({
        main: { entry: "electron/main.ts" },
        preload: {
          input: path.join(import.meta.dirname, "electron/preload.ts"),
        },
      }),
    ]

export default defineConfig({
  plugins: [react(), ...appPlugins],
  resolve: { alias },
  test: {
    projects: [
      {
        test: {
          name: "main",
          environment: "node",
          include: [
            "electron/**/*.test.ts",
            "shared/**/*.test.ts",
            "scripts/**/*.test.mjs",
          ],
        },
      },
      {
        extends: true,
        test: {
          name: "page",
          environment: "jsdom",
          include: ["src/**/*.test.{ts,tsx}"],
          setupFiles: ["src/test/setup.ts"],
        },
      },
    ],
  },
})
