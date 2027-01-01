import { protocol } from "electron"

import type { Covers } from "./covers.ts"

const SCHEME = "cover"

/** Electron takes this only before the app is ready. */
export const declareCoverScheme = (): void =>
  protocol.registerSchemesAsPrivileged([
    { scheme: SCHEME, privileges: { standard: true, secure: true } },
  ])

/** `cover://thumb/<key>` is for the grid, and `cover://full/<key>` is the cover as the book has it. */
export const serveCovers = (covers: Covers): void => {
  protocol.handle(SCHEME, async ({ url }) => {
    const { host, pathname } = new URL(url)
    const key = /^\/([0-9a-f]{40})$/.exec(pathname)?.[1]
    if (!key) return new Response(null, { status: 400 })
    try {
      const { bytes, type } = await (host === "full"
        ? covers.full(key)
        : covers.thumbnail(key))
      return new Response(new Uint8Array(bytes), {
        headers: { "Content-Type": type },
      })
    } catch {
      // The page draws a plain cover for one that does not load.
      return new Response(null, { status: 404 })
    }
  })
}
