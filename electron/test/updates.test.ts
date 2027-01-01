import { describe, expect, it, vi } from "vitest"

import { findUpdate } from "../updates.ts"

const NOTES = `Two new things.

- **Choose the edition**: the list has all.
- **Covers**: they come sooner.
- See [the list](https://example.test), which is **new**.

## Install

1. Download it.`

const github = (release: unknown, status = 200) =>
  vi.fn(async () => Response.json(release, { status }))

describe("Looking for a newer Ferry", () => {
  it.each(["v0.4.1", "v0.10.0", "v1.0.0"])("finds %s", async (tag_name) => {
    expect(await findUpdate("0.4.0", github({ tag_name }))).toEqual({
      version: tag_name.slice(1),
      notes: "",
      page: `https://github.com/joshwrn/ferry/releases/tag/${tag_name}`,
    })
  })

  it.each(["v0.4.0", "v0.3.9"])(
    "finds nothing when the latest is %s",
    async (tag_name) => {
      expect(await findUpdate("0.4.0", github({ tag_name }))).toBeNull()
    },
  )

  it("gives what is new as plain text, without how to install", async () => {
    const update = await findUpdate(
      "0.4.0",
      github({ tag_name: "v0.5.0", body: NOTES.replaceAll("\n", "\r\n") }),
    )
    expect(update?.notes).toBe(
      "Two new things.\n\n• Choose the edition\n• Covers\n• See the list, which is new.",
    )
  })

  it("cuts long notes between two words", async () => {
    const body = "word ".repeat(1000)
    const update = await findUpdate(
      "0.4.0",
      github({ tag_name: "v0.5.0", body }),
    )
    expect(update?.notes).toMatch(/word…$/)
    expect(update?.notes.length).toBeLessThanOrEqual(901)
  })

  const notesOf = async (body: string) =>
    (await findUpdate("0.4.0", github({ tag_name: "v0.5.0", body })))?.notes

  it("keeps notes that start with a heading, and drops pictures", async () => {
    expect(
      await notesOf(
        "## What's new\n\n![Ferry](a.png)\n- One\n  - `Two`\n\n- #12 is fixed\n\n## Install\nDrag it.",
      ),
    ).toBe("What's new\n\n• One\n• Two\n• #12 is fixed")
  })

  it("is never taller than the screen", async () => {
    const notes = await notesOf("- **Fix**: text\n\n".repeat(60))
    expect(notes?.split("\n")).toHaveLength(13)
    expect(notes).toMatch(/• Fix\n…$/)
  })

  it("does not stop the app on strange notes", async () => {
    const start = performance.now()
    await notesOf("[".repeat(125_000))
    expect(performance.now() - start).toBeLessThan(500)
  })

  it("sends nothing about the user", async () => {
    const fetch = github({ tag_name: "v0.4.0" })
    await findUpdate("0.4.0", fetch)
    expect(fetch.mock.calls).toEqual([
      [
        "https://api.github.com/repos/joshwrn/ferry/releases/latest",
        { credentials: "omit", signal: expect.any(AbortSignal) },
      ],
    ])
  })

  it.each([
    ["an error", github({ message: "rate limit" }, 403)],
    ["a strange version", github({ tag_name: "v1.0.0/../../evil" })],
    ["no release", github({})],
  ])("fails on %s", async (_, fetch) => {
    await expect(findUpdate("0.4.0", fetch)).rejects.toThrow()
  })
})
